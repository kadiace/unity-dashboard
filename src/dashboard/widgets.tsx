import {
  ArrowCounterClockwise,
  Bug,
  ChartBar,
  ChartLine,
  ChartPieSlice,
  ChartScatter,
  Crosshair,
  DownloadSimple,
  EyeSlash,
  FunnelSimple,
  GitBranch,
  ListBullets,
  MapTrifold,
  Pulse,
  SquaresFour,
  UsersThree,
  WarningOctagon,
  Wrench,
} from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { buildSessionExportUrl } from "../api/client"
import type {
  DashboardCard,
  LogRecord,
  ProjectId,
  Session,
  SessionId,
  WidgetKind,
} from "../api/schemas"
import {
  FunnelBoxPlotChart,
  FunnelChart,
  NavigationFlowChart,
  PuzzleBoxPlotsChart,
  PuzzleMatrixChart,
  PuzzleSingleBoxPlotChart,
  ReentryNoiseChart,
  RoomHeatmapChart,
} from "./AnalyticsCharts"
import {
  computeDropoffAutopsy,
  computeFunnelBoxPlots,
  computeFunnelMetrics,
  computeNavigationFlow,
  computePlayerArchetypes,
  computeProgressionSplit,
  computePuzzleBoxPlots,
  computePuzzleDetails,
  computePuzzleMatrix,
  computeReentryNoise,
  computeRoomHeatmaps,
  computeTelemetryHealth,
  computeToolCausality,
} from "./analytics"
import type { DashboardAnalyticsBundle } from "./analyticsBundle"
import {
  DropoffAutopsyPanel,
  ErrorHealthPanel,
  PlayerArchetypeScatterPanel,
  ProgressionSplitPanel,
  PuzzleDetailPanel,
  ToolCausalityPanel,
} from "./InsightCharts"

