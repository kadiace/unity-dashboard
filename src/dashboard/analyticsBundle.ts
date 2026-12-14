import type { LogRecord, Session } from "../api/schemas"
import {
  computeDropoffAutopsy,
  computeFunnelBoxPlots,
  computeFunnelMetrics,
  computeNavigationFlow,
  computeProgressionSplit,
  computePuzzleBoxPlots,
  computePuzzleDetails,
  computePuzzleMatrix,
  computeReentryNoise,
  computeRoomHeatmaps,
  type DropoffAutopsyMetrics,
  type FunnelBoxPlotItem,
  type FunnelMetrics,
  type NavigationFlowMetrics,
  type ProgressionSplitMetrics,
  type PuzzleBoxPlotItem,
  type PuzzleDetailSummary,
  type PuzzleMatrixPoint,
  type ReentryNoiseMetrics,
  type RoomHeatmapData,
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
  roomHeatmaps: readonly RoomHeatmapData[]
  navigationFlow: NavigationFlowMetrics
  totalLogs: number
}

export function computeAnalyticsBundle(
  logs: readonly LogRecord[],
  sessions: readonly Session[],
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
    roomHeatmaps: computeRoomHeatmaps(logs),
    navigationFlow: computeNavigationFlow(logs),
    totalLogs: logs.length,
  }
}
