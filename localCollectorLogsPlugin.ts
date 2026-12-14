import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Connect, Plugin } from "vite"
import type { BuildId, LogRecord, ProjectId, Session, SessionId } from "./src/api/schemas"
import { computeAnalyticsBundle } from "./src/dashboard/analyticsBundle"

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url))
const COLLECTOR_LOGS_ROOT = path.resolve(CURRENT_DIR, "..", "unity-collector", "data", "logs")
const SAFE_SEGMENT_RE = /^[A-Za-z0-9._-]+$/

function isSafeSegment(value: string): boolean {
  return value.length > 0 && value.length <= 128 && value !== "." && value !== ".." && SAFE_SEGMENT_RE.test(value)
}

function resolveInsideLogsRoot(...segments: string[]): string | null {
  for (const seg of segments) {
    if (!isSafeSegment(seg)) return null
  }
  const resolved = path.resolve(COLLECTOR_LOGS_ROOT, ...segments)
  const rel = path.relative(COLLECTOR_LOGS_ROOT, resolved)
  if (rel.startsWith("..") || path.isAbsolute(rel)) return null
  return resolved
}

function listSubdirectoriesReadOnly(dirPath: string): string[] {
  if (!fs.existsSync(dirPath)) return []
  try {
    return fs
      .readdirSync(dirPath, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
  } catch {
    return []
  }
}

function collectJsonlFilesReadOnly(dirPath: string, out: string[]): void {
  if (!fs.existsSync(dirPath)) return
  let entries: fs.Dirent[]
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name)
    if (entry.isDirectory()) {
      collectJsonlFilesReadOnly(full, out)
    } else if (entry.isFile() && entry.name.endsWith(".jsonl")) {
      out.push(full)
    }
  }
}

interface SessionAccumulator {
  session_id: SessionId
  project_id: ProjectId
  client_ids: Set<string>
  build_ids: Set<BuildId>
  versions: Set<string>
  first_timestamp_utc: string
  last_timestamp_utc: string
  log_count: number
  error_count: number
}

