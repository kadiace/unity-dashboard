import type { LogRecord, Session } from "../api/schemas"

export interface FunnelStepMetric {
  id: string
  label: string
  sessions: number
  rate: number
  dropOff: number
  avgElapsedSec: number | null
  sdElapsedSec: number | null
}

export interface FunnelMetrics {
  totalSessions: number
  steps: readonly FunnelStepMetric[]
  avgSessionClearSec: number | null
}

export interface PuzzleMatrixPoint {
  puzzleId: string
  attempts: number
  clears: number
  abandons: number
  avgClearSec: number
  clearSecQ1: number
  clearSecQ3: number
  avgMoves: number
  avgUndos: number
  avgRestarts: number
  avgThinkSec: number
  avgToolMisops: number
  abandonRate: number
}

export interface RoomClickPoint {
  x: number
  y: number
  targetId: string
  isHit: boolean
}

export interface RoomTargetStat {
  targetId: string
  hovers: number
  clicks: number
  conversionRate: number | null
}

export interface RoomHeatmapData {
  roomId: string
  label: string
  clicks: readonly RoomClickPoint[]
  paths: readonly (readonly { x: number; y: number }[])[]
  targets: readonly RoomTargetStat[]
  emptyClickCount: number
  hitClickCount: number
}

export interface SceneTransitionEdge {
  from: string
  to: string
  count: number
  avgDwellSec: number
}

export interface SceneDwellStat {
  scene: string
  avgDwellSec: number
  sdDwellSec: number
  count: number
}

export interface NavigationFlowMetrics {
  transitions: readonly SceneTransitionEdge[]
  mapFloorClicks: readonly { floorId: string; total: number; locked: number }[]
  mapGuideClicks: number
  lockedDoorClicks: number
  sceneDwells: readonly SceneDwellStat[]
}

export interface BoxPlotStats {
  count: number
  min: number
  q1: number
  median: number
  q3: number
  max: number
  mean: number
}

export interface FunnelBoxPlotItem {
  id: string
  label: string
  stats: BoxPlotStats
}

export interface PuzzleBoxPlotItem {
  puzzleId: string
  clearSec: BoxPlotStats | null
  moves: BoxPlotStats | null
  undos: BoxPlotStats | null
  restarts: BoxPlotStats | null
}

export interface ReentryNoiseRow {
  puzzleId: string
  roomId: string
  totalStarts: number
  validAttempts: number
  shortClearedNoise: number
  shortNewNoise: number
  clearedReentries: number
  noiseRate: number
  trueAbandons: number
  unfinishedDropouts: number
}

export interface ReentryNoiseMetrics {
  totalSessions: number
  totalStarts: number
  totalValidAttempts: number
  totalNoiseAbandons: number
  noiseRate: number
  shortClearedNoise: number
  shortNewNoise: number
  clearedReentries: number
  avgReentriesPerSession: number
  trueAbandons: number
  unfinishedDropouts: number
  rows: readonly ReentryNoiseRow[]
}

export interface PuzzleAttemptRecord {
  sessionId: string
  puzzleId: string
  outcome: "clear" | "abandon" | "unfinished"
  elapsedSec: number
  moveCount: number
  undoCount: number
  restartCount: number
  avgThinkSec: number
  wasAlreadyCleared: boolean
  isShortNoise: boolean
  firstInputThinkSec: number | null
  toolMisops: number
  inputs: readonly LogRecord[]
}

export const SHORT_NOISE_MAX_SEC = 5
export const SHORT_NOISE_MAX_MOVES = 1

export const PUZZLE_CATALOG_ORDER: readonly { id: string; roomId: string }[] = [
  { id: "vs_100", roomId: "DiningRoom" },
  { id: "vs_101", roomId: "DiningRoom" },
  { id: "vs_103", roomId: "DiningRoom" },
  { id: "vs_110", roomId: "Salon" },
  { id: "vs_106", roomId: "Salon" },
  { id: "vs_109", roomId: "Salon" },
  { id: "vs_113", roomId: "Salon" },
  { id: "vs_116", roomId: "Salon" },
  { id: "vs_104", roomId: "Gallery" },
  { id: "vs_108", roomId: "Gallery" },
  { id: "vs_111", roomId: "Gallery" },
  { id: "vs_114", roomId: "Gallery" },
  { id: "vs_112", roomId: "Gallery" },
]

const PUZZLE_ORDER_INDEX = new Map<string, number>(
  PUZZLE_CATALOG_ORDER.map((entry, idx) => [entry.id, idx]),
)
const PUZZLE_ROOM_MAP = new Map<string, string>(
  PUZZLE_CATALOG_ORDER.map((entry) => [entry.id, entry.roomId]),
)

export function getPuzzleRoomId(puzzleId: string): string {
  return PUZZLE_ROOM_MAP.get(puzzleId) ?? "Unknown"
}

export function comparePuzzleOrder(a: string, b: string): number {
  const ia = PUZZLE_ORDER_INDEX.get(a)
  const ib = PUZZLE_ORDER_INDEX.get(b)
  if (ia !== undefined && ib !== undefined) return ia - ib
  if (ia !== undefined) return -1
  if (ib !== undefined) return 1
  return a.localeCompare(b)
}

export const ROOM_ORDER: readonly { id: string; label: string }[] = [
  { id: "Map", label: "Map" },
  { id: "Salon", label: "Salon" },
  { id: "DiningRoom", label: "Dining Room" },
  { id: "Gallery", label: "Gallery" },
]

function normalizeRoomId(raw: string): string {
  if (raw === "ReceptionRoom") return "Salon"
  return raw
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  if (typeof value === "string" && value.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(value)
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      return null
    }
  }
  return null
}

function getString(obj: Record<string, unknown>, key: string, fallback = ""): string {
  const val = obj[key]
  return typeof val === "string" ? val : fallback
}

function getNumber(obj: Record<string, unknown>, key: string, fallback = 0): number {
  const val = obj[key]
  return typeof val === "number" && Number.isFinite(val) ? val : fallback
}

function getBool(obj: Record<string, unknown>, key: string, fallback = false): boolean {
  const val = obj[key]
  return typeof val === "boolean" ? val : fallback
}

function computeMeanAndSd(values: readonly number[]): { mean: number; sd: number } | null {
  if (values.length === 0) return null
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length
  return { mean: Math.round(mean), sd: Math.round(Math.sqrt(variance)) }
}

function computePercentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0
  if (sorted.length === 1) return sorted[0] ?? 0
  const idx = (sorted.length - 1) * p
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  const weight = idx - lo
  const loVal = sorted[lo] ?? 0
  const hiVal = sorted[hi] ?? loVal
  return Math.round(loVal * (1 - weight) + hiVal * weight)
}

function isToolMisopAction(actionType: string): boolean {
  return (
    actionType.endsWith("_invalid") ||
    actionType.endsWith("_depleted") ||
    actionType.endsWith("_cancel")
  )
}

function parseTimestampMs(iso: string): number {
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? ms : 0
}

export function groupSortedLogsBySession(logs: readonly LogRecord[]): Map<string, LogRecord[]> {
  const bySession = new Map<string, LogRecord[]>()
  for (const log of logs) {
    let list = bySession.get(log.session_id)
    if (!list) {
      list = []
      bySession.set(log.session_id, list)
    }
    list.push(log)
  }
  for (const list of bySession.values()) {
    list.sort((a, b) => a.seq - b.seq || a.timestamp_utc.localeCompare(b.timestamp_utc))
  }
  return bySession
}

export function extractPuzzleAttempts(logs: readonly LogRecord[]): readonly PuzzleAttemptRecord[] {
  const bySession = groupSortedLogsBySession(logs)
  const attempts: PuzzleAttemptRecord[] = []

  for (const [sessionId, recs] of bySession.entries()) {
    const clearedSet = new Set<string>()
    let active: {
      puzzleId: string
      startMs: number
      wasAlreadyCleared: boolean
      inputs: LogRecord[]
      firstInputThinkSec: number | null
      toolMisops: number
    } | null = null

    const finalizeUnfinished = (endMs: number) => {
      if (!active) return
      const elapsedSec = Math.max(0, (endMs - active.startMs) / 1000)
      let moveCount = 0
      let undoCount = 0
      let restartCount = 0
      let thinkSum = 0
      let thinkN = 0
      for (const inp of active.inputs) {
        const d = asRecord(inp.data_json)
        if (!d) continue
        const act = getString(d, "action_type")
        if (act === "undo") undoCount++
        else if (act === "restart") restartCount++
        else if (act === "piece_place" || act === "mirror_place" || act.endsWith("_2nd_piece_click")) {
          moveCount++
        }
        const t = getNumber(d, "think_time_sec", -1)
        if (t >= 0) {
          thinkSum += t
          thinkN++
        }
      }
      const isShortNoise = elapsedSec <= SHORT_NOISE_MAX_SEC && moveCount <= SHORT_NOISE_MAX_MOVES
      attempts.push({
        sessionId,
        puzzleId: active.puzzleId,
        outcome: "unfinished",
        elapsedSec,
        moveCount,
        undoCount,
        restartCount,
        avgThinkSec: thinkN > 0 ? thinkSum / thinkN : 0,
        wasAlreadyCleared: active.wasAlreadyCleared,
        isShortNoise,
        firstInputThinkSec: active.firstInputThinkSec,
        toolMisops: active.toolMisops,
        inputs: active.inputs,
      })
      active = null
    }

    for (const log of recs) {
      const data = asRecord(log.data_json)
      if (!data) continue
      const tsMs = parseTimestampMs(log.timestamp_utc)

      if (log.event_name === "puzzle_start") {
        if (active) finalizeUnfinished(tsMs)
        const puzzleId = getString(data, "puzzle_id")
        if (!puzzleId) continue
        active = {
          puzzleId,
          startMs: tsMs,
          wasAlreadyCleared: clearedSet.has(puzzleId),
          inputs: [],
          firstInputThinkSec: null,
          toolMisops: 0,
        }
      } else if (log.event_name === "puzzle_input") {
        const puzzleId = getString(data, "puzzle_id")
        if (active && active.puzzleId === puzzleId) {
          active.inputs.push(log)
          const act = getString(data, "action_type")
          if (isToolMisopAction(act)) active.toolMisops++
          if (active.firstInputThinkSec === null) {
            const t = getNumber(data, "think_time_sec", -1)
            if (t >= 0) active.firstInputThinkSec = t
          }
        }
      } else if (log.event_name === "puzzle_clear" || log.event_name === "puzzle_abandon") {
        const puzzleId = getString(data, "puzzle_id")
        if (!puzzleId) continue
        const elapsedSec = getNumber(data, "elapsed_sec")
        const moveCount = getNumber(data, "move_count")
        const undoCount = getNumber(data, "undo_count")
        const restartCount = getNumber(data, "restart_count")
        const avgThinkSec = getNumber(data, "avg_think_sec")
        const matched = active && active.puzzleId === puzzleId ? active : null
        const wasAlreadyCleared = matched ? matched.wasAlreadyCleared : clearedSet.has(puzzleId)
        const isShortNoise =
          log.event_name === "puzzle_abandon" &&
          elapsedSec <= SHORT_NOISE_MAX_SEC &&
          moveCount <= SHORT_NOISE_MAX_MOVES

        attempts.push({
          sessionId,
          puzzleId,
          outcome: log.event_name === "puzzle_clear" ? "clear" : "abandon",
          elapsedSec,
          moveCount,
          undoCount,
          restartCount,
          avgThinkSec,
          wasAlreadyCleared,
          isShortNoise,
          firstInputThinkSec: matched?.firstInputThinkSec ?? null,
          toolMisops: matched?.toolMisops ?? 0,
          inputs: matched?.inputs ?? [],
        })
        if (log.event_name === "puzzle_clear") {
          clearedSet.add(puzzleId)
        }
        if (matched) active = null
      }
    }

    if (active && recs.length > 0) {
      const lastRec = recs[recs.length - 1]
      finalizeUnfinished(lastRec ? parseTimestampMs(lastRec.timestamp_utc) : active.startMs)
    }
  }

  return attempts
}

