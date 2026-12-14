import {
  ArrowRight,
  ArrowsIn,
  ArrowsOut,
  CaretLeft,
  CaretRight,
  Lock,
  MapTrifold,
  Path,
} from "@phosphor-icons/react"
import { useState } from "react"
import type {
  BoxPlotStats,
  FunnelBoxPlotItem,
  FunnelMetrics,
  NavigationFlowMetrics,
  PuzzleBoxPlotItem,
  PuzzleMatrixPoint,
  ReentryNoiseMetrics,
  RoomHeatmapData,
} from "./analytics"

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.round(seconds % 60)
  return mins > 0 ? `${mins}m ${String(secs).padStart(2, "0")}s` : `${secs}s`
}

function computeMedian(values: readonly number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1
    ? (sorted[mid] ?? 0)
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2
}

function computeLinearRegression(
  pairs: readonly { x: number; y: number }[],
): { slope: number; intercept: number } | null {
  if (pairs.length < 2) return null
  const n = pairs.length
  const sumX = pairs.reduce((s, p) => s + p.x, 0)
  const sumY = pairs.reduce((s, p) => s + p.y, 0)
  const sumXY = pairs.reduce((s, p) => s + p.x * p.y, 0)
  const sumXX = pairs.reduce((s, p) => s + p.x * p.x, 0)
  const denom = n * sumXX - sumX * sumX
  if (Math.abs(denom) < 1e-6) return null
  const slope = (n * sumXY - sumX * sumY) / denom
  const intercept = (sumY - slope * sumX) / n
  return { slope, intercept }
}

