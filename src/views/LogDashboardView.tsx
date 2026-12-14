import {
  ArrowCounterClockwise,
  Check,
  DownloadSimple,
  EyeSlash,
  FileArrowUp,
  Funnel,
  PencilSimple,
  Plus,
  UploadSimple,
  X,
} from "@phosphor-icons/react"
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react"
import { collectorApi } from "../api/client"
import {
  type Build,
  type BuildId,
  type DashboardCard,
  type DashboardLayout,
  type LogRecord,
  LogRecordSchema,
  type ProjectId,
  type Session,
  type SessionId,
  type WidgetKind,
} from "../api/schemas"
import type { DashboardAnalyticsBundle } from "../dashboard/analyticsBundle"
import { GridCanvas } from "../dashboard/GridCanvas"
import {
  DEFAULT_DASHBOARD_LAYOUT,
  findNextSpot,
  resolveLayout,
} from "../dashboard/gridEngine"
import { createMockTelemetryDataset, MOCK_VERSION_TAG } from "../dashboard/mockTelemetry"
import { WIDGET_CATALOG } from "../dashboard/widgets"

const LOCAL_LAYOUT_KEY = "vm-dashboard-layout-v6"

interface UploadedDataset {
  fileNames: readonly string[]
  logs: readonly LogRecord[]
  sessions: readonly Session[]
  skippedLines: number
}

function buildSessionsFromLogs(logs: readonly LogRecord[]): Session[] {
  const bySession = new Map<
    SessionId,
    {
      session_id: SessionId
      project_id: ProjectId
      build_ids: Set<BuildId>
      versions: Set<string>
      client_ids: Set<string>
      first_timestamp_utc: string
      last_timestamp_utc: string
      log_count: number
      error_count: number
    }
  >()

  for (const log of logs) {
    let entry = bySession.get(log.session_id)
    if (!entry) {
      entry = {
        session_id: log.session_id,
        project_id: log.project_id,
        build_ids: new Set<BuildId>(),
        versions: new Set<string>(),
        client_ids: new Set<string>(),
        first_timestamp_utc: log.timestamp_utc,
        last_timestamp_utc: log.timestamp_utc,
        log_count: 0,
        error_count: 0,
      }
      bySession.set(log.session_id, entry)
    }
    entry.build_ids.add(log.build_id)
    if (log.version) entry.versions.add(log.version)
    if (log.client_id) entry.client_ids.add(log.client_id)
    if (log.timestamp_utc < entry.first_timestamp_utc) entry.first_timestamp_utc = log.timestamp_utc
    if (log.timestamp_utc > entry.last_timestamp_utc) entry.last_timestamp_utc = log.timestamp_utc
    entry.log_count += 1
    if (log.level.toLowerCase() === "error") entry.error_count += 1
  }

  return Array.from(bySession.values())
    .map((entry) => ({
      session_id: entry.session_id,
      project_id: entry.project_id,
      build_ids: Array.from(entry.build_ids),
      versions: Array.from(entry.versions),
      client_ids: Array.from(entry.client_ids),
      first_timestamp_utc: entry.first_timestamp_utc,
      last_timestamp_utc: entry.last_timestamp_utc,
      log_count: entry.log_count,
      error_count: entry.error_count,
    }))
    .sort((a, b) => b.last_timestamp_utc.localeCompare(a.last_timestamp_utc))
}

function parseRawTelemetryText(text: string): { logs: LogRecord[]; skipped: number } {
  const trimmed = text.trim()
  if (!trimmed) return { logs: [], skipped: 0 }

  const logs: LogRecord[] = []
  let skipped = 0

  const tryPush = (candidate: unknown) => {
    const parsed = LogRecordSchema.safeParse(candidate)
    if (parsed.success) logs.push(parsed.data)
    else skipped += 1
  }

  // Support JSON array or { logs: [...] } in addition to standard NDJSON/JSONL
  if (trimmed.startsWith("[")) {
    try {
      const arr = JSON.parse(trimmed) as unknown
      if (Array.isArray(arr)) {
        for (const item of arr) tryPush(item)
        return { logs, skipped }
      }
    } catch {
      // Fall through to line-by-line NDJSON parsing
    }
  }

  const lines = trimmed.split(/\r?\n/)
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue
    try {
      const parsed = JSON.parse(line) as unknown
      if (parsed && typeof parsed === "object" && "logs" in parsed && Array.isArray((parsed as { logs: unknown }).logs)) {
        for (const item of (parsed as { logs: unknown[] }).logs) tryPush(item)
      } else {
        tryPush(parsed)
      }
    } catch {
      skipped += 1
    }
  }

  return { logs, skipped }
}