const FUNNEL_STEP_DEFS = [
  { id: "title_start", label: "Title Start" },
  { id: "intro_complete", label: "Intro Letter" },
  { id: "first_room_enter", label: "First Room" },
  { id: "first_puzzle_enter", label: "First Puzzle" },
  { id: "first_puzzle_clear", label: "1st Pzl Clear" },
  { id: "floor2_unlock_ready", label: "Floor2 Ready" },
  { id: "floor2_unlocked", label: "Floor2 Unlock" },
  { id: "demo_end", label: "Demo End" },
] as const

function computeBoxPlotStats(values: readonly number[]): BoxPlotStats | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const sum = sorted.reduce((acc, v) => acc + v, 0)
  return {
    count: sorted.length,
    min: Number((sorted[0] ?? 0).toFixed(1)),
    q1: Number(computePercentile(sorted, 0.25).toFixed(1)),
    median: Number(computePercentile(sorted, 0.5).toFixed(1)),
    q3: Number(computePercentile(sorted, 0.75).toFixed(1)),
    max: Number((sorted[sorted.length - 1] ?? 0).toFixed(1)),
    mean: Number((sum / sorted.length).toFixed(1)),
  }
}

export function computeFunnelBoxPlots(logs: readonly LogRecord[]): readonly FunnelBoxPlotItem[] {
  const seen = new Map<string, Set<string>>()
  const elapsedByStep = new Map<string, number[]>()
  for (const def of FUNNEL_STEP_DEFS) {
    seen.set(def.id, new Set<string>())
    elapsedByStep.set(def.id, [])
  }

  for (const log of logs) {
    if (log.event_name !== "funnel_checkpoint") continue
    const data = asRecord(log.data_json)
    if (!data) continue
    const cp = getString(data, "checkpoint")
    const set = seen.get(cp)
    if (!set || set.has(log.session_id)) continue
    set.add(log.session_id)
    const elapsed = getNumber(data, "session_elapsed_sec", -1)
    if (elapsed >= 0) {
      elapsedByStep.get(cp)?.push(elapsed)
    }
  }

  const result: FunnelBoxPlotItem[] = []
  for (const def of FUNNEL_STEP_DEFS) {
    const stats = computeBoxPlotStats(elapsedByStep.get(def.id) ?? [])
    if (stats) {
      result.push({ id: def.id, label: def.label, stats })
    }
  }
  return result
}

export function computePuzzleBoxPlots(logs: readonly LogRecord[]): readonly PuzzleBoxPlotItem[] {
  interface Acc {
    clearSecs: number[]
    moves: number[]
    undos: number[]
    restarts: number[]
  }
  const map = new Map<string, Acc>()
  const getAcc = (id: string): Acc => {
    let acc = map.get(id)
    if (!acc) {
      acc = { clearSecs: [], moves: [], undos: [], restarts: [] }
      map.set(id, acc)
    }
    return acc
  }

  for (const attempt of extractPuzzleAttempts(logs)) {
    // Exclude short accidental re-entry / peek noise (<=5s & <=1 move) from puzzle population
    if (attempt.isShortNoise || attempt.outcome === "unfinished") continue
    const acc = getAcc(attempt.puzzleId)
    if (attempt.outcome === "clear") {
      acc.clearSecs.push(attempt.elapsedSec)
    }
    acc.moves.push(attempt.moveCount)
    acc.undos.push(attempt.undoCount)
    acc.restarts.push(attempt.restartCount)
  }

  return Array.from(map.entries())
    .map(([puzzleId, acc]) => ({
      puzzleId,
      clearSec: computeBoxPlotStats(acc.clearSecs),
      moves: computeBoxPlotStats(acc.moves),
      undos: computeBoxPlotStats(acc.undos),
      restarts: computeBoxPlotStats(acc.restarts),
    }))
    .sort((a, b) => comparePuzzleOrder(a.puzzleId, b.puzzleId))
}

export function computeReentryNoise(logs: readonly LogRecord[]): ReentryNoiseMetrics {
  const attempts = extractPuzzleAttempts(logs)
  const sessionsSeen = new Set<string>(logs.map((l) => l.session_id))
  interface Acc {
    totalStarts: number
    validAttempts: number
    shortClearedNoise: number
    shortNewNoise: number
    clearedReentries: number
    trueAbandons: number
    unfinishedDropouts: number
  }
  const map = new Map<string, Acc>()
  const getAcc = (id: string): Acc => {
    let acc = map.get(id)
    if (!acc) {
      acc = {
        totalStarts: 0,
        validAttempts: 0,
        shortClearedNoise: 0,
        shortNewNoise: 0,
        clearedReentries: 0,
        trueAbandons: 0,
        unfinishedDropouts: 0,
      }
      map.set(id, acc)
    }
    return acc
  }

  let totalStarts = 0
  let totalValidAttempts = 0
  let shortClearedNoise = 0
  let shortNewNoise = 0
  let clearedReentries = 0
  let trueAbandons = 0
  let unfinishedDropouts = 0

  for (const attempt of attempts) {
    const acc = getAcc(attempt.puzzleId)
    acc.totalStarts++
    totalStarts++

    if (attempt.wasAlreadyCleared) {
      acc.clearedReentries++
      clearedReentries++
    }

    if (attempt.isShortNoise) {
      if (attempt.wasAlreadyCleared) {
        acc.shortClearedNoise++
        shortClearedNoise++
      } else {
        acc.shortNewNoise++
        shortNewNoise++
      }
    } else {
      acc.validAttempts++
      totalValidAttempts++
      if (attempt.outcome === "abandon" && !attempt.wasAlreadyCleared) {
        acc.trueAbandons++
        trueAbandons++
      } else if (attempt.outcome === "unfinished") {
        acc.unfinishedDropouts++
        unfinishedDropouts++
      }
    }
  }

  const totalNoiseAbandons = shortClearedNoise + shortNewNoise
  const rows: ReentryNoiseRow[] = Array.from(map.entries())
    .map(([puzzleId, acc]) => {
      const noiseCount = acc.shortClearedNoise + acc.shortNewNoise
      return {
        puzzleId,
        roomId: getPuzzleRoomId(puzzleId),
        totalStarts: acc.totalStarts,
        validAttempts: acc.validAttempts,
        shortClearedNoise: acc.shortClearedNoise,
        shortNewNoise: acc.shortNewNoise,
        clearedReentries: acc.clearedReentries,
        noiseRate: acc.totalStarts > 0 ? Math.round((noiseCount / acc.totalStarts) * 100) : 0,
        trueAbandons: acc.trueAbandons,
        unfinishedDropouts: acc.unfinishedDropouts,
      }
    })
    .sort((a, b) => comparePuzzleOrder(a.puzzleId, b.puzzleId))

  const sessionCount = sessionsSeen.size
  return {
    totalSessions: sessionCount,
    totalStarts,
    totalValidAttempts,
    totalNoiseAbandons,
    noiseRate: totalStarts > 0 ? Math.round((totalNoiseAbandons / totalStarts) * 100) : 0,
    shortClearedNoise,
    shortNewNoise,
    clearedReentries,
    avgReentriesPerSession: sessionCount > 0 ? Number((clearedReentries / sessionCount).toFixed(2)) : 0,
    trueAbandons,
    unfinishedDropouts,
    rows,
  }
}

export function computeFunnelMetrics(
  logs: readonly LogRecord[],
  sessions: readonly Session[],
): FunnelMetrics {
  const stepDefs = FUNNEL_STEP_DEFS

  const sets = new Map<string, Set<string>>()
  const elapsedByStep = new Map<string, number[]>()
  for (const def of stepDefs) {
    sets.set(def.id, new Set<string>())
    elapsedByStep.set(def.id, [])
  }

  for (const log of logs) {
    if (log.event_name !== "funnel_checkpoint") continue
    const data = asRecord(log.data_json)
    if (!data) continue
    const cp = getString(data, "checkpoint")
    const set = sets.get(cp)
    if (!set) continue
    if (!set.has(log.session_id)) {
      set.add(log.session_id)
      const elapsed = getNumber(data, "session_elapsed_sec", -1)
      if (elapsed >= 0) {
        elapsedByStep.get(cp)?.push(elapsed)
      }
    }
  }

  const baseCount = Math.max(sessions.length, sets.get("title_start")?.size ?? 0)
  let prevCount = baseCount
  const steps: FunnelStepMetric[] = stepDefs.map((def) => {
    const count = sets.get(def.id)?.size ?? 0
    const rate = baseCount > 0 ? Math.round((count / baseCount) * 100) : 0
    const dropOff = prevCount > 0 ? Math.max(0, Math.round(((prevCount - count) / prevCount) * 100)) : 0
    prevCount = count
    const stats = computeMeanAndSd(elapsedByStep.get(def.id) ?? [])
    return {
      id: def.id,
      label: def.label,
      sessions: count,
      rate,
      dropOff,
      avgElapsedSec: stats ? stats.mean : null,
      sdElapsedSec: stats ? stats.sd : null,
    }
  })

  const demoEndTimes = elapsedByStep.get("demo_end") ?? []
  const avgSessionClearSec =
    demoEndTimes.length > 0
      ? Math.round(demoEndTimes.reduce((sum, v) => sum + v, 0) / demoEndTimes.length)
      : null

  return { totalSessions: baseCount, steps, avgSessionClearSec }
}