export function FunnelChart({ metrics }: { metrics: FunnelMetrics }) {
  if (metrics.totalSessions === 0) {
    return (
      <div className="chart-slot">
        <span className="chart-slot-title">No funnel telemetry yet</span>
        <span className="chart-slot-sub">Select v0.0.0 (Mock Preview) or play a session to populate checkpoints.</span>
      </div>
    )
  }

  return (
    <div className="analytics-stack">
      <div className="analytics-meta-row analytics-meta-between">
        <div className="analytics-meta-row">
          <span className="analytics-pill">
            Sessions <strong className="mono">{metrics.totalSessions}</strong>
          </span>
          <span className="analytics-pill">
            Avg Clear Time{" "}
            <strong className="mono">
              {metrics.avgSessionClearSec !== null ? formatDuration(metrics.avgSessionClearSec) : "—"}
            </strong>
          </span>
        </div>
        <div className="chart-legend-inline">
          <span className="legend-dot legend-hit">도달률 %</span>
          <span className="legend-dot legend-miss">이탈률 -%</span>
        </div>
      </div>

      <div className="funnel-plot">
        <div className="funnel-scale-row mono">
          <span />
          <div className="funnel-scale-ticks">
            <span>0%</span>
            <span>25%</span>
            <span>50%</span>
            <span>75%</span>
            <span>100%</span>
          </div>
          <span />
        </div>

        <div className="funnel-list" role="list">
          {metrics.steps.map((step, index) => (
            <div key={step.id} className="funnel-row" role="listitem">
              <div className="funnel-label-col">
                <span className="funnel-step-name">{step.label}</span>
                {index > 0 && step.dropOff > 0 ? (
                  <span className="funnel-dropoff mono">-{step.dropOff}%</span>
                ) : null}
              </div>
              <div className="funnel-bar-track funnel-bar-grid" aria-label={`${step.label}: ${step.rate}%`}>
                <div
                  className="funnel-bar-fill"
                  style={{ width: `${Math.max(step.rate, step.sessions > 0 ? 4 : 0)}%` }}
                />
              </div>
              <div className="funnel-value-col mono">
                <span>{step.rate}%</span>
                <span className="funnel-count">({step.sessions})</span>
              </div>
            </div>
          ))}
        </div>

        <div className="chart-axis-caption">세션 도달률 (%) →</div>
      </div>

      <div className="analytics-table-wrap">
        <table className="analytics-table mono">
          <thead>
            <tr>
              <th>단계</th>
              <th>세션</th>
              <th>도달률</th>
              <th>이탈률</th>
              <th>평균 경과 (±SD)</th>
            </tr>
          </thead>
          <tbody>
            {metrics.steps.map((step, idx) => (
              <tr key={step.id}>
                <td>{step.label}</td>
                <td>{step.sessions}</td>
                <td>{step.rate}%</td>
                <td className={idx > 0 && step.dropOff > 0 ? "text-danger" : ""}>
                  {idx === 0 ? "-" : `-${step.dropOff}%`}
                </td>
                <td>
                  {step.avgElapsedSec !== null
                    ? `${formatDuration(step.avgElapsedSec)} (±${step.sdElapsedSec ?? 0}s)`
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function PuzzleMatrixChart({ points }: { points: readonly PuzzleMatrixPoint[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null)

  if (points.length === 0) {
    return (
      <div className="chart-slot">
        <span className="chart-slot-title">No puzzle telemetry yet</span>
        <span className="chart-slot-sub">Clear or attempt puzzles to compare clear time, moves, and abandon rate.</span>
      </div>
    )
  }

  const movesValues = points.map((p) => p.avgMoves)
  const secCandidates = points.flatMap((p) => [p.avgClearSec, p.clearSecQ1, p.clearSecQ3].filter((v) => v > 0))
  const rawMinSec = secCandidates.length > 0 ? Math.min(...secCandidates) : 0
  const rawMaxSec = secCandidates.length > 0 ? Math.max(...secCandidates) : 10
  const secSpan = Math.max(rawMaxSec - rawMinSec, rawMaxSec * 0.2, 10)
  const minSec = Math.max(0, Math.floor(rawMinSec - secSpan * 0.12))
  const maxSec = Math.max(minSec + 1, Math.ceil(rawMaxSec + secSpan * 0.15))

  const rawMinMoves = movesValues.length > 0 ? Math.min(...movesValues) : 0
  const rawMaxMoves = movesValues.length > 0 ? Math.max(...movesValues) : 4
  const movesSpan = Math.max(rawMaxMoves - rawMinMoves, rawMaxMoves * 0.2, 4)
  const minMoves = Math.max(0, Math.floor(rawMinMoves - movesSpan * 0.12))
  const maxMoves = Math.max(minMoves + 1, Math.ceil(rawMaxMoves + movesSpan * 0.15))

  const medianSec = computeMedian(points.map((p) => p.avgClearSec))
  const medianMoves = computeMedian(movesValues)
  const regression = computeLinearRegression(
    points.map((p, idx) => ({ x: p.avgClearSec, y: movesValues[idx] ?? 0 })),
  )
  const activePoint = points.find((p) => p.puzzleId === selectedId) ?? points[0]

  const width = 460
  const height = 220
  const padL = 48
  const padR = 18
  const padT = 20
  const padB = 34
  const plotW = width - padL - padR
  const plotH = height - padT - padB
  const toX = (sec: number) =>
    padL + Math.min(1, Math.max(0, (sec - minSec) / Math.max(1, maxSec - minSec))) * plotW
  const toY = (moves: number) =>
    padT + plotH - Math.min(1, Math.max(0, (moves - minMoves) / Math.max(1, maxMoves - minMoves))) * plotH

  const midX = toX(medianSec)
  const midY = toY(medianMoves)

  let trendLine: { x1: number; y1: number; x2: number; y2: number } | null = null
  if (regression) {
    const x1Val = minSec
    const y1Val = Math.max(minMoves, Math.min(maxMoves, regression.slope * x1Val + regression.intercept))
    const x2Val = maxSec
    const y2Val = Math.max(minMoves, Math.min(maxMoves, regression.slope * x2Val + regression.intercept))
    trendLine = { x1: toX(x1Val), y1: toY(y1Val), x2: toX(x2Val), y2: toY(y2Val) }
  }

  const activeMoves = activePoint ? activePoint.avgMoves : 0
  const xTicks = [minSec, Math.round((minSec + maxSec) / 2), maxSec]
  const yTicks = [minMoves, Math.round((minMoves + maxMoves) / 2), maxMoves]

  return (
    <div className="analytics-stack">
      <div className="chart-legend-inline">
        <span className="legend-dot legend-hit">정상 (&lt;25% 포기)</span>
        <span className="legend-dot legend-miss">이탈 주의 (≥25% 포기)</span>
        <span className="legend-dash">추세선(회귀)</span>
      </div>

      <svg
        className="matrix-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Puzzle difficulty scatter matrix"
      >
        <rect
          x={padL}
          y={padT}
          width={plotW}
          height={plotH}
          rx={6}
          fill="#f8fafc"
          stroke="#cbd5e1"
        />
        <line x1={midX} y1={padT} x2={midX} y2={padT + plotH} stroke="#94a3b8" strokeDasharray="3 3" />
        <line x1={padL} y1={midY} x2={padL + plotW} y2={midY} stroke="#94a3b8" strokeDasharray="3 3" />

        {trendLine ? (
          <line
            x1={trendLine.x1}
            y1={trendLine.y1}
            x2={trendLine.x2}
            y2={trendLine.y2}
            stroke="#0284c7"
            strokeWidth={1.3}
            strokeDasharray="4 3"
          />
        ) : null}

        {xTicks.map((tick) => (
          <text
            key={`xt-${tick}`}
            x={toX(tick)}
            y={padT + plotH + 12}
            textAnchor="middle"
            className="matrix-tick-label mono"
          >
            {tick}s
          </text>
        ))}
        {yTicks.map((tick) => (
          <text
            key={`yt-${tick}`}
            x={padL - 6}
            y={toY(tick) + 3}
            textAnchor="end"
            className="matrix-tick-label mono"
          >
            {tick}
          </text>
        ))}

        <text x={padL + 6} y={padT + 13} className="matrix-quad-label">High Trial</text>
        <text x={padL + plotW - 6} y={padT + 13} textAnchor="end" className="matrix-quad-label matrix-quad-danger">Bottleneck</text>
        <text x={padL + 6} y={padT + plotH - 6} className="matrix-quad-label">Smooth</text>
        <text x={padL + plotW - 6} y={padT + plotH - 6} textAnchor="end" className="matrix-quad-label">Rule Friction</text>

        <text x={padL + plotW / 2} y={height - 5} textAnchor="middle" className="matrix-axis-label">
          Avg Clear Time (sec) →
        </text>
        <text
          x={13}
          y={padT + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 13 ${padT + plotH / 2})`}
          className="matrix-axis-label"
        >
          Avg Moves →
        </text>

        {/* Selected puzzle IQR horizontal error bar */}
        {activePoint && activePoint.clearSecQ3 > activePoint.clearSecQ1 ? (
          <g className="matrix-iqr-bar">
            <line
              x1={toX(activePoint.clearSecQ1)}
              y1={toY(activeMoves)}
              x2={toX(activePoint.clearSecQ3)}
              y2={toY(activeMoves)}
              stroke="#334155"
              strokeWidth={1.5}
            />
            <line
              x1={toX(activePoint.clearSecQ1)}
              y1={toY(activeMoves) - 4}
              x2={toX(activePoint.clearSecQ1)}
              y2={toY(activeMoves) + 4}
              stroke="#334155"
              strokeWidth={1.5}
            />
            <line
              x1={toX(activePoint.clearSecQ3)}
              y1={toY(activeMoves) - 4}
              x2={toX(activePoint.clearSecQ3)}
              y2={toY(activeMoves) + 4}
              stroke="#334155"
              strokeWidth={1.5}
            />
          </g>
        ) : null}

        {points.map((point) => {
          const cx = toX(point.avgClearSec)
          const cy = toY(point.avgMoves)
          const r = 6 + Math.min(10, point.abandonRate * 0.22)
          const isSelected = activePoint?.puzzleId === point.puzzleId
          const fill = point.abandonRate >= 25 ? "#ef4444" : "#84cc16"
          const labelAbove = cy - r - 12 >= padT + 8
          const labelY = labelAbove ? cy - r - 5 : cy + r + 12

          return (
            <g
              key={point.puzzleId}
              className="matrix-point"
              onClick={() => setSelectedId(point.puzzleId)}
              onMouseEnter={() => setSelectedId(point.puzzleId)}
            >
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill={fill}
                fillOpacity={0.85}
                stroke={isSelected ? "#0f172a" : "#334155"}
                strokeWidth={isSelected ? 2.2 : 1.2}
              />
              <text x={cx} y={labelY} textAnchor="middle" className="matrix-point-label">
                {point.puzzleId.replace(/_/g, " ")}
              </text>
            </g>
          )
        })}
      </svg>

      {activePoint ? (
        <div className="matrix-detail-bar mono">
          <span className="matrix-detail-name">{activePoint.puzzleId}</span>
          <span>
            Clear {formatDuration(activePoint.avgClearSec)}
            {activePoint.clearSecQ3 > activePoint.clearSecQ1
              ? ` (IQR ${formatDuration(activePoint.clearSecQ1)}~${formatDuration(activePoint.clearSecQ3)})`
              : ""}
          </span>
          <span>Moves {activePoint.avgMoves}</span>
          <span>Undo {activePoint.avgUndos}</span>
          <span>Restart {activePoint.avgRestarts}</span>
          <span>Think {activePoint.avgThinkSec}s</span>
          <span>Tool오조작 {activePoint.avgToolMisops}</span>
          <span style={{ color: activePoint.abandonRate >= 25 ? "var(--danger)" : "var(--ok)" }}>
            Abandon {activePoint.abandonRate}%
          </span>
        </div>
      ) : null}
    </div>
  )
}

export function RoomHeatmapChart({ rooms }: { rooms: readonly RoomHeatmapData[] }) {
  const [roomIndex, setRoomIndex] = useState(0)
  const [showPaths, setShowPaths] = useState(true)
  const [failedImages, setFailedImages] = useState<Readonly<Record<string, boolean>>>({})

  const currentRoom = rooms[roomIndex] ?? rooms[0]
  if (!currentRoom) {
    return (
      <div className="chart-slot">
        <span className="chart-slot-title">No room definitions</span>
      </div>
    )
  }

  const totalRooms = rooms.length
  const handlePrev = () => setRoomIndex((prev) => (prev - 1 + totalRooms) % totalRooms)
  const handleNext = () => setRoomIndex((prev) => (prev + 1) % totalRooms)
  const imagePath = `/rooms/${currentRoom.roomId}.png`
  const imageMissing = Boolean(failedImages[currentRoom.roomId])

  return (
    <div className="analytics-stack">
      <div className="room-switcher-bar">
        <div className="room-nav-controls">
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={handlePrev}
            aria-label="Previous room"
          >
            <CaretLeft size={15} />
          </button>
          <span className="room-nav-title">
            {currentRoom.label}
            <span className="room-nav-index mono">
              {roomIndex + 1}/{totalRooms}
            </span>
          </span>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={handleNext}
            aria-label="Next room"
          >
            <CaretRight size={15} />
          </button>
        </div>

        <div className="room-legend">
          <span className="legend-dot legend-hit">Hit ({currentRoom.hitClickCount})</span>
          <span className="legend-dot legend-miss">Empty ({currentRoom.emptyClickCount})</span>
          <button
            type="button"
            className={`btn btn-sm ${showPaths ? "btn-active" : "btn-ghost"}`}
            onClick={() => setShowPaths((v) => !v)}
            aria-pressed={showPaths}
          >
            <Path size={13} />
            Paths
          </button>
        </div>
      </div>

      <div className="room-stage-frame">
        {!imageMissing ? (
          <img
            src={imagePath}
            alt={`${currentRoom.label} reference screenshot`}
            className="room-stage-bg"
            onError={() =>
              setFailedImages((prev) => ({ ...prev, [currentRoom.roomId]: true }))
            }
          />
        ) : (
          <div className="room-stage-fallback">
            <span className="mono">{currentRoom.roomId}.png</span>
            <span>Place unlockall/clearall room screenshot in public/rooms/</span>
          </div>
        )}

        <svg
          className="room-heatmap-overlay"
          viewBox="0 0 100 56.25"
          preserveAspectRatio="none"
          aria-label={`${currentRoom.label} click heatmap`}
        >
          <defs>
            <radialGradient id="heat-hit">
              <stop offset="0%" stopColor="rgba(198, 240, 107, 0.85)" />
              <stop offset="55%" stopColor="rgba(198, 240, 107, 0.28)" />
              <stop offset="100%" stopColor="rgba(198, 240, 107, 0)" />
            </radialGradient>
            <radialGradient id="heat-miss">
              <stop offset="0%" stopColor="rgba(255, 107, 129, 0.85)" />
              <stop offset="55%" stopColor="rgba(255, 107, 129, 0.28)" />
              <stop offset="100%" stopColor="rgba(255, 107, 129, 0)" />
            </radialGradient>
          </defs>

          {showPaths
            ? currentRoom.paths.map((pts, idx) => {
                const pointsAttr = pts
                  .map((p) => `${(p.x * 100).toFixed(2)},${((1 - p.y) * 56.25).toFixed(2)}`)
                  .join(" ")
                return (
                  <polyline
                    key={`${currentRoom.roomId}-path-${idx}`}
                    points={pointsAttr}
                    fill="none"
                    stroke="rgba(148, 210, 255, 0.55)"
                    strokeWidth={0.55}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )
              })
            : null}

          {currentRoom.clicks.map((click, idx) => {
            const cx = click.x * 100
            const cy = (1 - click.y) * 56.25
            return (
              <circle
                key={`${currentRoom.roomId}-click-${idx}`}
                cx={cx}
                cy={cy}
                r={click.isHit ? 4.2 : 3.8}
                fill={click.isHit ? "url(#heat-hit)" : "url(#heat-miss)"}
              />
            )
          })}
        </svg>
      </div>

      <div className="chart-axis-caption">Viewport X (0.0 → 1.0) / Viewport Y (0.0 → 1.0)</div>

      <div className="analytics-table-wrap">
        <table className="analytics-table mono">
          <thead>
            <tr>
              <th>대상 ID</th>
              <th>호버</th>
              <th>클릭</th>
              <th>전환율</th>
            </tr>
          </thead>
          <tbody>
            {currentRoom.targets.map((target) => (
              <tr key={target.targetId}>
                <td>{target.targetId}</td>
                <td>{target.hovers > 0 ? target.hovers : "-"}</td>
                <td>{target.clicks}</td>
                <td>{target.conversionRate !== null ? `${target.conversionRate}%` : "-"}</td>
              </tr>
            ))}
            {currentRoom.emptyClickCount > 0 ? (
              <tr>
                <td className="text-danger">none (빈 공간)</td>
                <td>-</td>
                <td className="text-danger">{currentRoom.emptyClickCount}</td>
                <td>-</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const SANKEY_COLORS = [
  "#c6f06b",
  "#94d2ff",
  "#ffb86c",
  "#ff6b81",
  "#c4b5fd",
  "#5eead4",
] as const

function NavigationSankey({ transitions }: { transitions: readonly NavigationFlowMetrics["transitions"][number][] }) {
  if (transitions.length === 0) return null

  const leftTotals = new Map<string, number>()
  const rightTotals = new Map<string, number>()
  for (const edge of transitions) {
    leftTotals.set(edge.from, (leftTotals.get(edge.from) ?? 0) + edge.count)
    rightTotals.set(edge.to, (rightTotals.get(edge.to) ?? 0) + edge.count)
  }

  const leftNodes = [...leftTotals.entries()].sort((a, b) => b[1] - a[1])
  const rightNodes = [...rightTotals.entries()].sort((a, b) => b[1] - a[1])
  const totalFlow = Math.max(1, transitions.reduce((sum, e) => sum + e.count, 0))

  const width = 460
  const nodeWidth = 10
  const padX = 104
  const padY = 12
  const nodeGap = 8
  const maxNodes = Math.max(leftNodes.length, rightNodes.length)
  const height = Math.max(150, maxNodes * 24 + padY * 2)

  const layoutColumn = (nodes: readonly [string, number][], x: number) => {
    const availH = Math.max(40, height - padY * 2 - nodeGap * Math.max(0, nodes.length - 1))
    let y = padY
    const map = new Map<string, { x: number; y: number; h: number; total: number; offset: number; color: string }>()
    nodes.forEach(([id, total], idx) => {
      const h = Math.max(6, (total / totalFlow) * availH)
      map.set(id, {
        x,
        y,
        h,
        total,
        offset: 0,
        color: SANKEY_COLORS[idx % SANKEY_COLORS.length] ?? "#c6f06b",
      })
      y += h + nodeGap
    })
    return map
  }

  const leftMap = layoutColumn(leftNodes, padX)
  const rightMap = layoutColumn(rightNodes, width - padX - nodeWidth)

  const sortedEdges = [...transitions].sort((a, b) => b.count - a.count)
  const ribbons = sortedEdges.map((edge) => {
    const src = leftMap.get(edge.from)
    const dst = rightMap.get(edge.to)
    if (!src || !dst) return null

    const srcH = (edge.count / src.total) * src.h
    const dstH = (edge.count / dst.total) * dst.h
    const sy0 = src.y + src.offset
    const sy1 = sy0 + srcH
    const ty0 = dst.y + dst.offset
    const ty1 = ty0 + dstH
    src.offset += srcH
    dst.offset += dstH

    const x0 = src.x + nodeWidth
    const x1 = dst.x
    const cx = (x0 + x1) / 2
    const d = [
      `M ${x0} ${sy0}`,
      `C ${cx} ${sy0}, ${cx} ${ty0}, ${x1} ${ty0}`,
      `L ${x1} ${ty1}`,
      `C ${cx} ${ty1}, ${cx} ${sy1}, ${x0} ${sy1}`,
      "Z",
    ].join(" ")

    return {
      key: `${edge.from}->${edge.to}`,
      d,
      color: src.color,
      title: `${edge.from} → ${edge.to}: ${edge.count}x (${edge.avgDwellSec}s)`,
    }
  })

  return (
    <div className="nav-sankey-wrap">
      <svg
        className="nav-sankey-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Scene transition Sankey diagram"
      >
        {ribbons.map((r) =>
          r ? (
            <path key={r.key} d={r.d} fill={r.color} className="nav-sankey-link">
              <title>{r.title}</title>
            </path>
          ) : null,
        )}

        {[...leftMap.entries()].map(([id, n]) => (
          <g key={`src-${id}`}>
            <rect x={n.x} y={n.y} width={nodeWidth} height={n.h} rx={2} fill={n.color} />
            <text
              x={n.x - 6}
              y={n.y + n.h / 2}
              textAnchor="end"
              dominantBaseline="middle"
              className="nav-sankey-label mono"
            >
              {id} ({n.total})
            </text>
          </g>
        ))}

        {[...rightMap.entries()].map(([id, n]) => (
          <g key={`dst-${id}`}>
            <rect x={n.x} y={n.y} width={nodeWidth} height={n.h} rx={2} fill={n.color} />
            <text
              x={n.x + nodeWidth + 6}
              y={n.y + n.h / 2}
              textAnchor="start"
              dominantBaseline="middle"
              className="nav-sankey-label mono"
            >
              {id} ({n.total})
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}

export function NavigationFlowChart({ metrics }: { metrics: NavigationFlowMetrics }) {
  const [showAll, setShowAll] = useState(false)
  const hasMore = metrics.transitions.length > 8
  const visibleTransitions = showAll ? metrics.transitions : metrics.transitions.slice(0, 8)
  const maxCount = Math.max(1, ...visibleTransitions.map((t) => t.count))

  if (
    metrics.transitions.length === 0 &&
    metrics.mapFloorClicks.length === 0 &&
    metrics.mapGuideClicks === 0 &&
    metrics.lockedDoorClicks === 0
  ) {
    return (
      <div className="chart-slot">
        <span className="chart-slot-title">No navigation telemetry yet</span>
        <span className="chart-slot-sub">Scene transitions, map floor clicks, and locked door attempts appear here.</span>
      </div>
    )
  }

  return (
    <div className="analytics-stack">
      <div className="analytics-meta-row">
        <span className="analytics-pill">
          <MapTrifold size={13} />
          Map Guide Clicks <strong className="mono">{metrics.mapGuideClicks}</strong>
        </span>
        <span className="analytics-pill">
          <Lock size={13} />
          Locked 2F Door <strong className="mono">{metrics.lockedDoorClicks}</strong>
        </span>
      </div>

      <div className="nav-flow-list">
        {visibleTransitions.map((edge) => (
          <div key={`${edge.from}->${edge.to}`} className="nav-flow-row">
            <div className="nav-flow-route mono">
              <span>{edge.from}</span>
              <ArrowRight size={12} />
              <span>{edge.to}</span>
            </div>
            <div className="nav-flow-bar-wrap funnel-bar-grid">
              <div
                className="nav-flow-bar"
                style={{ width: `${Math.max(8, Math.round((edge.count / maxCount) * 100))}%` }}
              />
            </div>
            <span className="nav-flow-stat mono">
              {edge.count}x · {edge.avgDwellSec}s
            </span>
          </div>
        ))}
      </div>

      <div className="chart-axis-caption">Transition Count →</div>

      <div className="nav-sankey-container">
        <NavigationSankey transitions={visibleTransitions} />
        {hasMore ? (
          <button
            type="button"
            className={`nav-sankey-expand-btn${showAll ? " is-active" : ""}`}
            onClick={() => setShowAll((prev) => !prev)}
            title={showAll ? "상위 8개만 보기" : `전체 보기 (${metrics.transitions.length}개)`}
            aria-label={showAll ? "Show top 8 transitions" : `Show all ${metrics.transitions.length} transitions`}
            aria-pressed={showAll}
          >
            {showAll ? <ArrowsIn size={14} /> : <ArrowsOut size={14} />}
          </button>
        ) : null}
      </div>

      {metrics.mapFloorClicks.length > 0 ? (
        <div className="room-targets-strip">
          {metrics.mapFloorClicks.map((floor) => (
            <span key={floor.floorId} className="analytics-pill mono">
              {floor.floorId}: {floor.total}
              {floor.locked > 0 ? ` (${floor.locked} locked)` : ""}
            </span>
          ))}
        </div>
      ) : null}

      {metrics.sceneDwells.length > 0 ? (
        <div className="matrix-detail-bar mono">
          <span className="matrix-detail-name">체류 시간 (±SD)</span>
          {metrics.sceneDwells.map((d) => (
            <span key={d.scene}>
              {d.scene} {d.avgDwellSec}s (±{d.sdDwellSec}s)
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}

interface BoxPlotRow {
  id: string
  label: string
  stats: BoxPlotStats
}

function HorizontalBoxPlot({
  title,
  rows,
  unit,
  color,
  formatVal,
}: {
  title?: string
  rows: readonly BoxPlotRow[]
  unit: string
  color: string
  formatVal: (v: number) => string
}) {
  if (rows.length === 0) {
    return (
      <div className="boxplot-empty">
        {title ? <div className="boxplot-subtitle">{title}</div> : null}
        <span className="chart-slot-sub">No data</span>
      </div>
    )
  }

  const maxVal = Math.max(1, ...rows.map((r) => r.stats.max)) * 1.1
  const width = 460
  const rowH = 26
  const padL = 96
  const padR = 76
  const padT = 10
  const padB = 22
  const plotW = width - padL - padR
  const height = padT + rows.length * rowH + padB
  const toX = (v: number) => padL + Math.min(1, Math.max(0, v / maxVal)) * plotW
  const ticks = [0, maxVal / 2, maxVal]

  return (
    <div className="boxplot-card">
      {title ? <div className="boxplot-subtitle">{title}</div> : null}
      <svg className="boxplot-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title ?? "Box plot"}>
        {ticks.map((t, idx) => {
          const x = toX(t)
          return (
            <g key={`t-${idx}`}>
              <line x1={x} y1={padT} x2={x} y2={height - padB} stroke="#e2e8f0" strokeDasharray="2 2" />
              <text x={x} y={height - 6} textAnchor="middle" className="matrix-tick-label mono">
                {formatVal(t)}
              </text>
            </g>
          )
        })}

        {rows.map((row, idx) => {
          const cy = padT + idx * rowH + rowH / 2
          const boxH = 12
          const xMin = toX(row.stats.min)
          const xQ1 = toX(row.stats.q1)
          const xMed = toX(row.stats.median)
          const xQ3 = toX(row.stats.q3)
          const xMax = toX(row.stats.max)
          const xMean = toX(row.stats.mean)
          const boxW = Math.max(2, xQ3 - xQ1)
          const tip = `${row.label} (n=${row.stats.count}) | min ${formatVal(row.stats.min)}, Q1 ${formatVal(row.stats.q1)}, med ${formatVal(row.stats.median)}, Q3 ${formatVal(row.stats.q3)}, max ${formatVal(row.stats.max)}, mean ${formatVal(row.stats.mean)}${unit}`

          return (
            <g key={row.id} className="boxplot-row">
              <title>{tip}</title>
              <text
                x={padL - 8}
                y={cy}
                textAnchor="end"
                dominantBaseline="middle"
                className="boxplot-row-label mono"
              >
                {row.label}
              </text>

              {/* Whisker line */}
              <line x1={xMin} y1={cy} x2={xMax} y2={cy} stroke="#64748b" strokeWidth={1.3} />
              <line x1={xMin} y1={cy - 4} x2={xMin} y2={cy + 4} stroke="#64748b" strokeWidth={1.3} />
              <line x1={xMax} y1={cy - 4} x2={xMax} y2={cy + 4} stroke="#64748b" strokeWidth={1.3} />

              {/* IQR box */}
              <rect
                x={xQ1}
                y={cy - boxH / 2}
                width={boxW}
                height={boxH}
                rx={2}
                fill={color}
                fillOpacity={0.35}
                stroke={color}
                strokeWidth={1.4}
              />

              {/* Median line */}
              <line x1={xMed} y1={cy - boxH / 2} x2={xMed} y2={cy + boxH / 2} stroke="#0f172a" strokeWidth={2} />

              {/* Mean dot */}
              <circle cx={xMean} cy={cy} r={2.3} fill="#0f172a" />

              <text
                x={width - padR + 8}
                y={cy}
                textAnchor="start"
                dominantBaseline="middle"
                className="boxplot-stat-label mono"
              >
                med {formatVal(row.stats.median)}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export function FunnelBoxPlotChart({ items }: { items: readonly FunnelBoxPlotItem[] }) {
  if (items.length === 0) {
    return (
      <div className="chart-slot">
        <span className="chart-slot-title">No funnel timing data yet</span>
        <span className="chart-slot-sub">Session elapsed time box plots per funnel checkpoint appear here.</span>
      </div>
    )
  }

  return (
    <div className="analytics-stack">
      <div className="chart-legend-inline">
        <span>Box: Q1–Q3</span>
        <span>세로선: 중앙값(Median)</span>
        <span>점: 평균(Mean)</span>
        <span>수염: Min–Max</span>
      </div>
      <HorizontalBoxPlot
        rows={items.map((item) => ({ id: item.id, label: item.label, stats: item.stats }))}
        unit=""
        color="#84cc16"
        formatVal={(v) => formatDuration(Math.round(v))}
      />
    </div>
  )
}

export type PuzzleBoxPlotMetric = "clearSec" | "moves" | "undos" | "restarts"

const PUZZLE_BOXPLOT_CONFIG: Record<
  PuzzleBoxPlotMetric,
  { color: string; formatVal: (v: number) => string; emptySub: string }
> = {
  clearSec: {
    color: "#84cc16",
    formatVal: (v) => formatDuration(Math.round(v)),
    emptySub: "Per-puzzle clear time box plot appears here.",
  },
  moves: {
    color: "#0ea5e9",
    formatVal: (v) => `${Math.round(v)}`,
    emptySub: "Per-puzzle total moves box plot appears here.",
  },
  undos: {
    color: "#f59e0b",
    formatVal: (v) => `${Number(v.toFixed(1))}`,
    emptySub: "Per-puzzle undo count box plot appears here.",
  },
  restarts: {
    color: "#ef4444",
    formatVal: (v) => `${Number(v.toFixed(1))}`,
    emptySub: "Per-puzzle restart count box plot appears here.",
  },
}

export function PuzzleSingleBoxPlotChart({
  items,
  metric,
}: {
  items: readonly PuzzleBoxPlotItem[]
  metric: PuzzleBoxPlotMetric
}) {
  const cfg = PUZZLE_BOXPLOT_CONFIG[metric]
  const rows: BoxPlotRow[] = items.flatMap((p) => {
    const stats = p[metric]
    return stats ? [{ id: p.puzzleId, label: p.puzzleId.replace(/_/g, " "), stats }] : []
  })

  if (rows.length === 0) {
    return (
      <div className="chart-slot">
        <span className="chart-slot-title">No puzzle distribution data yet</span>
        <span className="chart-slot-sub">{cfg.emptySub}</span>
      </div>
    )
  }

  return (
    <div className="analytics-stack">
      <div className="chart-legend-inline">
        <span>Box: Q1–Q3</span>
        <span>세로선: 중앙값(Median)</span>
        <span>점: 평균(Mean)</span>
        <span>수염: Min–Max</span>
      </div>
      <HorizontalBoxPlot rows={rows} unit="" color={cfg.color} formatVal={cfg.formatVal} />
    </div>
  )
}

export function PuzzleBoxPlotsChart({ items }: { items: readonly PuzzleBoxPlotItem[] }) {
  if (items.length === 0) {
    return (
      <div className="chart-slot">
        <span className="chart-slot-title">No puzzle distribution data yet</span>
        <span className="chart-slot-sub">Per-puzzle clear time, moves, undo, and restart box plots appear here.</span>
      </div>
    )
  }

  const toRows = (pick: (p: PuzzleBoxPlotItem) => BoxPlotStats | null): BoxPlotRow[] =>
    items.flatMap((p) => {
      const stats = pick(p)
      return stats ? [{ id: p.puzzleId, label: p.puzzleId.replace(/_/g, " "), stats }] : []
    })

  return (
    <div className="analytics-stack">
      <div className="chart-legend-inline">
        <span>Box: Q1–Q3</span>
        <span>세로선: 중앙값(Median)</span>
        <span>점: 평균(Mean)</span>
        <span>수염: Min–Max</span>
      </div>
      <div className="boxplot-grid">
        <HorizontalBoxPlot
          title="클리어 시간 (Clear Time)"
          rows={toRows((p) => p.clearSec)}
          unit=""
          color="#84cc16"
          formatVal={(v) => formatDuration(Math.round(v))}
        />
        <HorizontalBoxPlot
          title="총 조작 횟수 (Moves)"
          rows={toRows((p) => p.moves)}
          unit=""
          color="#0ea5e9"
          formatVal={(v) => `${Math.round(v)}`}
        />
        <HorizontalBoxPlot
          title="되돌리기 횟수 (Undos)"
          rows={toRows((p) => p.undos)}
          unit=""
          color="#f59e0b"
          formatVal={(v) => `${Number(v.toFixed(1))}`}
        />
        <HorizontalBoxPlot
          title="재시작 횟수 (Restarts)"
          rows={toRows((p) => p.restarts)}
          unit=""
          color="#ef4444"
          formatVal={(v) => `${Number(v.toFixed(1))}`}
        />
      </div>
    </div>
  )
}

export function ReentryNoiseChart({ metrics }: { metrics: ReentryNoiseMetrics }) {
  if (metrics.totalStarts === 0) {
    return (
      <div className="chart-slot">
        <span className="chart-slot-title">No puzzle entry data yet</span>
        <span className="chart-slot-sub">
          Short accidental re-entries (&le;5s &amp; &le;1 move) are excluded from puzzle metrics and tracked here.
        </span>
      </div>
    )
  }

  return (
    <div className="analytics-stack">
      <div className="analytics-meta-row analytics-meta-between">
        <div className="analytics-meta-row">
          <span className="analytics-pill">
            제외된 노이즈{" "}
            <strong className="mono">
              {metrics.totalNoiseAbandons}/{metrics.totalStarts} ({metrics.noiseRate}%)
            </strong>
          </span>
          <span className="analytics-pill">
            기클리어 재진입{" "}
            <strong className="mono">
              {metrics.clearedReentries}회 ({metrics.avgReentriesPerSession}/세션)
            </strong>
          </span>
          <span className="analytics-pill">
            진짜 포기 / 미완료{" "}
            <strong className="mono text-danger">
              {metrics.trueAbandons} / {metrics.unfinishedDropouts}
            </strong>
          </span>
        </div>
        <div className="chart-legend-inline">
          <span className="legend-chip legend-chip-amber">기클리어 즉시이탈 (&le;5s·&le;1수)</span>
          <span className="legend-chip legend-chip-slate">미클리어 오클릭 (&le;5s·&le;1수)</span>
          <span className="legend-chip legend-chip-danger">진짜 포기 / 미완료</span>
        </div>
      </div>

      <div className="reentry-bars">
        {metrics.rows.map((row) => {
          const total = Math.max(1, row.totalStarts)
          const pClearedNoise = (row.shortClearedNoise / total) * 100
          const pNewNoise = (row.shortNewNoise / total) * 100
          const pTrueAbandon = ((row.trueAbandons + row.unfinishedDropouts) / total) * 100
          return (
            <div key={row.puzzleId} className="reentry-row">
              <div className="reentry-label mono">
                <strong>{row.puzzleId}</strong>
                <span className="reentry-room">{row.roomId}</span>
              </div>
              <div className="reentry-track" title={`총 진입 ${row.totalStarts} / 유효 모수 ${row.validAttempts}`}>
                {pClearedNoise > 0 ? (
                  <div className="reentry-seg seg-amber" style={{ width: `${pClearedNoise}%` }} />
                ) : null}
                {pNewNoise > 0 ? (
                  <div className="reentry-seg seg-slate" style={{ width: `${pNewNoise}%` }} />
                ) : null}
                {pTrueAbandon > 0 ? (
                  <div className="reentry-seg seg-danger" style={{ width: `${pTrueAbandon}%` }} />
                ) : null}
              </div>
              <div className="reentry-stat mono">
                <span className={row.noiseRate >= 15 ? "text-warn" : ""}>노이즈 {row.noiseRate}%</span>
                <span>재진입 {row.clearedReentries}</span>
                <span className={row.trueAbandons + row.unfinishedDropouts > 0 ? "text-danger" : ""}>
                  이탈 {row.trueAbandons + row.unfinishedDropouts}
                </span>
              </div>
            </div>
          )
        })}
      </div>

      <div className="analytics-table-wrap">
        <table className="analytics-table mono">
          <thead>
            <tr>
              <th>퍼즐</th>
              <th>총 진입</th>
              <th>유효 모수</th>
              <th>기클리어 노이즈</th>
              <th>미클리어 노이즈</th>
              <th>노이즈율</th>
              <th>총 재진입</th>
              <th>진짜 포기</th>
              <th>미완료</th>
            </tr>
          </thead>
          <tbody>
            {metrics.rows.map((row) => (
              <tr key={row.puzzleId}>
                <td>{row.puzzleId}</td>
                <td>{row.totalStarts}</td>
                <td>{row.validAttempts}</td>
                <td>{row.shortClearedNoise}</td>
                <td>{row.shortNewNoise}</td>
                <td className={row.noiseRate >= 15 ? "text-warn" : ""}>{row.noiseRate}%</td>
                <td>{row.clearedReentries}</td>
                <td className={row.trueAbandons > 0 ? "text-danger" : ""}>{row.trueAbandons}</td>
                <td className={row.unfinishedDropouts > 0 ? "text-danger" : ""}>{row.unfinishedDropouts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