function readLogsFromDirectoryReadOnly(
  projectId: string,
  versionFilter?: string,
): { versions: string[]; logs: LogRecord[]; sessions: Session[] } {
  const projectDir = resolveInsideLogsRoot(projectId)
  if (!projectDir || !fs.existsSync(projectDir)) {
    return { versions: [], logs: [], sessions: [] }
  }

  const versions = listSubdirectoriesReadOnly(projectDir)
  const targetDirs: string[] = []

  if (versionFilter) {
    const versionDir = resolveInsideLogsRoot(projectId, versionFilter)
    if (versionDir && fs.existsSync(versionDir)) {
      targetDirs.push(versionDir)
    }
  } else {
    targetDirs.push(projectDir)
  }

  const jsonlFiles: string[] = []
  for (const dir of targetDirs) {
    collectJsonlFilesReadOnly(dir, jsonlFiles)
  }

  const logs: LogRecord[] = []
  const sessionMap = new Map<string, SessionAccumulator>()

  for (const filePath of jsonlFiles) {
    let content: string
    try {
      content = fs.readFileSync(filePath, "utf8")
    } catch {
      continue
    }
    const lines = content.split(/\r?\n/)
    for (const line of lines) {
      if (!line.trim()) continue
      let raw: Record<string, unknown>
      try {
        const parsed: unknown = JSON.parse(line)
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) continue
        raw = parsed as Record<string, unknown>
      } catch {
        continue
      }

      const sessionId = typeof raw["session_id"] === "string" ? (raw["session_id"] as SessionId) : ("" as SessionId)
      if (!sessionId) continue

      const ts = typeof raw["timestamp_utc"] === "string" ? raw["timestamp_utc"] : ""
      const buildId = typeof raw["build_id"] === "string" ? (raw["build_id"] as BuildId) : ("" as BuildId)
      const version = typeof raw["version"] === "string" ? raw["version"] : ""
      const clientId = typeof raw["client_id"] === "string" ? raw["client_id"] : ""
      const level = typeof raw["level"] === "string" ? raw["level"] : "info"
      const resolvedProjectId = (
        typeof raw["project_id"] === "string" ? raw["project_id"] : projectId
      ) as ProjectId

      const record: LogRecord = {
        schema_version: 1,
        seq: typeof raw["seq"] === "number" ? raw["seq"] : 0,
        timestamp_utc: ts,
        project_id: resolvedProjectId,
        version,
        build_id: buildId,
        client_id: clientId,
        session_id: sessionId,
        kind: typeof raw["kind"] === "string" ? raw["kind"] : "event",
        level,
        category: typeof raw["category"] === "string" ? raw["category"] : "custom",
        scene: typeof raw["scene"] === "string" ? raw["scene"] : "",
        event_name: typeof raw["event_name"] === "string" ? raw["event_name"] : "",
        message: typeof raw["message"] === "string" ? raw["message"] : "",
        stack_trace: typeof raw["stack_trace"] === "string" ? raw["stack_trace"] : "",
        data_json: typeof raw["data_json"] === "string" ? raw["data_json"] : "",
      }
      logs.push(record)

      let acc = sessionMap.get(sessionId)
      if (!acc) {
        acc = {
          session_id: sessionId,
          project_id: resolvedProjectId,
          client_ids: new Set<string>(),
          build_ids: new Set<BuildId>(),
          versions: new Set<string>(),
          first_timestamp_utc: ts,
          last_timestamp_utc: ts,
          log_count: 0,
          error_count: 0,
        }
        sessionMap.set(sessionId, acc)
      }
      if (clientId) acc.client_ids.add(clientId)
      if (buildId) acc.build_ids.add(buildId)
      if (version) acc.versions.add(version)
      if (ts && (!acc.first_timestamp_utc || ts < acc.first_timestamp_utc)) acc.first_timestamp_utc = ts
      if (ts && (!acc.last_timestamp_utc || ts > acc.last_timestamp_utc)) acc.last_timestamp_utc = ts
      acc.log_count++
      if (level === "error") acc.error_count++
    }
  }

  const sessions: Session[] = Array.from(sessionMap.values())
    .map((acc) => ({
      session_id: acc.session_id,
      project_id: acc.project_id,
      client_ids: Array.from(acc.client_ids),
      build_ids: Array.from(acc.build_ids),
      versions: Array.from(acc.versions),
      first_timestamp_utc: acc.first_timestamp_utc,
      last_timestamp_utc: acc.last_timestamp_utc,
      log_count: acc.log_count,
      error_count: acc.error_count,
    }))
    .sort((a, b) => b.last_timestamp_utc.localeCompare(a.last_timestamp_utc))

  return { versions, logs, sessions }
}

function sendJson(response: { writeHead: Function; end: Function }, status: number, body: unknown) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  })
  response.end(JSON.stringify(body))
}

