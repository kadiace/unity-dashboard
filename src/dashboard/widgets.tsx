import {
  ChartBar,
  ChartLine,
  ChartPieSlice,
  DownloadSimple,
  EyeSlash,
  ListBullets,
  Pulse,
  SquaresFour,
} from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { buildSessionExportUrl } from "../api/client"
import type { DashboardCard, ProjectId, Session, SessionId, WidgetKind } from "../api/schemas"

export interface WidgetContext {
  projectId: ProjectId
  selectedVersion: string
  sessions: readonly Session[]
  excludedCount: number
  onExcludeSession: (sessionId: SessionId) => void
}

export interface WidgetCatalogEntry {
  kind: WidgetKind
  label: string
  description: string
  defaultW: number
  defaultH: number
}

export const WIDGET_CATALOG: readonly WidgetCatalogEntry[] = [
  {
    kind: "kpi-summary",
    label: "Overview Metrics",
    description: "Active sessions, logs, and error rate KPIs",
    defaultW: 12,
    defaultH: 2,
  },
  {
    kind: "chart-slot-errors",
    label: "Error Trend (Chart Slot)",
    description: "Placeholder slot ready for error trend chart",
    defaultW: 6,
    defaultH: 4,
  },
  {
    kind: "chart-slot-events",
    label: "Event Distribution (Chart Slot)",
    description: "Placeholder slot ready for event breakdown chart",
    defaultW: 6,
    defaultH: 4,
  },
  {
    kind: "chart-slot-timeline",
    label: "Session Timeline (Chart Slot)",
    description: "Placeholder slot ready for time-series chart",
    defaultW: 7,
    defaultH: 4,
  },
  {
    kind: "session-list",
    label: "Included Sessions",
    description: "Compact session list with quick exclude & export",
    defaultW: 5,
    defaultH: 4,
  },
  {
    kind: "chart-slot-custom",
    label: "Custom Chart Slot",
    description: "Empty card slot for future custom visualization",
    defaultW: 4,
    defaultH: 3,
  },
]

export function renderWidgetIcon(kind: WidgetKind): ReactNode {
  switch (kind) {
    case "kpi-summary":
      return <Pulse size={15} />
    case "chart-slot-errors":
      return <ChartLine size={15} />
    case "chart-slot-events":
      return <ChartPieSlice size={15} />
    case "chart-slot-timeline":
      return <ChartBar size={15} />
    case "session-list":
      return <ListBullets size={15} />
    case "chart-slot-custom":
      return <SquaresFour size={15} />
  }
}

export function renderWidgetBody(card: DashboardCard, ctx: WidgetContext): ReactNode {
  const totalLogs = ctx.sessions.reduce((sum, s) => sum + s.log_count, 0)
  const totalErrors = ctx.sessions.reduce((sum, s) => sum + s.error_count, 0)
  const errorRate = totalLogs > 0 ? ((totalErrors / totalLogs) * 100).toFixed(2) : "0.00"

  if (card.kind === "kpi-summary") {
    return (
      <div className="kpi-grid">
        <div className="kpi-tile">
          <span className="kpi-label">Active Sessions</span>
          <span className="kpi-value mono">{ctx.sessions.length}</span>
        </div>
        <div className="kpi-tile">
          <span className="kpi-label">Excluded</span>
          <span className="kpi-value mono" style={{ color: ctx.excludedCount > 0 ? "var(--danger)" : undefined }}>
            {ctx.excludedCount}
          </span>
        </div>
        <div className="kpi-tile">
          <span className="kpi-label">Total Logs</span>
          <span className="kpi-value mono">{totalLogs.toLocaleString()}</span>
        </div>
        <div className="kpi-tile">
          <span className="kpi-label">Errors</span>
          <span className="kpi-value mono" style={{ color: totalErrors > 0 ? "var(--danger)" : "var(--ok)" }}>
            {totalErrors.toLocaleString()}
          </span>
        </div>
        <div className="kpi-tile">
          <span className="kpi-label">Error Rate</span>
          <span className="kpi-value mono">{errorRate}%</span>
        </div>
      </div>
    )
  }

  if (card.kind === "session-list") {
    if (ctx.sessions.length === 0) {
      return (
        <div className="chart-slot">
          <ListBullets size={22} />
          <span className="chart-slot-title">No sessions in current filter</span>
          <span className="chart-slot-sub">
            Switch build version or clear session exclusions to view telemetry sessions.
          </span>
        </div>
      )
    }
    return (
      <div className="session-mini-list">
        {ctx.sessions.map((session) => (
          <div key={session.session_id} className="session-mini-row">
            <div className="session-mini-meta">
              <span className="session-mini-id mono">{session.session_id}</span>
              <span className="session-mini-sub">
                <span className="mono">{session.log_count}</span> logs ·{" "}
                <span
                  className="mono"
                  style={{ color: session.error_count > 0 ? "var(--danger)" : "var(--ok)" }}
                >
                  {session.error_count} errors
                </span>
              </span>
            </div>
            <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
              <a
                className="btn btn-sm btn-ghost"
                href={buildSessionExportUrl(ctx.projectId, session.session_id)}
                download
                title="Download JSONL"
              >
                <DownloadSimple size={14} />
              </a>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => ctx.onExcludeSession(session.session_id)}
                title="Exclude session from dashboard"
              >
                <EyeSlash size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
    )
  }

  // Chart placeholder slots (ready for future chart library drop-in)
  return (
    <div className="chart-slot">
      {renderWidgetIcon(card.kind)}
      <span className="chart-slot-title">Chart Slot — {card.title}</span>
      <span className="chart-slot-sub">
        Scope: <span className="mono">{ctx.selectedVersion || "All versions"}</span> ·{" "}
        <span className="mono">{ctx.sessions.length}</span> sessions ·{" "}
        <span className="mono">{totalLogs.toLocaleString()}</span> logs
      </span>
    </div>
  )
}