export function computePuzzleMatrix(logs: readonly LogRecord[]): readonly PuzzleMatrixPoint[] {
  interface Acc {
    attempts: number
    clears: number
    abandons: number
    clearSecs: number[]
    moveSum: number
    undoSum: number
    restartSum: number
    thinkSum: number
    toolMisopsTotal: number
    metricCount: number
  }

  const map = new Map<string, Acc>()
  const getAcc = (id: string): Acc => {
    let acc = map.get(id)
    if (!acc) {
      acc = {
        attempts: 0,
        clears: 0,
        abandons: 0,
        clearSecs: [],
        moveSum: 0,
        undoSum: 0,
        restartSum: 0,
        thinkSum: 0,
        toolMisopsTotal: 0,
        metricCount: 0,
      }
      map.set(id, acc)
    }
    return acc
  }

  // Filter out short noise attempts (<=5s & <=1 move) from the population completely
  for (const attempt of extractPuzzleAttempts(logs)) {
    if (attempt.isShortNoise) continue
    const acc = getAcc(attempt.puzzleId)
    acc.attempts++
    acc.toolMisopsTotal += attempt.toolMisops

    if (attempt.outcome === "clear") {
      acc.clears++
      acc.clearSecs.push(attempt.elapsedSec)
      acc.moveSum += attempt.moveCount
      acc.undoSum += attempt.undoCount
      acc.restartSum += attempt.restartCount
      acc.thinkSum += attempt.avgThinkSec
      acc.metricCount++
    } else if (attempt.outcome === "abandon") {
      acc.abandons++
      acc.moveSum += attempt.moveCount
      acc.undoSum += attempt.undoCount
      acc.restartSum += attempt.restartCount
      acc.thinkSum += attempt.avgThinkSec
      acc.metricCount++
    }
  }

  return Array.from(map.entries())
    .map(([puzzleId, acc]) => {
      const denom = Math.max(1, acc.metricCount)
      const outcomeTotal = Math.max(1, acc.clears + acc.abandons)
      const attempts = Math.max(acc.attempts, acc.clears + acc.abandons)
      const sortedClears = [...acc.clearSecs].sort((a, b) => a - b)
      const avgClearSec =
        sortedClears.length > 0
          ? Math.round(sortedClears.reduce((sum, v) => sum + v, 0) / sortedClears.length)
          : 0
      return {
        puzzleId,
        attempts,
        clears: acc.clears,
        abandons: acc.abandons,
        avgClearSec,
        clearSecQ1: computePercentile(sortedClears, 0.25),
        clearSecQ3: computePercentile(sortedClears, 0.75),
        avgMoves: Number((acc.moveSum / denom).toFixed(1)),
        avgUndos: Number((acc.undoSum / denom).toFixed(1)),
        avgRestarts: Number((acc.restartSum / denom).toFixed(1)),
        avgThinkSec: Number((acc.thinkSum / denom).toFixed(1)),
        avgToolMisops: Number((acc.toolMisopsTotal / Math.max(1, attempts)).toFixed(1)),
        abandonRate: Math.round((acc.abandons / outcomeTotal) * 100),
      }
    })
    .sort((a, b) => comparePuzzleOrder(a.puzzleId, b.puzzleId))
}

const ROOM_SCENE_NAMES = new Set(["DiningRoom", "Salon", "ReceptionRoom", "Gallery"])

function classifyImplicitRoomHit(
  roomId: string,
  x: number,
  y: number,
  sessionLogs: readonly LogRecord[],
  index: number,
): string | null {
  const current = sessionLogs[index]
  const t0 = current ? parseTimestampMs(current.timestamp_utc) : 0

  // Look ahead within 1.2s for room-to-room navigation or 2nd-floor door activation
  for (let j = index + 1; j < Math.min(index + 6, sessionLogs.length); j++) {
    const next = sessionLogs[j]
    if (!next) break
    const dt = parseTimestampMs(next.timestamp_utc) - t0
    if (dt > 1200) break
    const nd = asRecord(next.data_json)
    if (!nd) continue

    if (next.event_name === "scene_transition") {
      const fromScene = normalizeRoomId(getString(nd, "from_scene"))
      const toScene = normalizeRoomId(getString(nd, "to_scene"))
      if (fromScene === roomId && ROOM_SCENE_NAMES.has(toScene) && toScene !== roomId) {
        return x < 0.5 ? "arrow_left" : "arrow_right"
      }
    } else if (next.event_name === "locked_door_click") {
      if (getString(nd, "door_id") === "gallery_second_floor_door") {
        return "door_2f"
      }
    } else if (next.event_name === "funnel_checkpoint") {
      if (getString(nd, "checkpoint") === "floor2_unlocked" && roomId === "Gallery") {
        return "door_2f"
      }
    }
  }

  // Fallback region detection for room movement arrows & Gallery 2nd-floor entry button
  if ((roomId === "Salon" || roomId === "Gallery") && x <= 0.08 && y >= 0.35 && y <= 0.65) {
    return "arrow_left"
  }
  if ((roomId === "DiningRoom" || roomId === "Salon") && x >= 0.92 && y >= 0.35 && y <= 0.65) {
    return "arrow_right"
  }
  if (roomId === "Gallery" && x >= 0.38 && x <= 0.62 && y >= 0.52 && y <= 0.78) {
    return "door_2f"
  }
  return null
}

export function computeRoomHeatmaps(logs: readonly LogRecord[]): readonly RoomHeatmapData[] {
  const clicksByRoom = new Map<string, RoomClickPoint[]>()
  const pathsByRoom = new Map<string, { x: number; y: number }[][]>()
  const hoversByRoom = new Map<string, Map<string, number>>()
  const targetClicksByRoom = new Map<string, Map<string, number>>()

  for (const room of ROOM_ORDER) {
    clicksByRoom.set(room.id, [])
    pathsByRoom.set(room.id, [])
    hoversByRoom.set(room.id, new Map())
    targetClicksByRoom.set(room.id, new Map())
  }

  const bySession = groupSortedLogsBySession(logs)

  for (const sessionLogs of bySession.values()) {
    for (let i = 0; i < sessionLogs.length; i++) {
      const log = sessionLogs[i]
      if (!log) continue
      const data = asRecord(log.data_json)
      if (!data) continue

      if (log.event_name === "room_click") {
        const roomId = normalizeRoomId(getString(data, "room_id", log.scene ?? ""))
        const list = clicksByRoom.get(roomId)
        if (!list) continue
        const x = getNumber(data, "norm_x")
        const y = getNumber(data, "norm_y")
        let targetId = getString(data, "target_id", "none")
        let isHit = getBool(data, "is_hit", targetId !== "none")

        if (!isHit) {
          const implicitHit = classifyImplicitRoomHit(roomId, x, y, sessionLogs, i)
          if (implicitHit) {
            isHit = true
            targetId = implicitHit
          }
        }

        list.push({ x, y, targetId, isHit })
        if (isHit) {
          const tc = targetClicksByRoom.get(roomId)
          if (tc) tc.set(targetId, (tc.get(targetId) ?? 0) + 1)
        }
      } else if (log.event_name === "map_click") {
        const list = clicksByRoom.get("Map")
        if (!list) continue
        const x = getNumber(data, "norm_x", -1)
        const y = getNumber(data, "norm_y", -1)
        const targetType = getString(data, "target_type", "empty")
        const targetId = getString(data, "target_id", "none")
        const isHit = targetType === "floor" || targetType === "guide"
        const displayTarget = targetType === "guide" ? "guide" : targetId
        if (x >= 0 && y >= 0) {
          list.push({ x, y, targetId: displayTarget, isHit })
        }
        if (isHit) {
          const tc = targetClicksByRoom.get("Map")
          if (tc) tc.set(displayTarget, (tc.get(displayTarget) ?? 0) + 1)
        }
      } else if (log.event_name === "room_hover") {
        const roomId = normalizeRoomId(getString(data, "room_id", log.scene ?? ""))
        const targetId = getString(data, "target_id")
        const hMap = hoversByRoom.get(roomId)
        if (hMap && targetId) hMap.set(targetId, (hMap.get(targetId) ?? 0) + 1)
      } else if (log.event_name === "room_mouse_path") {
        const roomId = normalizeRoomId(getString(data, "room_id", log.scene ?? ""))
        const pList = pathsByRoom.get(roomId)
        const csv = getString(data, "points_csv")
        if (!pList || !csv) continue
        const pts: { x: number; y: number }[] = []
        for (const pair of csv.split(";")) {
          const [xs, ys] = pair.split(",")
          const x = Number(xs)
          const y = Number(ys)
          if (Number.isFinite(x) && Number.isFinite(y)) pts.push({ x, y })
        }
        if (pts.length >= 2) pList.push(pts)
      }
    }
  }

  return ROOM_ORDER.map((room) => {
    const clicks = clicksByRoom.get(room.id) ?? []
    const paths = pathsByRoom.get(room.id) ?? []
    const hMap = hoversByRoom.get(room.id) ?? new Map<string, number>()
    const cMap = targetClicksByRoom.get(room.id) ?? new Map<string, number>()

    const targetIds = new Set<string>([...hMap.keys(), ...cMap.keys()])
    const targets: RoomTargetStat[] = Array.from(targetIds)
      .map((targetId) => {
        const hovers = hMap.get(targetId) ?? 0
        const clickCount = cMap.get(targetId) ?? 0
        const conversionRate = hovers > 0 ? Math.min(100, Math.round((clickCount / hovers) * 100)) : null
        return { targetId, hovers, clicks: clickCount, conversionRate }
      })
      .sort((a, b) => b.clicks - a.clicks)

    const emptyClickCount = clicks.filter((c) => !c.isHit).length
    return {
      roomId: room.id,
      label: room.label,
      clicks,
      paths,
      targets,
      emptyClickCount,
      hitClickCount: clicks.length - emptyClickCount,
    }
  })
}

