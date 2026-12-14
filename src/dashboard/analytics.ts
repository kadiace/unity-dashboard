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
