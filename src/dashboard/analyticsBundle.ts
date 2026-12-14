import type { LogRecord, Session } from "../api/schemas"
import {
  computeFunnelBoxPlots,
  computeFunnelMetrics,
  computeNavigationFlow,
  computePuzzleBoxPlots,
  computePuzzleMatrix,
  computeReentryNoise,
  computeRoomHeatmaps,
  type FunnelBoxPlotItem,
  type FunnelMetrics,
  type NavigationFlowMetrics,
  type PuzzleBoxPlotItem,
  type PuzzleMatrixPoint,
  type ReentryNoiseMetrics,
  type RoomHeatmapData,
} from "./analytics"

export interface DashboardAnalyticsBundle {
  funnel: FunnelMetrics
  funnelBoxPlots: readonly FunnelBoxPlotItem[]
  puzzleMatrix: readonly PuzzleMatrixPoint[]
  puzzleBoxPlots: readonly PuzzleBoxPlotItem[]
  reentryNoise: ReentryNoiseMetrics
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
    reentryNoise: computeReentryNoise(logs),
    roomHeatmaps: computeRoomHeatmaps(logs),
    navigationFlow: computeNavigationFlow(logs),
    totalLogs: logs.length,
  }
}