const REMOVED_LEGACY_WIDGETS = new Set<WidgetKind>([
  "chart-puzzle-boxplots",
  "chart-funnel-boxplot",
  "chart-puzzle-clear-time",
  "chart-puzzle-moves",
  "chart-puzzle-undos",
  "chart-puzzle-restarts",
  "chart-slot-errors",
  "chart-slot-events",
])

function mergeMissingDefaultCards(saved: readonly DashboardCard[]): DashboardCard[] {
  const filtered = saved
    .filter((c) => !REMOVED_LEGACY_WIDGETS.has(c.kind))
    .map((c) => (c.kind === "chart-room-heatmap" && c.h < 6 ? { ...c, h: 6 } : c))
  const existingKinds = new Set(filtered.map((c) => c.kind))
  const missing = DEFAULT_DASHBOARD_LAYOUT.cards.filter((c) => !existingKinds.has(c.kind))
  if (missing.length === 0 && filtered.length === saved.length && filtered.every((c, i) => c === saved[i])) {
    return [...filtered]
  }
  return resolveLayout([...filtered, ...missing])
}

export interface LogDashboardViewProps {
  projectId: ProjectId
  builds: readonly Build[]
  sessions: readonly Session[]
  selectedVersion: string
  onSelectVersion: (version: string) => void
}

