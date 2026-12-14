import type { LogRecord, Session } from "../api/schemas"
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
  type DropoffAutopsyMetrics,
  type FunnelBoxPlotItem,
  type FunnelMetrics,
  type NavigationFlowMetrics,
  type PlayerArchetypeMetrics,
  type ProgressionSplitMetrics,
  type PuzzleBoxPlotItem,
  type PuzzleDetailSummary,
  type PuzzleMatrixPoint,
  type ReentryNoiseMetrics,
  type RoomHeatmapData,
  type TelemetryHealthMetrics,
  type ToolCausalityMetrics,
} from "./analytics"

export interface DashboardAnalyticsBundle {
  funnel: FunnelMetrics
  funnelBoxPlots: readonly FunnelBoxPlotItem[]
  puzzleMatrix: readonly PuzzleMatrixPoint[]
  puzzleBoxPlots: readonly PuzzleBoxPlotItem[]
  puzzleDetails: PuzzleDetailSummary
  reentryNoise: ReentryNoiseMetrics
  dropoffAutopsy: DropoffAutopsyMetrics
  progressionSplit: ProgressionSplitMetrics
  toolCausality: ToolCausalityMetrics
  playerArchetypes: PlayerArchetypeMetrics
  telemetryHealth: TelemetryHealthMetrics
  roomHeatmaps: readonly RoomHeatmapData[]
  navigationFlow: NavigationFlowMetrics
  totalLogs: number
}

export function computeAnalyticsBundle(
  logs: readonly LogRecord[],
  sessions: readonly Session[],
  allVersionLogs?: readonly LogRecord[],
  allVersionSessions?: readonly Session[],
): DashboardAnalyticsBundle {
  return {
    funnel: computeFunnelMetrics(logs, sessions),
    funnelBoxPlots: computeFunnelBoxPlots(logs),
    puzzleMatrix: computePuzzleMatrix(logs),
    puzzleBoxPlots: computePuzzleBoxPlots(logs),
    puzzleDetails: computePuzzleDetails(logs),
    reentryNoise: computeReentryNoise(logs),
    dropoffAutopsy: computeDropoffAutopsy(logs, sessions),
    progressionSplit: computeProgressionSplit(logs, sessions),
    toolCausality: computeToolCausality(logs),
    playerArchetypes: computePlayerArchetypes(
      allVersionLogs ?? logs,
      allVersionSessions ?? sessions,
    ),
    telemetryHealth: computeTelemetryHealth(logs, sessions),
    roomHeatmaps: computeRoomHeatmaps(logs),
    navigationFlow: computeNavigationFlow(logs),
    totalLogs: logs.length,
  }
}