export interface WidgetContext {
  projectId: ProjectId
  selectedVersion: string
  sessions: readonly Session[]
  allNonExcludedSessions?: readonly Session[]
  logs: readonly LogRecord[]
  allNonExcludedLogs?: readonly LogRecord[]
  analytics?: DashboardAnalyticsBundle | null
  excludedIds: readonly SessionId[]
  excludedCount: number
  brushFilteredIds: readonly SessionId[] | null
  useLocalEndpoint: boolean
  onExcludeSession: (sessionId: SessionId) => void
  onExcludeSessions: (sessionIds: readonly SessionId[]) => void
  onSetBrushFilter: (sessionIds: readonly SessionId[] | null) => void
  onClearBrushFilter: () => void
  onClearExcluded: () => void
  onResetAllFilters: () => void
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
    kind: "chart-funnel",
    label: "Funnel & Drop-off",
    description: "Progression checkpoints and session clear time",
    defaultW: 6,
    defaultH: 4,
  },
  {
    kind: "chart-puzzle-matrix",
    label: "Puzzle Difficulty Matrix",
    description: "All-puzzle difficulty overview scatter (noise-filtered)",
    defaultW: 6,
    defaultH: 4,
  },
  {
    kind: "chart-puzzle-detail",
    label: "Puzzle Deep Inspector",
    description: "Toggle individual puzzles for time share, cliff, distributions, cognitive load & piece friction",
    defaultW: 12,
    defaultH: 7,
  },
  {
    kind: "chart-reentry-noise",
    label: "Unnecessary Re-entry & Noise",
    description: "Short accidental re-entries (<=5s & <=1 move) excluded from puzzle stats vs true abandons",
    defaultW: 6,
    defaultH: 5,
  },
  {
    kind: "chart-dropoff-autopsy",
    label: "Drop-off Autopsy",
    description: "Incomplete session cause classification and final 10s behavior inspection",
    defaultW: 6,
    defaultH: 5,
  },
  {
    kind: "chart-progression-split",
    label: "Progression Path & Post-Unlock Split",
    description: "Actual puzzle order, tutorial skip rate, bimodal floor-2 unlock delay & post-demo continue rate",
    defaultW: 12,
    defaultH: 6,
  },
  {
    kind: "chart-tool-causality",
    label: "Special Gimmicks & Tool Causality",
    description: "Unified Silex, Talio 2-step causality matrix, burst alerts & Mirror gimmick metrics",
    defaultW: 12,
    defaultH: 6,
  },
  {
    kind: "chart-player-archetype",
    label: "Player Archetype Scatter",
    description: "Drag-to-filter & exclude sessions by Undo/Restart or Speed/Misops archetypes",
    defaultW: 12,
    defaultH: 6,
  },
  {
    kind: "chart-room-heatmap",
    label: "Room Affordance Heatmap",
    description: "Room click heatmap & mouse paths with room switcher",
    defaultW: 7,
    defaultH: 6,
  },
  {
    kind: "chart-navigation-flow",
    label: "Navigation & Map Flow",
    description: "Scene transitions, map floor/guide & locked door clicks",
    defaultW: 5,
    defaultH: 5,
  },
  {
    kind: "chart-error-health",
    label: "Runtime Error & Telemetry Health",
    description: "Error signatures, 5-line infinite-scroll error logs (log-only drag copy), unfinished starts & events",
    defaultW: 12,
    defaultH: 5,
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
    case "chart-funnel":
      return <FunnelSimple size={15} />
    case "chart-funnel-boxplot":
      return <ChartBar size={15} />
    case "chart-puzzle-matrix":
      return <ChartScatter size={15} />
    case "chart-puzzle-detail":
    case "chart-puzzle-boxplots":
    case "chart-puzzle-clear-time":
    case "chart-puzzle-moves":
    case "chart-puzzle-undos":
    case "chart-puzzle-restarts":
      return <ChartBar size={15} />
    case "chart-reentry-noise":
      return <ArrowCounterClockwise size={15} />
    case "chart-dropoff-autopsy":
      return <WarningOctagon size={15} />
    case "chart-progression-split":
      return <GitBranch size={15} />
    case "chart-tool-causality":
      return <Wrench size={15} />
    case "chart-player-archetype":
      return <UsersThree size={15} />
    case "chart-room-heatmap":
      return <Crosshair size={15} />
    case "chart-navigation-flow":
      return <MapTrifold size={15} />
    case "chart-error-health":
      return <Bug size={15} />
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

  if (card.kind === "chart-funnel") {
    return <FunnelChart metrics={ctx.analytics?.funnel ?? computeFunnelMetrics(ctx.logs, ctx.sessions)} />
  }

  if (card.kind === "chart-funnel-boxplot") {
    return <FunnelBoxPlotChart items={ctx.analytics?.funnelBoxPlots ?? computeFunnelBoxPlots(ctx.logs)} />
  }

  if (card.kind === "chart-puzzle-matrix") {
    return <PuzzleMatrixChart points={ctx.analytics?.puzzleMatrix ?? computePuzzleMatrix(ctx.logs)} />
  }

  if (card.kind === "chart-puzzle-detail") {
    return <PuzzleDetailPanel summary={ctx.analytics?.puzzleDetails ?? computePuzzleDetails(ctx.logs)} />
  }

  if (card.kind === "chart-puzzle-boxplots") {
    return <PuzzleBoxPlotsChart items={ctx.analytics?.puzzleBoxPlots ?? computePuzzleBoxPlots(ctx.logs)} />
  }

  if (card.kind === "chart-puzzle-clear-time") {
    return (
      <PuzzleSingleBoxPlotChart
        items={ctx.analytics?.puzzleBoxPlots ?? computePuzzleBoxPlots(ctx.logs)}
        metric="clearSec"
      />
    )
  }

  if (card.kind === "chart-puzzle-moves") {
    return (
      <PuzzleSingleBoxPlotChart
        items={ctx.analytics?.puzzleBoxPlots ?? computePuzzleBoxPlots(ctx.logs)}
        metric="moves"
      />
    )
  }

  if (card.kind === "chart-puzzle-undos") {
    return (
      <PuzzleSingleBoxPlotChart
        items={ctx.analytics?.puzzleBoxPlots ?? computePuzzleBoxPlots(ctx.logs)}
        metric="undos"
      />
    )
  }

  if (card.kind === "chart-puzzle-restarts") {
    return (
      <PuzzleSingleBoxPlotChart
        items={ctx.analytics?.puzzleBoxPlots ?? computePuzzleBoxPlots(ctx.logs)}
        metric="restarts"
      />
    )
  }

  if (card.kind === "chart-reentry-noise") {
    return <ReentryNoiseChart metrics={ctx.analytics?.reentryNoise ?? computeReentryNoise(ctx.logs)} />
  }

  if (card.kind === "chart-dropoff-autopsy") {
    return (
      <DropoffAutopsyPanel
        metrics={ctx.analytics?.dropoffAutopsy ?? computeDropoffAutopsy(ctx.logs, ctx.sessions)}
        onExcludeSession={ctx.onExcludeSession}
      />
    )
  }

  if (card.kind === "chart-progression-split") {
    return (
      <ProgressionSplitPanel
        metrics={ctx.analytics?.progressionSplit ?? computeProgressionSplit(ctx.logs, ctx.sessions)}
      />
    )
  }

  if (card.kind === "chart-tool-causality") {
    return (
      <ToolCausalityPanel
        metrics={ctx.analytics?.toolCausality ?? computeToolCausality(ctx.logs)}
      />
    )
  }

  if (card.kind === "chart-player-archetype") {
    const archetypeMetrics =
      ctx.analytics?.playerArchetypes ??
      computePlayerArchetypes(
        ctx.allNonExcludedLogs ?? ctx.logs,
        ctx.allNonExcludedSessions ?? ctx.sessions,
      )
    return (
      <PlayerArchetypeScatterPanel
        metrics={archetypeMetrics}
        brushFilteredIds={ctx.brushFilteredIds}
        excludedCount={ctx.excludedCount}
        onSetBrushFilter={ctx.onSetBrushFilter}
        onExcludeSessions={ctx.onExcludeSessions}
        onClearBrushFilter={ctx.onClearBrushFilter}
        onClearExcluded={ctx.onClearExcluded}
        onResetAllFilters={ctx.onResetAllFilters}
      />
    )
  }

  if (card.kind === "chart-error-health") {
    return (
      <ErrorHealthPanel
        metrics={ctx.analytics?.telemetryHealth ?? computeTelemetryHealth(ctx.logs, ctx.sessions)}
        projectId={ctx.projectId}
        selectedVersion={ctx.selectedVersion}
        excludedIds={ctx.excludedIds}
        brushFilteredIds={ctx.brushFilteredIds}
        useLocalEndpoint={ctx.useLocalEndpoint}
        fallbackLogs={ctx.logs}
      />
    )
  }

  if (card.kind === "chart-room-heatmap") {
    return <RoomHeatmapChart rooms={ctx.analytics?.roomHeatmaps ?? computeRoomHeatmaps(ctx.logs)} />
  }

  if (card.kind === "chart-navigation-flow") {
    return <NavigationFlowChart metrics={ctx.analytics?.navigationFlow ?? computeNavigationFlow(ctx.logs)} />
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
                href={
                  ctx.analytics
                    ? `/local-logs/download?${new URLSearchParams({
                        project_id: ctx.projectId,
                        ...(ctx.selectedVersion ? { version: ctx.selectedVersion } : {}),
                        session_id: session.session_id,
                      }).toString()}`
                    : buildSessionExportUrl(ctx.projectId, session.session_id)
                }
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