export function LogDashboardView({
  projectId,
  builds,
  sessions,
  selectedVersion,
  onSelectVersion,
}: LogDashboardViewProps) {
  const [excludedIds, setExcludedIds] = useState<readonly SessionId[]>([])
  const [brushFilteredIds, setBrushFilteredIds] = useState<readonly SessionId[] | null>(null)
  const [excludeOpen, setExcludeOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [cards, setCards] = useState<readonly DashboardCard[]>(DEFAULT_DASHBOARD_LAYOUT.cards)
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle")
  const saveTimerRef = useRef<number | null>(null)

  // Load persisted layout from Collector backend (with localStorage fallback)
  useEffect(() => {
    let active = true
    async function loadLayout() {
      try {
        const remote = await collectorApi.getDashboardLayout(projectId)
        if (active && remote && remote.cards.length > 0) {
          const merged = mergeMissingDefaultCards(remote.cards)
          setCards(merged)
          try {
            window.localStorage.setItem(LOCAL_LAYOUT_KEY, JSON.stringify({ version: 1, cards: merged }))
          } catch {
            // Ignore quota errors
          }
          return
        }
      } catch {
        // Fallback to localStorage if Collector hasn't been restarted yet
      }
      try {
        const raw = window.localStorage.getItem(LOCAL_LAYOUT_KEY)
        if (raw) {
          const parsed = JSON.parse(raw) as DashboardLayout
          if (active && Array.isArray(parsed.cards) && parsed.cards.length > 0) {
            setCards(mergeMissingDefaultCards(parsed.cards))
          }
        }
      } catch {
        // Ignore malformed localStorage
      }
    }
    void loadLayout()
    return () => {
      active = false
    }
  }, [projectId])

  function persistCards(nextCards: DashboardCard[]) {
    setCards(nextCards)
    const layout: DashboardLayout = { version: 1, cards: nextCards }
    try {
      window.localStorage.setItem(LOCAL_LAYOUT_KEY, JSON.stringify(layout))
    } catch {
      // Ignore quota errors
    }

    setSaveState("saving")
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current)
    saveTimerRef.current = window.setTimeout(() => {
      void collectorApi
        .saveDashboardLayout(projectId, layout)
        .then(() => setSaveState("saved"))
        .catch(() => setSaveState("idle"))
    }, 350)
  }

  const mockDataset = useMemo(() => createMockTelemetryDataset(projectId), [projectId])
  const [uploadedDataset, setUploadedDataset] = useState<UploadedDataset | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const isUploadedMode = uploadedDataset !== null
  const isMockMode = !isUploadedMode && selectedVersion === MOCK_VERSION_TAG
  const [localDirData, setLocalDirData] = useState<{
    versions: readonly string[]
    sessions: readonly Session[]
    analytics: DashboardAnalyticsBundle
  } | null>(null)

  // Distinct build versions from local logs directory, builds & sessions (+ v0.0.0 mock preview)
  const availableVersions = useMemo(() => {
    if (uploadedDataset) {
      const set = new Set<string>()
      for (const session of uploadedDataset.sessions) {
        for (const v of session.versions) set.add(v)
      }
      return Array.from(set)
    }
    const set = new Set<string>([MOCK_VERSION_TAG])
    if (localDirData) {
      for (const v of localDirData.versions) set.add(v)
    }
    for (const build of builds) set.add(build.version)
    for (const session of sessions) {
      for (const v of session.versions) set.add(v)
    }
    return Array.from(set)
  }, [uploadedDataset, localDirData, builds, sessions])

  // Build IDs matching the selected version (for sessions without `versions` populated)
  const versionBuildIds = useMemo(() => {
    if (!selectedVersion || isMockMode || isUploadedMode) return null
    return new Set(builds.filter((b) => b.version === selectedVersion).map((b) => b.build_id))
  }, [builds, selectedVersion, isMockMode, isUploadedMode])

  // Sessions filtered by selected build version
  const versionSessions = useMemo(() => {
    if (uploadedDataset) {
      if (!selectedVersion) return uploadedDataset.sessions
      return uploadedDataset.sessions.filter((s) => s.versions.includes(selectedVersion))
    }
    if (isMockMode) return mockDataset.sessions
    if (localDirData) return localDirData.sessions
    if (!selectedVersion) return sessions
    return sessions.filter((s) => {
      if (s.versions.includes(selectedVersion)) return true
      if (versionBuildIds && s.build_ids.some((id) => versionBuildIds.has(id))) return true
      return false
    })
  }, [uploadedDataset, localDirData, sessions, selectedVersion, versionBuildIds, isMockMode, mockDataset.sessions])

  const excludedSet = useMemo(() => new Set(excludedIds), [excludedIds])
  const brushFilterSet = useMemo(
    () => (brushFilteredIds !== null ? new Set(brushFilteredIds) : null),
    [brushFilteredIds],
  )

  const nonExcludedSessions = useMemo(
    () => versionSessions.filter((s) => !excludedSet.has(s.session_id)),
    [versionSessions, excludedSet],
  )

  const includedSessions = useMemo(
    () =>
      brushFilterSet
        ? nonExcludedSessions.filter((s) => brushFilterSet.has(s.session_id))
        : nonExcludedSessions,
    [nonExcludedSessions, brushFilterSet],
  )

  const includedSessionIdSet = useMemo(
    () => new Set(includedSessions.map((s) => s.session_id)),
    [includedSessions],
  )

  const nonExcludedSessionIdSet = useMemo(
    () => new Set(nonExcludedSessions.map((s) => s.session_id)),
    [nonExcludedSessions],
  )

  // Clear scatter brush filter when switching version or project
  const prevScopeRef = useRef(`${projectId}::${selectedVersion}`)
  useEffect(() => {
    const scope = `${projectId}::${selectedVersion}`
    if (prevScopeRef.current !== scope) {
      prevScopeRef.current = scope
      setBrushFilteredIds(null)
    }
  }, [selectedVersion, projectId])

  // Read pre-aggregated analytics directly from Collector's local log directory (read-only)
  useEffect(() => {
    if (isMockMode || isUploadedMode) {
      setLocalDirData(null)
      return
    }
    let active = true
    const controller = new AbortController()
    const params = new URLSearchParams({ project_id: projectId })
    if (selectedVersion) params.set("version", selectedVersion)
    if (excludedIds.length > 0) params.set("exclude", excludedIds.join(","))
    if (brushFilteredIds !== null && brushFilteredIds.length > 0) {
      params.set("include", brushFilteredIds.join(","))
    }

    async function loadLocalAnalytics() {
      try {
        const res = await fetch(`/local-logs/analytics?${params.toString()}`, {
          method: "GET",
          signal: controller.signal,
        })
        if (!res.ok) return
        const payload = (await res.json()) as {
          versions: readonly string[]
          sessions: readonly Session[]
          analytics: DashboardAnalyticsBundle
        }
        if (active) {
          setLocalDirData(payload)
        }
      } catch {
        // Ignore abort / transient read errors
      }
    }
    void loadLocalAnalytics()
    return () => {
      active = false
      controller.abort()
    }
  }, [projectId, selectedVersion, excludedIds, brushFilteredIds, isMockMode, isUploadedMode])

  const allNonExcludedLogs = useMemo(() => {
    if (uploadedDataset) {
      return uploadedDataset.logs.filter((log) => nonExcludedSessionIdSet.has(log.session_id))
    }
    if (isMockMode) {
      return mockDataset.logs.filter((log) => !excludedSet.has(log.session_id))
    }
    return [] as readonly LogRecord[]
  }, [uploadedDataset, nonExcludedSessionIdSet, isMockMode, mockDataset.logs, excludedSet])

  const activeLogs = useMemo(() => {
    if (uploadedDataset) {
      return uploadedDataset.logs.filter((log) => includedSessionIdSet.has(log.session_id))
    }
    if (isMockMode) {
      return mockDataset.logs.filter((log) => includedSessionIdSet.has(log.session_id))
    }
    return [] as readonly LogRecord[]
  }, [uploadedDataset, includedSessionIdSet, isMockMode, mockDataset.logs])

  const totalRawLogCount =
    isUploadedMode || isMockMode ? activeLogs.length : (localDirData?.analytics.totalLogs ?? 0)

  function toggleExcludeSession(id: SessionId) {
    setExcludedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  function excludeSessionsBatch(ids: readonly SessionId[]) {
    if (ids.length === 0) return
    setExcludedIds((prev) => {
      const next = new Set(prev)
      for (const id of ids) next.add(id)
      return Array.from(next)
    })
    setBrushFilteredIds((prev) => {
      if (prev === null) return null
      const toRemove = new Set(ids)
      const remaining = prev.filter((id) => !toRemove.has(id))
      return remaining.length > 0 ? remaining : null
    })
  }

  function resetAllFilters() {
    setBrushFilteredIds(null)
    setExcludedIds([])
  }

  function handleAddWidget(kind: WidgetKind) {
    const entry = WIDGET_CATALOG.find((item) => item.kind === kind)
    if (!entry) return
    const spot = findNextSpot(cards, entry.defaultW, entry.defaultH)
    const nextCard: DashboardCard = {
      id: `${kind}-${Date.now()}`,
      kind,
      title: entry.label.replace(" (Chart Slot)", ""),
      x: spot.x,
      y: spot.y,
      w: entry.defaultW,
      h: entry.defaultH,
    }
    persistCards(resolveLayout([...cards, nextCard]))
    setAddOpen(false)
    setEditMode(true)
  }

  function handleRemoveCard(id: string) {
    persistCards(resolveLayout(cards.filter((c) => c.id !== id)))
  }

  function handleResetLayout() {
    persistCards([...DEFAULT_DASHBOARD_LAYOUT.cards])
  }

  function handleDownloadRawData() {
    if (!isUploadedMode && !isMockMode) {
      if (totalRawLogCount === 0) return
      const params = new URLSearchParams({ project_id: projectId })
      if (selectedVersion) params.set("version", selectedVersion)
      if (excludedIds.length > 0) params.set("exclude", excludedIds.join(","))
      if (brushFilteredIds !== null && brushFilteredIds.length > 0) {
        params.set("include", brushFilteredIds.join(","))
      }
      const link = document.createElement("a")
      link.href = `/local-logs/download?${params.toString()}`
      link.download = `${projectId}-${selectedVersion || "all"}-raw.ndjson`
      document.body.appendChild(link)
      link.click()
      link.remove()
      return
    }
    if (activeLogs.length === 0) return
    const ndjson = `${activeLogs.map((log) => JSON.stringify(log)).join("\n")}\n`
    const blob = new Blob([ndjson], { type: "application/x-ndjson;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    const versionPart = selectedVersion || "all"
    link.href = url
    link.download = `${projectId}-${versionPart}-raw.ndjson`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  async function handleUploadRawFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files
    if (!files || files.length === 0) return
    setUploadError(null)

    try {
      const allLogs: LogRecord[] = []
      const fileNames: string[] = []
      let totalSkipped = 0

      for (const file of Array.from(files)) {
        fileNames.push(file.name)
        const text = await file.text()
        const { logs, skipped } = parseRawTelemetryText(text)
        allLogs.push(...logs)
        totalSkipped += skipped
      }

      if (allLogs.length === 0) {
        setUploadError("유효한 텔레메트리 로그 레코드를 찾지 못했습니다. (.ndjson / .jsonl 파일을 확인해주세요)")
        return
      }

      const derivedSessions = buildSessionsFromLogs(allLogs)
      setUploadedDataset({
        fileNames,
        logs: allLogs,
        sessions: derivedSessions,
        skippedLines: totalSkipped,
      })
      setExcludedIds([])
      onSelectVersion("")
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "파일을 읽는 중 오류가 발생했습니다.")
    } finally {
      event.target.value = ""
    }
  }

  function handleClearUploadedData() {
    setUploadedDataset(null)
    setUploadError(null)
    setExcludedIds([])
  }

  return (
    <div>
      <section className="filter-bar" aria-label="Log Dashboard Filters">
        <div className="filter-bar-row">
          <div className="filter-group">
            <span className="filter-label">
              <Funnel size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />
              Build Version
            </span>
            <select
              className="select mono"
              aria-label="Filter by build version"
              value={selectedVersion}
              onChange={(event) => onSelectVersion(event.target.value)}
            >
              <option value="">
                All versions ({(uploadedDataset ? uploadedDataset.sessions : sessions).length} sessions)
              </option>
              {availableVersions.map((version) => (
                <option key={version} value={version}>
                  {version === MOCK_VERSION_TAG ? `${version} (Mock Preview)` : version}
                </option>
              ))}
            </select>

            <div className="popover-anchor">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setExcludeOpen((open) => !open)
                  setAddOpen(false)
                }}
              >
                <EyeSlash size={15} />
                Exclude Sessions
                {uploadedDataset ? (
          <div className="excluded-chips" style={{ alignItems: "center", gap: 8 }}>
            <span className="badge badge-ok" style={{ gap: 5 }}>
              <FileArrowUp size={13} />
              Uploaded Raw Data
            </span>
            <span className="mono" style={{ fontSize: 12, color: "var(--text-primary)" }}>
              {uploadedDataset.fileNames.join(", ")}
            </span>
            <span className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              ({uploadedDataset.logs.length.toLocaleString()} logs · {uploadedDataset.sessions.length} sessions
              {uploadedDataset.skippedLines > 0 ? ` · ${uploadedDataset.skippedLines} skipped` : ""})
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleClearUploadedData}
              style={{ marginLeft: "auto" }}
            >
              <X size={13} />
              Back to Live Data
            </button>
          </div>
        ) : null}

        {uploadError ? (
          <div className="excluded-chips" style={{ color: "var(--danger)", fontSize: 12.5 }}>
            <span>{uploadError}</span>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => setUploadError(null)}
              style={{ marginLeft: "auto" }}
            >
              <X size={13} />
            </button>
          </div>
        ) : null}

        {excludedIds.length > 0 ? (
                  <span className="badge badge-danger mono" style={{ height: 20, padding: "0 7px" }}>
                    -{excludedIds.length}
                  </span>
                ) : null}
              </button>

              {excludeOpen ? (
                <div className="popover-panel" role="dialog" aria-label="Exclude sessions">
                  <div className="popover-header">
                    <span>Sessions ({versionSessions.length})</span>
                    {uploadedDataset ? (
          <div className="excluded-chips" style={{ alignItems: "center", gap: 8 }}>
            <span className="badge badge-ok" style={{ gap: 5 }}>
              <FileArrowUp size={13} />
              Uploaded Raw Data
            </span>
            <span className="mono" style={{ fontSize: 12, color: "var(--text-primary)" }}>
              {uploadedDataset.fileNames.join(", ")}
            </span>
            <span className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              ({uploadedDataset.logs.length.toLocaleString()} logs · {uploadedDataset.sessions.length} sessions
              {uploadedDataset.skippedLines > 0 ? ` · ${uploadedDataset.skippedLines} skipped` : ""})
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleClearUploadedData}
              style={{ marginLeft: "auto" }}
            >
              <X size={13} />
              Back to Live Data
            </button>
          </div>
        ) : null}

        {uploadError ? (
          <div className="excluded-chips" style={{ color: "var(--danger)", fontSize: 12.5 }}>
            <span>{uploadError}</span>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => setUploadError(null)}
              style={{ marginLeft: "auto" }}
            >
              <X size={13} />
            </button>
          </div>
        ) : null}

        {excludedIds.length > 0 ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => setExcludedIds([])}
                      >
                        Clear all
                      </button>
                    ) : null}
                  </div>
                  <div className="popover-list">
                    {versionSessions.length === 0 ? (
                      <div style={{ padding: 14, color: "var(--text-muted)", fontSize: 12.5 }}>
                        No sessions in this version.
                      </div>
                    ) : (
                      versionSessions.map((session) => {
                        const isExcluded = excludedSet.has(session.session_id)
                        return (
                          <label key={session.session_id} className="session-toggle-item">
                            <span className="session-toggle-left">
                              <input
                                type="checkbox"
                                checked={isExcluded}
                                onChange={() => toggleExcludeSession(session.session_id)}
                              />
                              <span
                                className="session-toggle-id mono"
                                style={{
                                  textDecoration: isExcluded ? "line-through" : undefined,
                                  color: isExcluded ? "var(--text-muted)" : undefined,
                                }}
                              >
                                {session.session_id}
                              </span>
                            </span>
                            <span className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                              {session.log_count} logs
                            </span>
                          </label>
                        )
                      })
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".ndjson,.jsonl,.json,.txt"
              multiple
              style={{ display: "none" }}
              onChange={(event) => void handleUploadRawFiles(event)}
            />

            <button
              type="button"
              className={`btn${isUploadedMode ? " btn-primary" : ""}`}
              onClick={() => fileInputRef.current?.click()}
              title="Upload local .ndjson / .jsonl raw telemetry files"
            >
              <UploadSimple size={15} />
              Upload Raw Data
            </button>

            <button
              type="button"
              className="btn"
              onClick={handleDownloadRawData}
              disabled={totalRawLogCount === 0}
              title={`Download ${totalRawLogCount} raw log records as NDJSON`}
            >
              <DownloadSimple size={15} />
              Raw Data ({totalRawLogCount})
            </button>
          </div>

          <div className="filter-group">
            {saveState === "saved" ? (
              <span className="badge badge-ok">
                <Check size={12} />
                Layout saved
              </span>
            ) : saveState === "saving" ? (
              <span className="badge">Saving…</span>
            ) : null}

            <div className="popover-anchor">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setAddOpen((open) => !open)
                  setExcludeOpen(false)
                }}
              >
                <Plus size={15} />
                Add Card
              </button>

              {addOpen ? (
                <div className="popover-panel" style={{ right: 0, left: "auto" }} role="dialog" aria-label="Add card">
                  <div className="popover-header">
                    <span>Add Dashboard Card</span>
                  </div>
                  <div className="popover-list">
                    {WIDGET_CATALOG.map((entry) => (
                      <button
                        key={entry.kind}
                        type="button"
                        className="session-toggle-item"
                        style={{ border: 0, background: "transparent", textAlign: "left", width: "100%" }}
                        onClick={() => handleAddWidget(entry.kind)}
                      >
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <span style={{ fontWeight: 600, fontSize: 13, color: "var(--text-primary)" }}>
                            {entry.label}
                          </span>
                          <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                            {entry.description}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            {editMode ? (
              <button type="button" className="btn" onClick={handleResetLayout} title="Reset to default layout">
                <ArrowCounterClockwise size={15} />
                Reset
              </button>
            ) : null}

            <button
              type="button"
              className={`btn${editMode ? " btn-primary" : ""}`}
              onClick={() => setEditMode((v) => !v)}
            >
              {editMode ? <Check size={15} /> : <PencilSimple size={15} />}
              {editMode ? "Done Editing" : "Edit Layout"}
            </button>
          </div>
        </div>

        {uploadedDataset ? (
          <div className="excluded-chips" style={{ alignItems: "center", gap: 8 }}>
            <span className="badge badge-ok" style={{ gap: 5 }}>
              <FileArrowUp size={13} />
              Uploaded Raw Data
            </span>
            <span className="mono" style={{ fontSize: 12, color: "var(--text-primary)" }}>
              {uploadedDataset.fileNames.join(", ")}
            </span>
            <span className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              ({uploadedDataset.logs.length.toLocaleString()} logs · {uploadedDataset.sessions.length} sessions
              {uploadedDataset.skippedLines > 0 ? ` · ${uploadedDataset.skippedLines} skipped` : ""})
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleClearUploadedData}
              style={{ marginLeft: "auto" }}
            >
              <X size={13} />
              Back to Live Data
            </button>
          </div>
        ) : null}

        {uploadError ? (
          <div className="excluded-chips" style={{ color: "var(--danger)", fontSize: 12.5 }}>
            <span>{uploadError}</span>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => setUploadError(null)}
              style={{ marginLeft: "auto" }}
            >
              <X size={13} />
            </button>
          </div>
        ) : null}

        {brushFilteredIds !== null ? (
          <div className="excluded-chips" style={{ alignItems: "center", gap: 8 }}>
            <span className="badge badge-ok mono">
              <Funnel size={12} /> Scatter Filter ({brushFilteredIds.length} sessions)
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                excludeSessionsBatch(brushFilteredIds)
                setBrushFilteredIds(null)
              }}
            >
              <EyeSlash size={12} /> Exclude Filtered
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setBrushFilteredIds(null)}>
              <X size={12} /> Clear Filter
            </button>
          </div>
        ) : null}

        {excludedIds.length > 0 ? (
          <div className="excluded-chips">
            <span style={{ fontSize: 11.5, color: "var(--text-muted)", marginRight: 4 }}>Excluded:</span>
            {excludedIds.map((id) => (
              <span key={id} className="chip mono">
                {id}
                <button
                  type="button"
                  onClick={() => toggleExcludeSession(id)}
                  aria-label={`Restore session ${id}`}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        ) : null}
      </section>

      <GridCanvas
        cards={cards}
        editMode={editMode}
        context={{
          projectId,
          selectedVersion,
          sessions: includedSessions,
          allNonExcludedSessions: nonExcludedSessions,
          logs: activeLogs,
          allNonExcludedLogs,
          analytics: isUploadedMode || isMockMode ? null : (localDirData?.analytics ?? null),
          excludedIds,
          excludedCount: versionSessions.length - nonExcludedSessions.length,
          brushFilteredIds,
          useLocalEndpoint: !isUploadedMode && !isMockMode,
          onExcludeSession: toggleExcludeSession,
          onExcludeSessions: excludeSessionsBatch,
          onSetBrushFilter: setBrushFilteredIds,
          onClearBrushFilter: () => setBrushFilteredIds(null),
          onClearExcluded: () => setExcludedIds([]),
          onResetAllFilters: resetAllFilters,
        }}
        onChangeCards={persistCards}
        onRemoveCard={handleRemoveCard}
      />
    </div>
  )
}
