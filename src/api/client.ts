import ky, { HTTPError, TimeoutError } from "ky"
import type { ZodType } from "zod"
import {
  type AutoBuildStatus,
  AutoBuildStatusSchema,
  type Build,
  type BuildId,
  BuildsResponseSchema,
  CollectorErrorBodySchema,
  type DashboardLayout,
  DashboardLayoutResponseSchema,
  type DevelopCommitsResponse,
  DevelopCommitsResponseSchema,
  type LogsPage,
  LogsResponseSchema,
  type ProjectId,
  type Session,
  type SessionId,
  SessionsResponseSchema,
} from "./schemas"

const API_BASE = "/api/v1"

export class CollectorApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = "CollectorApiError"
    this.status = status
    this.code = code
  }
}

export class CollectorContractError extends Error {
  constructor(path: string, detail: string) {
    super(`Unexpected response from ${path}: ${detail}`)
    this.name = "CollectorContractError"
  }
}

const http = ky.create({
  prefix: API_BASE,
  timeout: 15_000,
  retry: {
    limit: 2,
    methods: ["get"],
    statusCodes: [408, 429, 500, 502, 503, 504],
  },
})

async function requestJson<T>(
  path: string,
  schema: ZodType<T>,
  options?: {
    method?: "get" | "post" | "put"
    searchParams?: Record<string, string | number>
    json?: unknown
  },
): Promise<T> {
  try {
    const response = await http(path, {
      method: options?.method ?? "get",
      searchParams: options?.searchParams,
      json: options?.json,
      retry: options?.method && options.method !== "get" ? 0 : undefined,
    })
    const payload: unknown = await response.json()
    const parsed = schema.safeParse(payload)
    if (!parsed.success) {
      throw new CollectorContractError(path, parsed.error.issues[0]?.message ?? "schema mismatch")
    }
    return parsed.data
  } catch (error) {
    if (error instanceof CollectorContractError) throw error
    if (error instanceof TimeoutError) {
      throw new CollectorApiError(0, "timeout", "Collector request timed out.")
    }
    if (error instanceof HTTPError) {
      let code = "http_error"
      let message =
        error.response.status === 502 || error.response.status === 503
          ? `Collector is restarting or unreachable (${error.response.status}). Retrying automatically…`
          : `Request failed (${error.response.status}).`
      try {
        const body: unknown = await error.response.clone().json()
        const parsed = CollectorErrorBodySchema.safeParse(body)
        if (parsed.success) {
          code = parsed.data.error
          message = parsed.data.message
        }
      } catch {
        // Non-JSON error body
      }
      throw new CollectorApiError(error.response.status, code, message)
    }
    throw new CollectorApiError(
      0,
      "network_error",
      "Could not reach unity-collector. Make sure it is running on localhost:8080.",
    )
  }
}

export function buildDownloadUrl(projectId: ProjectId, buildId: BuildId): string {
  const params = new URLSearchParams({ project_id: projectId })
  return `${API_BASE}/builds/${encodeURIComponent(buildId)}/download?${params.toString()}`
}

export function buildSessionExportUrl(projectId: ProjectId, sessionId: SessionId): string {
  const params = new URLSearchParams({ project_id: projectId })
  return `${API_BASE}/sessions/${encodeURIComponent(sessionId)}/export?${params.toString()}`
}

export const collectorApi = {
  async listBuilds(projectId: ProjectId): Promise<readonly Build[]> {
    const data = await requestJson("builds", BuildsResponseSchema, {
      searchParams: { project_id: projectId },
    })
    return data.builds
  },

  async listSessions(projectId: ProjectId, buildId?: BuildId): Promise<readonly Session[]> {
    const searchParams: Record<string, string> = { project_id: projectId }
    if (buildId) searchParams["build_id"] = buildId
    const data = await requestJson("sessions", SessionsResponseSchema, { searchParams })
    return data.sessions
  },

  async listLogs(params: {
    projectId: ProjectId
    sessionId: SessionId
    offset?: number
    limit?: number
  }): Promise<LogsPage> {
    return requestJson(`sessions/${encodeURIComponent(params.sessionId)}/logs`, LogsResponseSchema, {
      searchParams: {
        project_id: params.projectId,
        offset: params.offset ?? 0,
        limit: params.limit ?? 50,
      },
    })
  },

  async getAutoBuildStatus(): Promise<AutoBuildStatus> {
    return requestJson("autobuild/status", AutoBuildStatusSchema)
  },

  async triggerAutoBuildSync(force = false): Promise<void> {
    await http.post("autobuild/sync", {
      searchParams: force ? { force: "true" } : undefined,
      retry: 0,
    })
  },

  async listDevelopCommits(options?: {
    limit?: number
    refresh?: boolean
  }): Promise<DevelopCommitsResponse> {
    const searchParams: Record<string, string | number> = {
      limit: options?.limit ?? 30,
    }
    if (options?.refresh) searchParams["refresh"] = "true"
    return requestJson("autobuild/develop/commits", DevelopCommitsResponseSchema, { searchParams })
  },

  async triggerDevelopBuild(commitSha: string): Promise<void> {
    await http.post("autobuild/develop/build", {
      json: { commit_sha: commitSha },
      retry: 0,
    })
  },

  async getDashboardLayout(projectId: ProjectId): Promise<DashboardLayout | null> {
    const data = await requestJson("dashboard/layout", DashboardLayoutResponseSchema, {
      searchParams: { project_id: projectId },
    })
    return data.layout
  },

  async saveDashboardLayout(projectId: ProjectId, layout: DashboardLayout): Promise<void> {
    await http.put("dashboard/layout", {
      searchParams: { project_id: projectId },
      json: layout,
      retry: 0,
    })
  },
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof CollectorApiError || error instanceof CollectorContractError) {
    return error.message
  }
  if (error instanceof Error) return error.message
  return "Unexpected error."
}
