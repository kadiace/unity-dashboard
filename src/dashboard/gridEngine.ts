import type { DashboardCard, DashboardLayout } from "../api/schemas"

export const GRID_COLS = 12
export const ROW_HEIGHT = 76
export const GRID_GAP = 16

export const DEFAULT_DASHBOARD_LAYOUT: DashboardLayout = {
  version: 1,
  cards: [
    { id: "kpi-summary", kind: "kpi-summary", title: "Overview Metrics", x: 0, y: 0, w: 12, h: 2 },
    { id: "chart-funnel", kind: "chart-funnel", title: "Funnel & Drop-off", x: 0, y: 2, w: 6, h: 4 },
    { id: "chart-puzzle-matrix", kind: "chart-puzzle-matrix", title: "Puzzle Difficulty Matrix", x: 6, y: 2, w: 6, h: 4 },
    { id: "chart-puzzle-detail", kind: "chart-puzzle-detail", title: "Puzzle Deep Inspector", x: 0, y: 6, w: 12, h: 7 },
    { id: "chart-tool-causality", kind: "chart-tool-causality", title: "Special Gimmicks & Tool Causality", x: 0, y: 13, w: 12, h: 6 },
    { id: "chart-player-archetype", kind: "chart-player-archetype", title: "Player Archetype Scatter", x: 0, y: 19, w: 12, h: 6 },
    { id: "chart-dropoff-autopsy", kind: "chart-dropoff-autopsy", title: "Drop-off Autopsy", x: 0, y: 25, w: 6, h: 5 },
    { id: "chart-reentry-noise", kind: "chart-reentry-noise", title: "Unnecessary Re-entry & Noise", x: 6, y: 25, w: 6, h: 5 },
    { id: "chart-progression-split", kind: "chart-progression-split", title: "Progression Path & Post-Unlock Split", x: 0, y: 30, w: 12, h: 6 },
    { id: "chart-room-heatmap", kind: "chart-room-heatmap", title: "Room Affordance Heatmap", x: 0, y: 36, w: 7, h: 6 },
    { id: "chart-navigation-flow", kind: "chart-navigation-flow", title: "Navigation & Map Flow", x: 7, y: 36, w: 5, h: 5 },
    { id: "chart-error-health", kind: "chart-error-health", title: "Runtime Error & Telemetry Health", x: 0, y: 42, w: 12, h: 5 },
    { id: "sessions-list", kind: "session-list", title: "Included Sessions", x: 0, y: 47, w: 12, h: 3 },
  ],
}

export function overlaps(a: DashboardCard, b: DashboardCard): boolean {
  if (a.id === b.id) return false
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

export function clampCard(card: DashboardCard): DashboardCard {
  const w = Math.max(2, Math.min(GRID_COLS, Math.round(card.w)))
  const h = Math.max(2, Math.min(12, Math.round(card.h)))
  const x = Math.max(0, Math.min(GRID_COLS - w, Math.round(card.x)))
  const y = Math.max(0, Math.round(card.y))
  return { ...card, x, y, w, h }
}

/**
 * Resolves overlaps by pushing colliding cards downward (smartphone home-screen widget behavior)
 * and compacts vertical whitespace gently.
 */
export function resolveLayout(cards: readonly DashboardCard[], pinnedId?: string): DashboardCard[] {
  const next = cards.map((c) => clampCard(c))
  const sorted = [...next].sort((a, b) => {
    if (a.id === pinnedId) return -1
    if (b.id === pinnedId) return 1
    return a.y - b.y || a.x - b.x
  })

  const placed: DashboardCard[] = []
  for (const item of sorted) {
    let current = { ...item }
    // Push down until no overlap with already-placed cards
    let guard = 0
    while (guard < 200) {
      const blocker = placed.find((other) => overlaps(current, other))
      if (!blocker) break
      current = { ...current, y: blocker.y + blocker.h }
      guard++
    }
    placed.push(current)
  }

  // Compact non-pinned cards upward where space allows
  const compacted: DashboardCard[] = []
  const byY = [...placed].sort((a, b) => a.y - b.y || a.x - b.x)
  for (const item of byY) {
    let current = { ...item }
    if (current.id !== pinnedId) {
      while (current.y > 0) {
        const candidate = { ...current, y: current.y - 1 }
        const hits = compacted.some((other) => overlaps(candidate, other))
        if (hits) break
        current = candidate
      }
    }
    compacted.push(current)
  }

  return compacted
}

export function getCanvasRows(cards: readonly DashboardCard[]): number {
  let maxRow = 6
  for (const card of cards) {
    const bottom = card.y + card.h
    if (bottom > maxRow) maxRow = bottom
  }
  return maxRow
}

export function findNextSpot(cards: readonly DashboardCard[], w: number, h: number): { x: number; y: number } {
  const maxRow = getCanvasRows(cards) + 4
  for (let y = 0; y <= maxRow; y++) {
    for (let x = 0; x <= GRID_COLS - w; x++) {
      const probe: DashboardCard = {
        id: "__probe__",
        kind: "chart-slot-custom",
        title: "",
        x,
        y,
        w,
        h,
      }
      if (!cards.some((other) => overlaps(probe, other))) {
        return { x, y }
      }
    }
  }
  return { x: 0, y: getCanvasRows(cards) }
}