export function computeNavigationFlow(logs: readonly LogRecord[]): NavigationFlowMetrics {
  const edgeMap = new Map<string, { from: string; to: string; count: number; dwellSum: number }>()
  const dwellsByScene = new Map<string, number[]>()
  const floorMap = new Map<string, { total: number; locked: number }>()
  let mapGuideClicks = 0
  let lockedDoorClicks = 0

  for (const log of logs) {
    const data = asRecord(log.data_json)
    if (!data) continue

    if (log.event_name === "scene_transition") {
      const from = getString(data, "from_scene")
      const to = getString(data, "to_scene")
      if (!from || !to) continue
      const key = `${from}->${to}`
      const existing = edgeMap.get(key)
      const dwell = getNumber(data, "dwell_sec")
      if (existing) {
        existing.count++
        existing.dwellSum += dwell
      } else {
        edgeMap.set(key, { from, to, count: 1, dwellSum: dwell })
      }
      const list = dwellsByScene.get(from) ?? []
      list.push(dwell)
      dwellsByScene.set(from, list)
    } else if (log.event_name === "map_click") {
      const targetType = getString(data, "target_type")
      if (targetType === "guide") {
        mapGuideClicks++
      } else if (targetType === "floor") {
        const floorId = getString(data, "target_id", "unknown")
        const unlocked = getBool(data, "unlocked", true)
        const prev = floorMap.get(floorId) ?? { total: 0, locked: 0 }
        prev.total++
        if (!unlocked) prev.locked++
        floorMap.set(floorId, prev)
      }
    } else if (log.event_name === "locked_door_click") {
      lockedDoorClicks++
    }
  }

  const transitions: SceneTransitionEdge[] = Array.from(edgeMap.values())
    .map((e) => ({
      from: e.from,
      to: e.to,
      count: e.count,
      avgDwellSec: Math.round(e.dwellSum / Math.max(1, e.count)),
    }))
    .sort((a, b) => b.count - a.count)

  const mapFloorClicks = Array.from(floorMap.entries())
    .map(([floorId, stats]) => ({ floorId, ...stats }))
    .sort((a, b) => b.total - a.total)

  const sceneDwells: SceneDwellStat[] = Array.from(dwellsByScene.entries())
    .map(([scene, values]) => {
      const stats = computeMeanAndSd(values)
      return {
        scene,
        avgDwellSec: stats?.mean ?? 0,
        sdDwellSec: stats?.sd ?? 0,
        count: values.length,
      }
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 4)

  return { transitions, mapFloorClicks, mapGuideClicks, lockedDoorClicks, sceneDwells }
}

export interface PieceFrictionStat {
  pieceId: string
  placements: number
  avgThinkSec: number
  tool1stPicks: number
  tool1stInvalids: number
  tool2ndValid: number
  tool2ndInvalids: number
  invalidRate: number
}

export type CognitivePatternKind =
  | "learning_barrier"
  | "brute_force"
  | "high_friction"
  | "balanced"

export interface PuzzleDetailItem {
  puzzleId: string
  roomId: string
  enteredSessions: number
  clearedSessions: number
  firstTryClearRate: number
  validAttempts: number
  clears: number
  trueAbandons: number
  unfinishedDropouts: number
  totalPlaytimeSec: number
  playtimeSharePct: number
  cliffMultiplier: number | null
  clearSec: BoxPlotStats | null
  moves: BoxPlotStats | null
  undos: BoxPlotStats | null
  restarts: BoxPlotStats | null
  firstThinkMed: number | null
  firstThinkMean: number | null
  avgThinkMed: number | null
  avgThinkMean: number | null
  avgMoves: number
  undoZeroRate: number
  toolMisopsTotal: number
  cognitivePattern: CognitivePatternKind
  cognitiveLabel: string
  cognitiveNote: string
  pieces: readonly PieceFrictionStat[]
}

export interface PuzzleDetailSummary {
  totalPuzzlePlaytimeSec: number
  baselineFirstThinkMed: number
  baselineAvgThinkMed: number
  baselineMovesMed: number
  puzzles: readonly PuzzleDetailItem[]
}

function medianOf(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  const val = s.length % 2 === 1 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2
  return Number(val.toFixed(1))
}

function meanOf(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sum = values.reduce((a, b) => a + b, 0)
  return Number((sum / values.length).toFixed(1))
}

export function computePuzzleDetails(logs: readonly LogRecord[]): PuzzleDetailSummary {
  const attempts = extractPuzzleAttempts(logs)

  interface PieceAcc {
    placements: number
    thinkSum: number
    thinkCount: number
    tool1stPicks: number
    tool1stInvalids: number
    tool2ndValid: number
    tool2ndInvalids: number
  }

  interface PuzzleAcc {
    enteredSessions: Set<string>
    clearedSessions: Set<string>
    attemptsBySessionBeforeClear: Map<string, number>
    validAttempts: number
    clears: number
    trueAbandons: number
    unfinishedDropouts: number
    totalPlaytimeSec: number
    clearSecs: number[]
    moves: number[]
    undos: number[]
    restarts: number[]
    firstThinks: number[]
    avgThinks: number[]
    clearZeroUndos: number
    toolMisopsTotal: number
    pieces: Map<string, PieceAcc>
  }

  const map = new Map<string, PuzzleAcc>()
  const getAcc = (id: string): PuzzleAcc => {
    let acc = map.get(id)
    if (!acc) {
      acc = {
        enteredSessions: new Set(),
        clearedSessions: new Set(),
        attemptsBySessionBeforeClear: new Map(),
        validAttempts: 0,
        clears: 0,
        trueAbandons: 0,
        unfinishedDropouts: 0,
        totalPlaytimeSec: 0,
        clearSecs: [],
        moves: [],
        undos: [],
        restarts: [],
        firstThinks: [],
        avgThinks: [],
        clearZeroUndos: 0,
        toolMisopsTotal: 0,
        pieces: new Map(),
      }
      map.set(id, acc)
    }
    return acc
  }

  const getPieceAcc = (acc: PuzzleAcc, pieceId: string): PieceAcc => {
    let p = acc.pieces.get(pieceId)
    if (!p) {
      p = {
        placements: 0,
        thinkSum: 0,
        thinkCount: 0,
        tool1stPicks: 0,
        tool1stInvalids: 0,
        tool2ndValid: 0,
        tool2ndInvalids: 0,
      }
      acc.pieces.set(pieceId, p)
    }
    return p
  }

  let totalPuzzlePlaytimeSec = 0

  for (const attempt of attempts) {
    // Exclude short noise attempts (<=5s & <=1 move) from population
    if (attempt.isShortNoise) continue
    const acc = getAcc(attempt.puzzleId)
    acc.enteredSessions.add(attempt.sessionId)
    acc.validAttempts++
    acc.totalPlaytimeSec += attempt.elapsedSec
    totalPuzzlePlaytimeSec += attempt.elapsedSec
    acc.toolMisopsTotal += attempt.toolMisops

    if (!acc.clearedSessions.has(attempt.sessionId)) {
      acc.attemptsBySessionBeforeClear.set(
        attempt.sessionId,
        (acc.attemptsBySessionBeforeClear.get(attempt.sessionId) ?? 0) + 1,
      )
    }

    if (attempt.firstInputThinkSec !== null) {
      acc.firstThinks.push(attempt.firstInputThinkSec)
    }

    if (attempt.outcome === "clear") {
      acc.clearedSessions.add(attempt.sessionId)
      acc.clears++
      acc.clearSecs.push(attempt.elapsedSec)
      acc.moves.push(attempt.moveCount)
      acc.undos.push(attempt.undoCount)
      acc.restarts.push(attempt.restartCount)
      if (attempt.avgThinkSec > 0) acc.avgThinks.push(attempt.avgThinkSec)
      if (attempt.undoCount === 0) acc.clearZeroUndos++
    } else if (attempt.outcome === "abandon") {
      if (!attempt.wasAlreadyCleared) acc.trueAbandons++
      acc.moves.push(attempt.moveCount)
      acc.undos.push(attempt.undoCount)
      acc.restarts.push(attempt.restartCount)
      if (attempt.avgThinkSec > 0) acc.avgThinks.push(attempt.avgThinkSec)
    } else if (attempt.outcome === "unfinished") {
      acc.unfinishedDropouts++
    }

    // Per-piece friction tracking from attempt's inputs
    let lastSilexSource: string | null = null
    for (const inp of attempt.inputs) {
      const d = asRecord(inp.data_json)
      if (!d) continue
      const act = getString(d, "action_type")
      const target = getString(d, "target_id")
      const think = getNumber(d, "think_time_sec", -1)

      if (act === "piece_place" || act === "mirror_place") {
        const pieceKey = target || act
        const p = getPieceAcc(acc, pieceKey)
        p.placements++
        if (think >= 0) {
          p.thinkSum += think
          p.thinkCount++
        }
      } else if (act === "silex_1st_piece_click") {
        lastSilexSource = target || "piece"
        getPieceAcc(acc, lastSilexSource).tool1stPicks++
      } else if (act === "silex_2nd_piece_click") {
        if (lastSilexSource) getPieceAcc(acc, lastSilexSource).tool2ndValid++
        lastSilexSource = null
      } else if (act === "silex_2nd_piece_invalid") {
        const key = target && target !== "none" ? target : (lastSilexSource ?? "silex")
        getPieceAcc(acc, key).tool2ndInvalids++
      } else if (act === "silex_cancel") {
        lastSilexSource = null
      } else if (act === "talio_1st_piece_click") {
        if (target) getPieceAcc(acc, target).tool1stPicks++
      } else if (act === "talio_1st_piece_invalid") {
        if (target) getPieceAcc(acc, target).tool1stInvalids++
      } else if (act === "talio_2nd_piece_click") {
        if (target) getPieceAcc(acc, target).tool2ndValid++
      } else if (act === "talio_2nd_piece_invalid") {
        if (target) getPieceAcc(acc, target).tool2ndInvalids++
      }
    }
  }

  const orderedIds = Array.from(map.keys()).sort(comparePuzzleOrder)
  const allFirstThinks: number[] = []
  const allAvgThinks: number[] = []
  const allMoves: number[] = []

  const rawItems: PuzzleDetailItem[] = []
  let prevMedianClearSec: number | null = null

  for (const puzzleId of orderedIds) {
    const acc = map.get(puzzleId)
    if (!acc) continue
    const clearStats = computeBoxPlotStats(acc.clearSecs)
    const movesStats = computeBoxPlotStats(acc.moves)
    const undosStats = computeBoxPlotStats(acc.undos)
    const restartsStats = computeBoxPlotStats(acc.restarts)

    const firstThinkMed = medianOf(acc.firstThinks)
    const firstThinkMean = meanOf(acc.firstThinks)
    const avgThinkMed = medianOf(acc.avgThinks)
    const avgThinkMean = meanOf(acc.avgThinks)
    if (firstThinkMed !== null) allFirstThinks.push(firstThinkMed)
    if (avgThinkMed !== null) allAvgThinks.push(avgThinkMed)
    if (movesStats) allMoves.push(movesStats.median)

    let firstTryClears = 0
    for (const sid of acc.clearedSessions) {
      if ((acc.attemptsBySessionBeforeClear.get(sid) ?? 1) === 1) firstTryClears++
    }
    const firstTryClearRate =
      acc.enteredSessions.size > 0
        ? Math.round((firstTryClears / acc.enteredSessions.size) * 100)
        : 0

    const undoZeroRate = acc.clears > 0 ? Math.round((acc.clearZeroUndos / acc.clears) * 100) : 0
    const avgMoves = movesStats?.mean ?? 0

    const cliffMultiplier =
      clearStats && prevMedianClearSec !== null && prevMedianClearSec > 0
        ? Number((clearStats.median / prevMedianClearSec).toFixed(1))
        : null
    if (clearStats && clearStats.median > 0) {
      prevMedianClearSec = clearStats.median
    }

    // Diagnose cognitive load pattern
    let cognitivePattern: CognitivePatternKind = "balanced"
    let cognitiveLabel = "안정적 추론"
    let cognitiveNote = "첫 수 진입과 후속 조작의 리듬이 균형 잡혀 있습니다."

    const misopsPerAttempt = acc.validAttempts > 0 ? acc.toolMisopsTotal / acc.validAttempts : 0
    if (avgMoves >= 25 && (avgThinkMed ?? 99) <= 2.6 && undoZeroRate >= 80 && misopsPerAttempt < 1) {
      cognitivePattern = "brute_force"
      cognitiveLabel = "브루트포스(시행착오) 경향"
      cognitiveNote = `Undo 0회 비율 ${undoZeroRate}%·평균 ${avgMoves}수로, 논리 추론보다 빠른 반복 드래그로 풀리는 구간입니다.`
    } else if ((firstThinkMed ?? 0) >= 8.5 && misopsPerAttempt >= 2) {
      cognitivePattern = "learning_barrier"
      cognitiveLabel = "신규 규칙/도구 학습 장벽"
      cognitiveNote = `첫 입력 대기 중앙값 ${firstThinkMed}s + 시도당 도구 오조작 ${misopsPerAttempt.toFixed(1)}회로 초기 인지 부담이 큽니다.`
    } else if ((clearStats?.median ?? 0) >= 180 || acc.trueAbandons + acc.unfinishedDropouts >= 3) {
      cognitivePattern = "high_friction"
      cognitiveLabel = "복합 고난도 병목"
      cognitiveNote = `긴 풀이 시간과 높은 이탈/오조작이 동반되는 핵심 병목 구간입니다.`
    } else if ((firstThinkMed ?? 0) >= 8.5) {
      cognitivePattern = "learning_barrier"
      cognitiveLabel = "초기 탐색 대기 높음"
      cognitiveNote = `첫 입력까지 중앙값 ${firstThinkMed}s 소요되어 초반 규칙 파악 시간이 길게 나타납니다.`
    }

    const pieces: PieceFrictionStat[] = Array.from(acc.pieces.entries())
      .map(([pieceId, p]) => {
        const totalToolEvents = p.tool1stPicks + p.tool1stInvalids + p.tool2ndValid + p.tool2ndInvalids
        const totalInvalids = p.tool1stInvalids + p.tool2ndInvalids
        return {
          pieceId,
          placements: p.placements,
          avgThinkSec: p.thinkCount > 0 ? Number((p.thinkSum / p.thinkCount).toFixed(2)) : 0,
          tool1stPicks: p.tool1stPicks,
          tool1stInvalids: p.tool1stInvalids,
          tool2ndValid: p.tool2ndValid,
          tool2ndInvalids: p.tool2ndInvalids,
          invalidRate: totalToolEvents > 0 ? Math.round((totalInvalids / totalToolEvents) * 100) : 0,
        }
      })
      .sort((a, b) => b.placements + b.tool1stInvalids + b.tool2ndInvalids - (a.placements + a.tool1stInvalids + a.tool2ndInvalids))

    rawItems.push({
      puzzleId,
      roomId: getPuzzleRoomId(puzzleId),
      enteredSessions: acc.enteredSessions.size,
      clearedSessions: acc.clearedSessions.size,
      firstTryClearRate,
      validAttempts: acc.validAttempts,
      clears: acc.clears,
      trueAbandons: acc.trueAbandons,
      unfinishedDropouts: acc.unfinishedDropouts,
      totalPlaytimeSec: Number(acc.totalPlaytimeSec.toFixed(1)),
      playtimeSharePct:
        totalPuzzlePlaytimeSec > 0
          ? Number(((acc.totalPlaytimeSec / totalPuzzlePlaytimeSec) * 100).toFixed(1))
          : 0,
      cliffMultiplier,
      clearSec: clearStats,
      moves: movesStats,
      undos: undosStats,
      restarts: restartsStats,
      firstThinkMed,
      firstThinkMean,
      avgThinkMed,
      avgThinkMean,
      avgMoves,
      undoZeroRate,
      toolMisopsTotal: acc.toolMisopsTotal,
      cognitivePattern,
      cognitiveLabel,
      cognitiveNote,
      pieces,
    })
  }

  return {
    totalPuzzlePlaytimeSec: Number(totalPuzzlePlaytimeSec.toFixed(1)),
    baselineFirstThinkMed: medianOf(allFirstThinks) ?? 0,
    baselineAvgThinkMed: medianOf(allAvgThinks) ?? 0,
    baselineMovesMed: medianOf(allMoves) ?? 0,
    puzzles: rawItems,
  }
}

export type DropoffCauseKind =
  | "intro_early"
  | "mid_puzzle_stuck"
  | "post_clear_exhaustion"
  | "locked_door_or_map"
  | "room_idle"

export interface DropoffSessionCard {
  sessionId: string
  clientId: string
  durationSec: number
  clearedCount: number
  clearedPuzzles: readonly string[]
  lastScene: string
  lastPuzzleId: string | null
  lastCheckpoint: string
  cause: DropoffCauseKind
  causeLabel: string
  last10sSummary: string
  last10sEventCount: number
}

export interface DropoffAutopsyMetrics {
  totalSessions: number
  completerCount: number
  dropoutCount: number
  dropoutRate: number
  byCause: readonly { cause: DropoffCauseKind; label: string; count: number }[]
  dropouts: readonly DropoffSessionCard[]
}

export function computeDropoffAutopsy(
  logs: readonly LogRecord[],
  sessions: readonly Session[],
): DropoffAutopsyMetrics {
  const bySession = groupSortedLogsBySession(logs)
  const allSessionIds = new Set<string>([
    ...sessions.map((s) => s.session_id),
    ...bySession.keys(),
  ])

  const causeLabelMap: Record<DropoffCauseKind, string> = {
    intro_early: "초반/인트로 이탈",
    mid_puzzle_stuck: "퍼즐 도중 포기·좌절",
    post_clear_exhaustion: "고난도 클리어 직후 탈진",
    locked_door_or_map: "잠긴 문·맵 탐색 후 종료",
    room_idle: "방 탐색 중 종료",
  }

  const causeCounts = new Map<DropoffCauseKind, number>()
  const dropouts: DropoffSessionCard[] = []
  let completerCount = 0

  for (const sessionId of allSessionIds) {
    const recs = bySession.get(sessionId) ?? []
    let reachedDemoEnd = false
    let lastCheckpoint = "none"
    const clearedSet = new Set<string>()
    let activePuzzle: string | null = null
    let lastPuzzleId: string | null = null
    let lastClearMs = 0
    let lastClearPuzzleId: string | null = null
    let lastAbandonMs = 0
    let lastLockedOrMapMs = 0

    for (const log of recs) {
      const d = asRecord(log.data_json)
      const tsMs = parseTimestampMs(log.timestamp_utc)
      if (log.event_name === "funnel_checkpoint" && d) {
        const cp = getString(d, "checkpoint")
        if (cp) lastCheckpoint = cp
        if (cp === "demo_end") reachedDemoEnd = true
      } else if (log.event_name === "puzzle_start" && d) {
        const pid = getString(d, "puzzle_id")
        if (pid) {
          activePuzzle = pid
          lastPuzzleId = pid
        }
      } else if (log.event_name === "puzzle_clear" && d) {
        const pid = getString(d, "puzzle_id")
        if (pid) {
          clearedSet.add(pid)
          lastPuzzleId = pid
          lastClearMs = tsMs
          lastClearPuzzleId = pid
        }
        activePuzzle = null
      } else if (log.event_name === "puzzle_abandon" && d) {
        const pid = getString(d, "puzzle_id")
        if (pid) lastPuzzleId = pid
        lastAbandonMs = tsMs
        activePuzzle = null
      } else if (log.event_name === "locked_door_click") {
        lastLockedOrMapMs = tsMs
      } else if (log.event_name === "scene_transition" && d) {
        if (getString(d, "to_scene") === "Map") {
          lastLockedOrMapMs = tsMs
        }
      }
    }

    if (reachedDemoEnd) {
      completerCount++
      continue
    }

    const firstRec = recs[0]
    const lastRec = recs[recs.length - 1]
    const firstMs = firstRec ? parseTimestampMs(firstRec.timestamp_utc) : 0
    const lastMs = lastRec ? parseTimestampMs(lastRec.timestamp_utc) : 0
    const durationSec = Math.max(0, Math.round((lastMs - firstMs) / 1000))
    const lastScene = normalizeRoomId(lastRec?.scene ?? "Unknown")

    // Last 10s behavior extraction (excluding mouse path)
    const last10sEvents = recs.filter(
      (r) => r.event_name !== "room_mouse_path" && parseTimestampMs(r.timestamp_utc) >= lastMs - 10_000,
    )
    let undoCnt = 0
    let restartCnt = 0
    let misopCnt = 0
    let placeCnt = 0
    let abandonCnt = 0
    let lockedDoorCnt = 0
    let lastTransition = ""

    for (const r of last10sEvents) {
      const d = asRecord(r.data_json)
      if (r.event_name === "puzzle_input" && d) {
        const act = getString(d, "action_type")
        if (act === "undo") undoCnt++
        else if (act === "restart") restartCnt++
        else if (isToolMisopAction(act)) misopCnt++
        else if (act === "piece_place" || act === "mirror_place") placeCnt++
      } else if (r.event_name === "puzzle_abandon") {
        abandonCnt++
      } else if (r.event_name === "locked_door_click") {
        lockedDoorCnt++
      } else if (r.event_name === "scene_transition" && d) {
        lastTransition = `${normalizeRoomId(getString(d, "from_scene"))}→${normalizeRoomId(getString(d, "to_scene"))}`
      }
    }

    const summaryParts: string[] = []
    if (undoCnt >= 3) summaryParts.push(`연속 Undo ${undoCnt}회`)
    else if (undoCnt > 0) summaryParts.push(`Undo ${undoCnt}회`)
    if (restartCnt > 0) summaryParts.push(`재시작 ${restartCnt}회`)
    if (misopCnt > 0) summaryParts.push(`도구 오조작 ${misopCnt}회`)
    if (placeCnt > 0) summaryParts.push(`조각 배치 ${placeCnt}회`)
    if (abandonCnt > 0) summaryParts.push(`퍼즐 포기 ${abandonCnt}회`)
    if (lockedDoorCnt > 0) summaryParts.push("2층 잠긴 문 클릭")
    if (lastTransition) summaryParts.push(lastTransition)
    const last10sSummary = summaryParts.length > 0 ? summaryParts.join(" · ") : "종료 직전 별도 조작 없음"

    let cause: DropoffCauseKind = "room_idle"
    let causeLabel = causeLabelMap.room_idle
    if (clearedSet.size === 0 && lastPuzzleId === null) {
      cause = "intro_early"
      causeLabel = `초반 이탈 (${lastScene})`
    } else if (activePuzzle !== null || (lastAbandonMs > 0 && lastMs - lastAbandonMs <= 20_000)) {
      cause = "mid_puzzle_stuck"
      causeLabel = `퍼즐 도중 좌절 (${activePuzzle ?? lastPuzzleId ?? "?"})`
    } else if (lastLockedOrMapMs > 0 && lastMs - lastLockedOrMapMs <= 20_000) {
      cause = "locked_door_or_map"
      causeLabel = "잠긴 문·맵 확인 후 종료"
    } else if (lastClearMs > 0 && lastMs - lastClearMs <= 30_000) {
      cause = "post_clear_exhaustion"
      causeLabel = `클리어 직후 탈진 (${lastClearPuzzleId ?? "?"})`
    } else {
      cause = "room_idle"
      causeLabel = `방 탐색 중 종료 (${lastScene})`
    }

    causeCounts.set(cause, (causeCounts.get(cause) ?? 0) + 1)

    const sessionMeta = sessions.find((s) => s.session_id === sessionId)
    dropouts.push({
      sessionId,
      clientId: (firstRec?.client_id ?? sessionMeta?.client_ids[0] ?? "").slice(0, 8),
      durationSec,
      clearedCount: clearedSet.size,
      clearedPuzzles: Array.from(clearedSet).sort(comparePuzzleOrder),
      lastScene,
      lastPuzzleId: activePuzzle ?? lastPuzzleId,
      lastCheckpoint,
      cause,
      causeLabel,
      last10sSummary,
      last10sEventCount: last10sEvents.length,
    })
  }

  dropouts.sort((a, b) => b.clearedCount - a.clearedCount || b.durationSec - a.durationSec)

  const byCause = Array.from(causeCounts.entries())
    .map(([cause, count]) => ({ cause, label: causeLabelMap[cause], count }))
    .sort((a, b) => b.count - a.count)

  const totalSessions = allSessionIds.size
  return {
    totalSessions,
    completerCount,
    dropoutCount: dropouts.length,
    dropoutRate: totalSessions > 0 ? Math.round((dropouts.length / totalSessions) * 100) : 0,
    byCause,
    dropouts,
  }
}

export interface ProgressionOrderRow {
  puzzleId: string
  roomId: string
  enteredCount: number
  avgRank: number
  firstPickCount: number
}

export interface PostUnlockBucket {
  id: string
  label: string
  count: number
  avgExtraClears: number
}

export interface ClientSplitStat {
  clientId: string
  sessions: number
  demoEndCount: number
  immediateUnlockCount: number
  extendedPlayCount: number
  avgClearedPuzzles: number
}

export interface ProgressionSplitMetrics {
  totalSessions: number
  tutorialSkipCount: number
  tutorialSkipRate: number
  firstPuzzlePicks: readonly { puzzleId: string; count: number; pct: number }[]
  orderRows: readonly ProgressionOrderRow[]
  readyCount: number
  unlockedCount: number
  demoEndCount: number
  unlockChannels: { galleryDoor: number; mapScreen: number }
  immediateUnlockCount: number
  extendedPlayCount: number
  avgExtraClearsWhenExtended: number
  postDemoContinueCount: number
  postDemoContinueRate: number
  latencyBuckets: readonly PostUnlockBucket[]
  clientSplits: readonly ClientSplitStat[]
}

export function computeProgressionSplit(
  logs: readonly LogRecord[],
  sessions: readonly Session[],
): ProgressionSplitMetrics {
  const bySession = groupSortedLogsBySession(logs)
  const totalSessions = Math.max(sessions.length, bySession.size)

  let tutorialSkipCount = 0
  const firstPickMap = new Map<string, number>()
  const rankSums = new Map<string, { sum: number; count: number; firstCount: number }>()

  let readyCount = 0
  let unlockedCount = 0
  let demoEndCount = 0
  let galleryDoor = 0
  let mapScreen = 0
  let immediateUnlockCount = 0
  let extendedPlayCount = 0
  let extendedExtraClearSum = 0
  let postDemoContinueCount = 0

  const bucketDefs = [
    { id: "lt30s", label: "< 30초 (즉시 해금)", maxSec: 30, count: 0, extraSum: 0 },
    { id: "30s_5m", label: "30초 ~ 5분", maxSec: 300, count: 0, extraSum: 0 },
    { id: "5m_10m", label: "5분 ~ 10분", maxSec: 600, count: 0, extraSum: 0 },
    { id: "gt10m", label: "10분+ (전부 정복)", maxSec: Number.POSITIVE_INFINITY, count: 0, extraSum: 0 },
  ]

  interface ClientAcc {
    sessions: number
    demoEndCount: number
    immediateUnlockCount: number
    extendedPlayCount: number
    clearedSum: number
  }
  const clientMap = new Map<string, ClientAcc>()

  for (const recs of bySession.values()) {
    const firstRec = recs[0]
    const clientId = (firstRec?.client_id ?? "unknown").slice(0, 6)
    let cAcc = clientMap.get(clientId)
    if (!cAcc) {
      cAcc = { sessions: 0, demoEndCount: 0, immediateUnlockCount: 0, extendedPlayCount: 0, clearedSum: 0 }
      clientMap.set(clientId, cAcc)
    }
    cAcc.sessions++

    const enteredOrder: string[] = []
    const enteredSet = new Set<string>()
    const clearedSet = new Set<string>()
    let readyIdx = -1
    let readyElapsed = -1
    let unlockIdx = -1
    let unlockElapsed = -1
    let unlockScene = ""
    let demoEndIdx = -1

    for (let i = 0; i < recs.length; i++) {
      const log = recs[i]
      if (!log) continue
      const d = asRecord(log.data_json)
      if (!d) continue

      if (log.event_name === "puzzle_start") {
        const pid = getString(d, "puzzle_id")
        if (pid && !enteredSet.has(pid)) {
          enteredSet.add(pid)
          enteredOrder.push(pid)
        }
      } else if (log.event_name === "puzzle_clear") {
        const pid = getString(d, "puzzle_id")
        if (pid) clearedSet.add(pid)
      } else if (log.event_name === "funnel_checkpoint") {
        const cp = getString(d, "checkpoint")
        const elapsed = getNumber(d, "session_elapsed_sec", -1)
        if (cp === "floor2_unlock_ready" && readyIdx < 0) {
          readyIdx = i
          readyElapsed = elapsed
        } else if (cp === "floor2_unlocked" && unlockIdx < 0) {
          unlockIdx = i
          unlockElapsed = elapsed
          unlockScene = normalizeRoomId(log.scene ?? "")
        } else if (cp === "demo_end" && demoEndIdx < 0) {
          demoEndIdx = i
        }
      }
    }

    cAcc.clearedSum += clearedSet.size

    if (enteredOrder.length > 0) {
      const firstPid = enteredOrder[0] ?? ""
      if (firstPid && firstPid !== "vs_100") tutorialSkipCount++
      if (firstPid) firstPickMap.set(firstPid, (firstPickMap.get(firstPid) ?? 0) + 1)
      enteredOrder.forEach((pid, idx) => {
        const prev = rankSums.get(pid) ?? { sum: 0, count: 0, firstCount: 0 }
        prev.sum += idx + 1
        prev.count++
        if (idx === 0) prev.firstCount++
        rankSums.set(pid, prev)
      })
    }

    if (readyIdx >= 0) readyCount++
    if (unlockIdx >= 0) {
      unlockedCount++
      if (unlockScene === "Map") mapScreen++
      else galleryDoor++

      if (readyIdx >= 0 && readyElapsed >= 0 && unlockElapsed >= 0) {
        const gapSec = Math.max(0, unlockElapsed - readyElapsed)
        const extraClears = recs
          .slice(readyIdx + 1, unlockIdx)
          .filter((r) => r.event_name === "puzzle_clear").length

        if (gapSec < 30) {
          immediateUnlockCount++
          cAcc.immediateUnlockCount++
        } else {
          extendedPlayCount++
          extendedExtraClearSum += extraClears
          cAcc.extendedPlayCount++
        }

        const bucket = bucketDefs.find((b) => gapSec < b.maxSec)
        if (bucket) {
          bucket.count++
          bucket.extraSum += extraClears
        }
      }
    }

    if (demoEndIdx >= 0) {
      demoEndCount++
      cAcc.demoEndCount++
      const afterDemo = recs
        .slice(demoEndIdx + 1)
        .filter((r) => r.event_name !== "room_mouse_path")
      const continuedPuzzle =
        afterDemo.some((r) => r.event_name === "puzzle_start") || afterDemo.length >= 10
      if (continuedPuzzle) postDemoContinueCount++
    }
  }

  const firstPuzzlePicks = Array.from(firstPickMap.entries())
    .map(([puzzleId, count]) => ({
      puzzleId,
      count,
      pct: totalSessions > 0 ? Math.round((count / totalSessions) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count)

  const orderRows: ProgressionOrderRow[] = Array.from(rankSums.entries())
    .map(([puzzleId, r]) => ({
      puzzleId,
      roomId: getPuzzleRoomId(puzzleId),
      enteredCount: r.count,
      avgRank: Number((r.sum / Math.max(1, r.count)).toFixed(1)),
      firstPickCount: r.firstCount,
    }))
    .sort((a, b) => a.avgRank - b.avgRank)

  const latencyBuckets: PostUnlockBucket[] = bucketDefs.map((b) => ({
    id: b.id,
    label: b.label,
    count: b.count,
    avgExtraClears: b.count > 0 ? Number((b.extraSum / b.count).toFixed(1)) : 0,
  }))

  const clientSplits: ClientSplitStat[] = Array.from(clientMap.entries())
    .map(([clientId, c]) => ({
      clientId,
      sessions: c.sessions,
      demoEndCount: c.demoEndCount,
      immediateUnlockCount: c.immediateUnlockCount,
      extendedPlayCount: c.extendedPlayCount,
      avgClearedPuzzles: c.sessions > 0 ? Number((c.clearedSum / c.sessions).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.sessions - a.sessions)

  return {
    totalSessions,
    tutorialSkipCount,
    tutorialSkipRate: totalSessions > 0 ? Math.round((tutorialSkipCount / totalSessions) * 100) : 0,
    firstPuzzlePicks,
    orderRows,
    readyCount,
    unlockedCount,
    demoEndCount,
    unlockChannels: { galleryDoor, mapScreen },
    immediateUnlockCount,
    extendedPlayCount,
    avgExtraClearsWhenExtended:
      extendedPlayCount > 0 ? Number((extendedExtraClearSum / extendedPlayCount).toFixed(1)) : 0,
    postDemoContinueCount,
    postDemoContinueRate:
      demoEndCount > 0 ? Math.round((postDemoContinueCount / demoEndCount) * 100) : 0,
    latencyBuckets,
    clientSplits,
  }
}

export type SpecialToolKind = "silex" | "talio"

export interface ToolCausalityRow {
  tool: SpecialToolKind
  puzzleId: string
  firstPiece: string
  picks1st: number
  invalid1st: number
  valid2nd: number
  samePieceInvalid2nd: number
  otherInvalid2nd: number
  cancels: number
  failRate: number
}

export interface ToolPuzzleSummary {
  tool: SpecialToolKind
  puzzleId: string
  clicks: number
  validExecs: number
  totalInvalids: number
  cancels: number
  depleted: number
  maxInvalidBurst: number
  maxBurstSessionId: string
}

export interface MirrorGimmickRow {
  puzzleId: string
  mirrorPlaces: number
  piecePlaces: number
  mirrorSharePct: number
  validClears: number
  undoZeroRate: number
  avgMoves: number
  avgThinkSec: number
}

export interface ToolCausalityMetrics {
  silexRows: readonly ToolCausalityRow[]
  talioRows: readonly ToolCausalityRow[]
  toolSummaries: readonly ToolPuzzleSummary[]
  mirrorRows: readonly MirrorGimmickRow[]
}

export function computeToolCausality(logs: readonly LogRecord[]): ToolCausalityMetrics {
  const attempts = extractPuzzleAttempts(logs)

  const rowMap = new Map<string, ToolCausalityRow>()
  const getRow = (tool: SpecialToolKind, puzzleId: string, firstPiece: string): ToolCausalityRow => {
    const key = `${tool}|${puzzleId}|${firstPiece}`
    let r = rowMap.get(key)
    if (!r) {
      r = {
        tool,
        puzzleId,
        firstPiece,
        picks1st: 0,
        invalid1st: 0,
        valid2nd: 0,
        samePieceInvalid2nd: 0,
        otherInvalid2nd: 0,
        cancels: 0,
        failRate: 0,
      }
      rowMap.set(key, r)
    }
    return r
  }

  const sumMap = new Map<string, ToolPuzzleSummary>()
  const getSum = (tool: SpecialToolKind, puzzleId: string): ToolPuzzleSummary => {
    const key = `${tool}|${puzzleId}`
    let s = sumMap.get(key)
    if (!s) {
      s = {
        tool,
        puzzleId,
        clicks: 0,
        validExecs: 0,
        totalInvalids: 0,
        cancels: 0,
        depleted: 0,
        maxInvalidBurst: 0,
        maxBurstSessionId: "",
      }
      sumMap.set(key, s)
    }
    return s
  }

  interface MirrorAcc {
    mirrorPlaces: number
    piecePlaces: number
    validClears: number
    zeroUndoClears: number
    moveSum: number
    thinkSum: number
    thinkCount: number
  }
  const mirrorMap = new Map<string, MirrorAcc>()
  const getMirror = (puzzleId: string): MirrorAcc => {
    let m = mirrorMap.get(puzzleId)
    if (!m) {
      m = {
        mirrorPlaces: 0,
        piecePlaces: 0,
        validClears: 0,
        zeroUndoClears: 0,
        moveSum: 0,
        thinkSum: 0,
        thinkCount: 0,
      }
      mirrorMap.set(puzzleId, m)
    }
    return m
  }

  for (const attempt of attempts) {
    if (attempt.isShortNoise) continue
    const pid = attempt.puzzleId

    let silex1st: string | null = null
    let silexBurst = 0
    let talio1st: string | null = null
    let talioBurst = 0
    let hasMirrorInput = false
    let mirrorPlacesInAttempt = 0
    let piecePlacesInAttempt = 0

    for (const inp of attempt.inputs) {
      const d = asRecord(inp.data_json)
      if (!d) continue
      const act = getString(d, "action_type")
      const target = getString(d, "target_id")

      if (act === "mirror_place") {
        hasMirrorInput = true
        mirrorPlacesInAttempt++
      } else if (act === "piece_place") {
        piecePlacesInAttempt++
      }

      // Silex sequence tracking
      if (act === "silex_click") {
        getSum("silex", pid).clicks++
        silex1st = null
        silexBurst = 0
      } else if (act === "silex_1st_piece_click") {
        silex1st = target || "piece"
        silexBurst = 0
        getRow("silex", pid, silex1st).picks1st++
      } else if (act === "silex_1st_piece_invalid") {
        const piece = target || "piece"
        getRow("silex", pid, piece).invalid1st++
        const s = getSum("silex", pid)
        s.totalInvalids++
      } else if (act === "silex_2nd_piece_click") {
        const s = getSum("silex", pid)
        s.validExecs++
        if (silex1st) getRow("silex", pid, silex1st).valid2nd++
        silex1st = null
        silexBurst = 0
      } else if (act === "silex_2nd_piece_invalid") {
        const s = getSum("silex", pid)
        s.totalInvalids++
        silexBurst++
        if (silexBurst > s.maxInvalidBurst) {
          s.maxInvalidBurst = silexBurst
          s.maxBurstSessionId = attempt.sessionId
        }
        const rowKeyPiece = silex1st ?? (target && target !== "none" ? target : "unknown")
        const row = getRow("silex", pid, rowKeyPiece)
        if (silex1st && target === silex1st) row.samePieceInvalid2nd++
        else row.otherInvalid2nd++
      } else if (act === "silex_cancel") {
        getSum("silex", pid).cancels++
        if (silex1st) getRow("silex", pid, silex1st).cancels++
        silex1st = null
        silexBurst = 0
      } else if (act === "silex_depleted") {
        getSum("silex", pid).depleted++
      }

      // Talio sequence tracking
      if (act === "talio_click") {
        getSum("talio", pid).clicks++
        talio1st = null
        talioBurst = 0
      } else if (act === "talio_1st_piece_click") {
        talio1st = target || "piece"
        talioBurst = 0
        getRow("talio", pid, talio1st).picks1st++
      } else if (act === "talio_1st_piece_invalid") {
        const piece = target || "piece"
        getRow("talio", pid, piece).invalid1st++
        const s = getSum("talio", pid)
        s.totalInvalids++
        talioBurst++
        if (talioBurst > s.maxInvalidBurst) {
          s.maxInvalidBurst = talioBurst
          s.maxBurstSessionId = attempt.sessionId
        }
      } else if (act === "talio_2nd_piece_click") {
        getSum("talio", pid).validExecs++
        if (talio1st) getRow("talio", pid, talio1st).valid2nd++
        talio1st = null
        talioBurst = 0
      } else if (act === "talio_2nd_piece_invalid") {
        const s = getSum("talio", pid)
        s.totalInvalids++
        talioBurst++
        if (talioBurst > s.maxInvalidBurst) {
          s.maxInvalidBurst = talioBurst
          s.maxBurstSessionId = attempt.sessionId
        }
        const rowKeyPiece = talio1st ?? (target || "unknown")
        const row = getRow("talio", pid, rowKeyPiece)
        if (talio1st && target === talio1st) row.samePieceInvalid2nd++
        else row.otherInvalid2nd++
      } else if (act === "talio_cancel") {
        getSum("talio", pid).cancels++
        if (talio1st) getRow("talio", pid, talio1st).cancels++
        talio1st = null
        talioBurst = 0
      } else if (act === "talio_depleted") {
        getSum("talio", pid).depleted++
      }
    }

    if (hasMirrorInput) {
      const m = getMirror(pid)
      m.mirrorPlaces += mirrorPlacesInAttempt
      m.piecePlaces += piecePlacesInAttempt
      if (attempt.outcome === "clear") {
        m.validClears++
        if (attempt.undoCount === 0) m.zeroUndoClears++
        m.moveSum += attempt.moveCount
        if (attempt.avgThinkSec > 0) {
          m.thinkSum += attempt.avgThinkSec
          m.thinkCount++
        }
      }
    }
  }

  const finalizeRow = (r: ToolCausalityRow): ToolCausalityRow => {
    const invalids = r.invalid1st + r.samePieceInvalid2nd + r.otherInvalid2nd
    const denom = Math.max(1, r.valid2nd + invalids)
    return { ...r, failRate: Math.round((invalids / denom) * 100) }
  }

  const allRows = Array.from(rowMap.values()).map(finalizeRow)
  const sortRows = (a: ToolCausalityRow, b: ToolCausalityRow) =>
    comparePuzzleOrder(a.puzzleId, b.puzzleId) ||
    b.samePieceInvalid2nd + b.otherInvalid2nd + b.invalid1st -
      (a.samePieceInvalid2nd + a.otherInvalid2nd + a.invalid1st)

  const silexRows = allRows.filter((r) => r.tool === "silex").sort(sortRows)
  const talioRows = allRows.filter((r) => r.tool === "talio").sort(sortRows)
  const toolSummaries = Array.from(sumMap.values()).sort(
    (a, b) => a.tool.localeCompare(b.tool) || comparePuzzleOrder(a.puzzleId, b.puzzleId),
  )

  const mirrorRows: MirrorGimmickRow[] = Array.from(mirrorMap.entries())
    .map(([puzzleId, m]) => {
      const totalPlacements = Math.max(1, m.mirrorPlaces + m.piecePlaces)
      return {
        puzzleId,
        mirrorPlaces: m.mirrorPlaces,
        piecePlaces: m.piecePlaces,
        mirrorSharePct: Math.round((m.mirrorPlaces / totalPlacements) * 100),
        validClears: m.validClears,
        undoZeroRate: m.validClears > 0 ? Math.round((m.zeroUndoClears / m.validClears) * 100) : 0,
        avgMoves: m.validClears > 0 ? Number((m.moveSum / m.validClears).toFixed(1)) : 0,
        avgThinkSec: m.thinkCount > 0 ? Number((m.thinkSum / m.thinkCount).toFixed(2)) : 0,
      }
    })
    .sort((a, b) => comparePuzzleOrder(a.puzzleId, b.puzzleId))

  return { silexRows, talioRows, toolSummaries, mirrorRows }
}

export type PlayerArchetypeKind =
  | "precision"
  | "undo_explorer"
  | "restart_resetter"
  | "trial_struggler"

export interface PlayerArchetypePoint {
  sessionId: string
  clientId: string
  clears: number
  trueAbandons: number
  undos: number
  restarts: number
  misops: number
  avgSecPerClear: number
  reachedDemoEnd: boolean
  archetype: PlayerArchetypeKind
  archetypeLabel: string
}

export interface PlayerArchetypeMetrics {
  medianUndos: number
  medianRestarts: number
  medianSecPerClear: number
  medianMisops: number
  points: readonly PlayerArchetypePoint[]
}

export function computePlayerArchetypes(
  logs: readonly LogRecord[],
  sessions: readonly Session[],
): PlayerArchetypeMetrics {
  const bySession = groupSortedLogsBySession(logs)
  const attemptsBySession = new Map<string, PuzzleAttemptRecord[]>()
  for (const att of extractPuzzleAttempts(logs)) {
    if (att.isShortNoise) continue
    let list = attemptsBySession.get(att.sessionId)
    if (!list) {
      list = []
      attemptsBySession.set(att.sessionId, list)
    }
    list.push(att)
  }

  const allSessionIds = new Set<string>([
    ...sessions.map((s) => s.session_id),
    ...bySession.keys(),
  ])

  const rawPoints: Omit<PlayerArchetypePoint, "archetype" | "archetypeLabel">[] = []

  for (const sessionId of allSessionIds) {
    const recs = bySession.get(sessionId) ?? []
    const atts = attemptsBySession.get(sessionId) ?? []
    const reachedDemoEnd = recs.some((r) => {
      if (r.event_name !== "funnel_checkpoint") return false
      const d = asRecord(r.data_json)
      return d !== null && getString(d, "checkpoint") === "demo_end"
    })

    const clearedSet = new Set<string>()
    let trueAbandons = 0
    let undos = 0
    let restarts = 0
    let misops = 0
    let puzzleSecSum = 0

    for (const att of atts) {
      puzzleSecSum += att.elapsedSec
      undos += att.undoCount
      restarts += att.restartCount
      misops += att.toolMisops
      if (att.outcome === "clear") clearedSet.add(att.puzzleId)
      else if (att.outcome === "abandon" && !att.wasAlreadyCleared) trueAbandons++
    }

    const sessionMeta = sessions.find((s) => s.session_id === sessionId)
    const clientId = (recs[0]?.client_id ?? sessionMeta?.client_ids[0] ?? "").slice(0, 6)
    const clears = clearedSet.size
    const avgSecPerClear = clears > 0 ? Number((puzzleSecSum / clears).toFixed(1)) : Math.round(puzzleSecSum)

    rawPoints.push({
      sessionId,
      clientId,
      clears,
      trueAbandons,
      undos,
      restarts,
      misops,
      avgSecPerClear,
      reachedDemoEnd,
    })
  }

  const medianUndos = medianOf(rawPoints.map((p) => p.undos)) ?? 0
  const medianRestarts = medianOf(rawPoints.map((p) => p.restarts)) ?? 0
  const medianSecPerClear = medianOf(rawPoints.map((p) => p.avgSecPerClear)) ?? 0
  const medianMisops = medianOf(rawPoints.map((p) => p.misops)) ?? 0

  const labelMap: Record<PlayerArchetypeKind, string> = {
    precision: "정밀 추론형",
    undo_explorer: "Undo 탐색형",
    restart_resetter: "Restart 리셋형",
    trial_struggler: "시행착오 고전형",
  }

  const points: PlayerArchetypePoint[] = rawPoints.map((p) => {
    const highUndo = p.undos > medianUndos
    const highRestart = p.restarts > medianRestarts
    let archetype: PlayerArchetypeKind = "precision"
    if (highUndo && highRestart) archetype = "trial_struggler"
    else if (highUndo) archetype = "undo_explorer"
    else if (highRestart) archetype = "restart_resetter"
    else archetype = "precision"
    return { ...p, archetype, archetypeLabel: labelMap[archetype] }
  })

  return {
    medianUndos,
    medianRestarts,
    medianSecPerClear,
    medianMisops,
    points,
  }
}

export interface ErrorSignatureStat {
  message: string
  count: number
  affectedSessions: number
  affectedSessionRate: number
}

export interface EventDistItem {
  eventName: string
  count: number
  pct: number
}

export interface ErrorLogEntry {
  id: string
  timestamp_utc: string
  session_id: string
  scene: string
  category: string
  seq: number
  message: string
  stack_trace: string
}

export interface TelemetryHealthMetrics {
  totalLogs: number
  totalSessions: number
  totalErrorLogs: number
  affectedSessionCount: number
  affectedSessionRate: number
  unfinishedStartCount: number
  totalValidStarts: number
  unfinishedStartRate: number
  errorSignatures: readonly ErrorSignatureStat[]
  eventDistribution: readonly EventDistItem[]
}

export function computeTelemetryHealth(
  logs: readonly LogRecord[],
  sessions: readonly Session[],
): TelemetryHealthMetrics {
  const sessionIds = new Set<string>([
    ...sessions.map((s) => s.session_id),
    ...logs.map((l) => l.session_id),
  ])
  const totalSessions = sessionIds.size
  const totalLogs = logs.length

  const sigMap = new Map<string, { count: number; sessions: Set<string> }>()
  const affectedSessions = new Set<string>()
  const eventCounts = new Map<string, number>()
  let totalErrorLogs = 0

  for (const log of logs) {
    const evKey = log.event_name ? log.event_name : `(${log.kind})`
    eventCounts.set(evKey, (eventCounts.get(evKey) ?? 0) + 1)

    if (log.level.toLowerCase() === "error") {
      totalErrorLogs++
      affectedSessions.add(log.session_id)
      const msg = (log.message || log.event_name || "(empty error)").trim()
      let entry = sigMap.get(msg)
      if (!entry) {
        entry = { count: 0, sessions: new Set<string>() }
        sigMap.set(msg, entry)
      }
      entry.count++
      entry.sessions.add(log.session_id)
    }
  }

  let unfinishedStartCount = 0
  let totalValidStarts = 0
  for (const att of extractPuzzleAttempts(logs)) {
    if (att.isShortNoise) continue
    totalValidStarts++
    if (att.outcome === "unfinished") unfinishedStartCount++
  }

  const errorSignatures: ErrorSignatureStat[] = Array.from(sigMap.entries())
    .map(([message, info]) => ({
      message,
      count: info.count,
      affectedSessions: info.sessions.size,
      affectedSessionRate:
        totalSessions > 0 ? Math.round((info.sessions.size / totalSessions) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count)

  const eventDistribution: EventDistItem[] = Array.from(eventCounts.entries())
    .map(([eventName, count]) => ({
      eventName,
      count,
      pct: totalLogs > 0 ? Number(((count / totalLogs) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)

  return {
    totalLogs,
    totalSessions,
    totalErrorLogs,
    affectedSessionCount: affectedSessions.size,
    affectedSessionRate:
      totalSessions > 0 ? Math.round((affectedSessions.size / totalSessions) * 100) : 0,
    unfinishedStartCount,
    totalValidStarts,
    unfinishedStartRate:
      totalValidStarts > 0 ? Number(((unfinishedStartCount / totalValidStarts) * 100).toFixed(1)) : 0,
    errorSignatures,
    eventDistribution,
  }
}