export function localCollectorLogsPlugin(): Plugin {
  const install = (middlewares: Connect.Server) => {
    middlewares.use((request, response, next) => {
      const reqUrl = request.url
      if (!reqUrl?.startsWith("/local-logs/")) {
        next()
        return
      }

      // Strictly read-only: reject any non-GET request
      if (request.method !== "GET") {
        sendJson(response, 405, {
          error: "method_not_allowed",
          message: "Local collector log reader is strictly read-only (GET only).",
        })
        return
      }

      const parsedUrl = new URL(reqUrl, "http://127.0.0.1:5000")
      const pathname = parsedUrl.pathname
      const projectId = parsedUrl.searchParams.get("project_id") ?? ""
      const version = parsedUrl.searchParams.get("version") ?? ""
      const sessionId = parsedUrl.searchParams.get("session_id") ?? ""
      const excludeRaw = parsedUrl.searchParams.get("exclude") ?? ""
      const excludedIds = new Set(
        excludeRaw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      )
      const includeRaw = parsedUrl.searchParams.get("include") ?? ""
      const includedFilterList = includeRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
      const includedFilterSet = includedFilterList.length > 0 ? new Set(includedFilterList) : null

      if (!isSafeSegment(projectId)) {
        sendJson(response, 400, { error: "invalid_project_id", message: "Invalid or missing project_id." })
        return
      }
      if (version && !isSafeSegment(version)) {
        sendJson(response, 400, { error: "invalid_version", message: "Invalid version parameter." })
        return
      }
      if (sessionId && !isSafeSegment(sessionId)) {
        sendJson(response, 400, { error: "invalid_session_id", message: "Invalid session_id parameter." })
        return
      }

      if (pathname === "/local-logs/analytics") {
        const { versions, logs, sessions } = readLogsFromDirectoryReadOnly(projectId, version || undefined)
        const nonExcludedSessions = sessions.filter((s) => !excludedIds.has(s.session_id))
        const nonExcludedLogs =
          excludedIds.size > 0 ? logs.filter((l) => !excludedIds.has(l.session_id)) : logs

        const activeSessions = includedFilterSet
          ? nonExcludedSessions.filter((s) => includedFilterSet.has(s.session_id))
          : nonExcludedSessions
        const activeLogs = includedFilterSet
          ? nonExcludedLogs.filter((l) => includedFilterSet.has(l.session_id))
          : nonExcludedLogs

        const analytics = computeAnalyticsBundle(
          activeLogs,
          activeSessions,
          nonExcludedLogs,
          nonExcludedSessions,
        )

        sendJson(response, 200, {
          versions,
          sessions,
          analytics,
        })
        return
      }

      if (pathname === "/local-logs/errors") {
        const { logs } = readLogsFromDirectoryReadOnly(projectId, version || undefined)
        const offsetRaw = Number(parsedUrl.searchParams.get("offset") ?? "0")
        const limitRaw = Number(parsedUrl.searchParams.get("limit") ?? "30")
        const messageFilter = parsedUrl.searchParams.get("message") ?? ""
        const offset = Number.isFinite(offsetRaw) && offsetRaw >= 0 ? Math.floor(offsetRaw) : 0
        const limit =
          Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(200, Math.floor(limitRaw)) : 30

        const errorLogs = logs
          .filter((log) => {
            if (log.level.toLowerCase() !== "error") return false
            if (excludedIds.has(log.session_id)) return false
            if (includedFilterSet && !includedFilterSet.has(log.session_id)) return false
            if (messageFilter && (log.message || log.event_name || "").trim() !== messageFilter) {
              return false
            }
            return true
          })
          .sort(
            (a, b) => b.timestamp_utc.localeCompare(a.timestamp_utc) || b.seq - a.seq,
          )

        const slice = errorLogs.slice(offset, offset + limit).map((log, idx) => ({
          id: `${log.session_id}-${log.seq}-${offset + idx}`,
          timestamp_utc: log.timestamp_utc,
          session_id: log.session_id,
          scene: log.scene ?? "",
          category: log.category,
          seq: log.seq,
          message: log.message || log.event_name || "(empty error)",
          stack_trace: log.stack_trace ?? "",
        }))

        sendJson(response, 200, {
          total: errorLogs.length,
          offset,
          limit,
          has_more: offset + slice.length < errorLogs.length,
          items: slice,
        })
        return
      }

      if (pathname === "/local-logs/download") {
        const { logs } = readLogsFromDirectoryReadOnly(projectId, version || undefined)
        const filtered = logs.filter((log) => {
          if (sessionId && log.session_id !== sessionId) return false
          if (excludedIds.has(log.session_id)) return false
          if (includedFilterSet && !includedFilterSet.has(log.session_id)) return false
          return true
        })

        const fileLabel = sessionId
          ? `${projectId}-${sessionId}.jsonl`
          : `${projectId}-${version || "all"}-raw.ndjson`

        response.writeHead(200, {
          "content-type": "application/x-ndjson; charset=utf-8",
          "content-disposition": `attachment; filename="${fileLabel}"`,
          "cache-control": "no-store",
        })
        const payload = filtered.map((r) => JSON.stringify(r)).join("\n") + (filtered.length > 0 ? "\n" : "")
        response.end(payload)
        return
      }

      sendJson(response, 404, { error: "not_found", message: "Unknown local-logs endpoint." })
    })
  }

  return {
    name: "local-collector-logs-readonly",
    configureServer(server) {
      install(server.middlewares)
    },
    configurePreviewServer(server) {
      install(server.middlewares)
    },
  }
}
