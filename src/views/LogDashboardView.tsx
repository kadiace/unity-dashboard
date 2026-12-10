import {
  ArrowCounterClockwise,
  Check,
  DownloadSimple,
  EyeSlash,
  Funnel,
  PencilSimple,
  Plus,
  X,
} from "@phosphor-icons/react"
import { useEffect, useMemo, useRef, useState } from "react"
import { collectorApi } from "../api/client"
import type {
  Build,
  DashboardCard,
  DashboardLayout,
  LogRecord,
  ProjectId,
  Session,
  SessionId,
  WidgetKind,
} from "../api/schemas"
import { GridCanvas } from "../dashboard/GridCanvas"
import {
  DEFAULT_DASHBOARD_LAYOUT,
  findNextSpot,
  resolveLayout,
} from "../dashboard/gridEngine"
import { createMockTelemetryDataset, MOCK_VERSION_TAG } from "../dashboard/mockTelemetry"
import { WIDGET_CATALOG } from "../dashboard/widgets"

const LOCAL_LAYOUT_KEY = "vm-dashboard-layout-v5"

function mergeMissingDefaultCards(saved: readonly DashboardCard[]): DashboardCard[] {
  const filtered = saved
    .filter((c) => c.kind !== "chart-puzzle-boxplots" && c.kind !== "chart-funnel-boxplot")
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
  const isMockMode = selectedVersion === MOCK_VERSION_TAG
  const [fetchedLogs, setFetchedLogs] = useState<readonly LogRecord[]>([])

  // Distinct build versions from both builds & sessions (+ v0.0.0 mock preview)
  const availableVersions = useMemo(() => {
    const set = new Set<string>([MOCK_VERSION_TAG])
    for (const build of builds) set.add(build.version)
    for (const session of sessions) {
      for (const v of session.versions) set.add(v)
    }
    return Array.from(set)
  }, [builds, sessions])

  // Build IDs matching the selected version (for sessions without `versions` populated)
  const versionBuildIds = useMemo(() => {
    if (!selectedVersion || isMockMode) return null
    return new Set(builds.filter((b) => b.version === selectedVersion).map((b) => b.build_id))
  }, [builds, selectedVersion, isMockMode])

  // Sessions filtered by selected build version
  const versionSessions = useMemo(() => {
    if (isMockMode) return mockDataset.sessions
    if (!selectedVersion) return sessions
    return sessions.filter((s) => {
      if (s.versions.includes(selectedVersion)) return true
      if (versionBuildIds && s.build_ids.some((id) => versionBuildIds.has(id))) return true
      return false
    })
  }, [sessions, selectedVersion, versionBuildIds, isMockMode, mockDataset.sessions])

  const excludedSet = useMemo(() => new Set(excludedIds), [excludedIds])

  const includedSessions = useMemo(
    () => versionSessions.filter((s) => !excludedSet.has(s.session_id)),
    [versionSessions, excludedSet],
  )

  // Load real telemetry logs for included sessions when not in v0.0.0 mock preview
  useEffect(() => {
    if (isMockMode) {
      setFetchedLogs([])
      return
    }
    if (includedSessions.length === 0) {
      setFetchedLogs([])
      return
    }
    let active = true
    async function loadLogs() {
      const targetSessions = includedSessions.slice(0, 20)
      const pages = await Promise.all(
        targetSessions.map((session) =>
          collectorApi
            .listLogs({ projectId, sessionId: session.session_id, limit: 500 })
            .then((page) => page.logs)
            .catch(() => [] as LogRecord[]),
        ),
      )
      if (active) {
        setFetchedLogs(pages.flat())
      }
    }
    void loadLogs()
    return () => {
      active = false
    }
  }, [projectId, includedSessions, isMockMode])

  const activeLogs = useMemo(() => {
    if (isMockMode) {
      return mockDataset.logs.filter((log) => !excludedSet.has(log.session_id))
    }
    return fetchedLogs
  }, [isMockMode, mockDataset.logs, excludedSet, fetchedLogs])

  function toggleExcludeSession(id: SessionId) {
    setExcludedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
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
              <option value="">All versions ({sessions.length} sessions)</option>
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

            <button
              type="button"
              className="btn"
              onClick={handleDownloadRawData}
              disabled={activeLogs.length === 0}
              title={`Download ${activeLogs.length} raw log records as NDJSON`}
            >
              <DownloadSimple size={15} />
              Raw Data ({activeLogs.length})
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
          logs: activeLogs,
          excludedCount: versionSessions.length - includedSessions.length,
          onExcludeSession: toggleExcludeSession,
        }}
        onChangeCards={persistCards}
        onRemoveCard={handleRemoveCard}
      />
    </div>
  )
}
