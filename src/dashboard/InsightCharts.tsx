import { EyeSlash, Warning } from "@phosphor-icons/react"
import { useEffect, useState } from "react"
import type { SessionId } from "../api/schemas"
import type {
  BoxPlotStats,
  DropoffAutopsyMetrics,
  ProgressionSplitMetrics,
  PuzzleDetailItem,
  PuzzleDetailSummary,
} from "./analytics"

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.round(seconds % 60)
  return mins > 0 ? `${mins}m ${String(secs).padStart(2, "0")}s` : `${secs}s`
}

function MiniSingleBoxPlot({
  label,
  stats,
  color,
  formatVal,
}: {
  label: string
  stats: BoxPlotStats | null
  color: string
  formatVal: (v: number) => string
}) {
  if (!stats) {
    return (
      <div className="mini-box-row">
        <span className="mini-box-label">{label}</span>
        <span className="mini-box-empty mono">—</span>
      </div>
    )
  }

  const maxV = Math.max(stats.max, 1)
  const pct = (v: number) => Math.max(0, Math.min(100, (v / maxV) * 100))

  return (
    <div className="mini-box-row">
      <div className="mini-box-head">
        <span className="mini-box-label">{label}</span>
        <span className="mini-box-nums mono">
          med <strong>{formatVal(stats.median)}</strong> · mean {formatVal(stats.mean)} · Q1–Q3{" "}
          {formatVal(stats.q1)}–{formatVal(stats.q3)} · max {formatVal(stats.max)}
        </span>
      </div>
      <div className="mini-box-track">
        <div
          className="mini-box-whisker"
          style={{ left: `${pct(stats.min)}%`, width: `${Math.max(1, pct(stats.max) - pct(stats.min))}%` }}
        />
        <div
          className="mini-box-iqr"
          style={{
            left: `${pct(stats.q1)}%`,
            width: `${Math.max(2, pct(stats.q3) - pct(stats.q1))}%`,
            borderColor: color,
            background: `${color}30`,
          }}
        />
        <div className="mini-box-median" style={{ left: `${pct(stats.median)}%`, background: color }} />
        <div className="mini-box-mean" style={{ left: `${pct(stats.mean)}%`, borderColor: color }} />
      </div>
    </div>
  )
}

export function PuzzleDetailPanel({ summary }: { summary: PuzzleDetailSummary }) {
  const [selectedId, setSelectedId] = useState<string>(() => {
    const biggest = [...summary.puzzles].sort((a, b) => b.playtimeSharePct - a.playtimeSharePct)[0]
    return biggest?.puzzleId ?? summary.puzzles[0]?.puzzleId ?? ""
  })

  useEffect(() => {
    if (summary.puzzles.length === 0) return
    if (!summary.puzzles.some((p) => p.puzzleId === selectedId)) {
      const biggest = [...summary.puzzles].sort((a, b) => b.playtimeSharePct - a.playtimeSharePct)[0]
      setSelectedId(biggest?.puzzleId ?? summary.puzzles[0]?.puzzleId ?? "")
    }
  }, [summary.puzzles, selectedId])

  if (summary.puzzles.length === 0) {
    return (
      <div className="chart-slot">
        <span className="chart-slot-title">No puzzle telemetry yet</span>
        <span className="chart-slot-sub">Select a version with puzzle runs to inspect per-puzzle deep analytics.</span>
      </div>
    )
  }

  const firstPuzzle = summary.puzzles[0]
  if (!firstPuzzle) return null
  const active: PuzzleDetailItem =
    summary.puzzles.find((p) => p.puzzleId === selectedId) ?? firstPuzzle

  const maxPieceActivity = Math.max(
    1,
    ...active.pieces.map((p) => p.placements + p.tool1stInvalids + p.tool2ndInvalids),
  )

  const patternBadgeClass =
    active.cognitivePattern === "high_friction"
      ? "badge-danger"
      : active.cognitivePattern === "learning_barrier" || active.cognitivePattern === "brute_force"
        ? "badge-warn"
        : "badge-ok"

  return (
    <div className="analytics-stack">
      {/* Top: Time Share Pareto Bar + Difficulty Cliff Overview (clickable to toggle puzzle) */}
      <div className="puzzle-share-strip">
        <div className="puzzle-share-header">
          <span className="section-mini-title">
            퍼즐별 시간 점유율 &amp; 난이도 절벽 (총 {formatDuration(summary.totalPuzzlePlaytimeSec)} · &le;5s&amp;&le;1수 노이즈 제외)
          </span>
          <span className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
            클릭하여 단일 퍼즐 상세 전환
          </span>
        </div>
        <div className="puzzle-toggle-grid" role="tablist" aria-label="Puzzle selector">
          {summary.puzzles.map((p) => {
            const isSelected = p.puzzleId === active.puzzleId
            const isCliff = p.cliffMultiplier !== null && p.cliffMultiplier >= 2.0
            const hasDropouts = p.unfinishedDropouts > 0 || p.trueAbandons >= 3
            return (
              <button
                key={p.puzzleId}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`puzzle-toggle-pill${isSelected ? " is-selected" : ""}${hasDropouts ? " has-alert" : ""}`}
                onClick={() => setSelectedId(p.puzzleId)}
              >
                <div className="puzzle-pill-top mono">
                  <strong>{p.puzzleId}</strong>
                  <span className="puzzle-pill-share">{p.playtimeSharePct}%</span>
                </div>
                <div className="puzzle-pill-bar">
                  <div
                    className={`puzzle-pill-fill${hasDropouts ? " fill-danger" : isCliff ? " fill-warn" : ""}`}
                    style={{ width: `${Math.min(100, Math.max(4, p.playtimeSharePct * 2.2))}%` }}
                  />
                </div>
                <div className="puzzle-pill-sub mono">
                  <span>{p.clearSec ? formatDuration(p.clearSec.median) : "—"}</span>
                  {isCliff ? <span className="pill-cliff">&Delta;{p.cliffMultiplier}x</span> : null}
                  {p.unfinishedDropouts > 0 ? (
                    <span className="pill-drop">이탈 {p.unfinishedDropouts}</span>
                  ) : null}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Selected Single Puzzle Deep Detail */}
      <div className="puzzle-detail-shell">
        <div className="puzzle-detail-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className="puzzle-detail-title mono">{active.puzzleId}</span>
            <span className="badge">{active.roomId}</span>
            <span className={`badge ${patternBadgeClass}`}>{active.cognitiveLabel}</span>
            {active.cliffMultiplier !== null && active.cliffMultiplier >= 2.0 ? (
              <span className="badge badge-danger mono">
                <Warning size={12} /> 직전 대비 {active.cliffMultiplier}x 급등
              </span>
            ) : null}
          </div>
          <div className="analytics-meta-row">
            <span className="analytics-pill">
              시간 점유 <strong className="mono">{active.playtimeSharePct}%</strong> (
              {formatDuration(active.totalPlaytimeSec)})
            </span>
            <span className="analytics-pill">
              세션 클리어{" "}
              <strong className="mono">
                {active.clearedSessions}/{active.enteredSessions}
              </strong>{" "}
              (1트 {active.firstTryClearRate}%)
            </span>
            <span className="analytics-pill">
              진짜 포기 / 미완료{" "}
              <strong className={`mono${active.trueAbandons + active.unfinishedDropouts > 0 ? " text-danger" : ""}`}>
                {active.trueAbandons} / {active.unfinishedDropouts}
              </strong>
            </span>
          </div>
        </div>

        <div className="puzzle-detail-two-col">
          {/* Left: 4 Distribution Box Plots + Cognitive Load */}
          <div className="puzzle-detail-card">
            <div className="section-mini-title">분포 요약 (노이즈 제외 모수 n={active.validAttempts})</div>
            <div className="mini-box-list">
              <MiniSingleBoxPlot
                label="Clear Time"
                stats={active.clearSec}
                color="#84cc16"
                formatVal={(v) => formatDuration(Math.round(v))}
              />
              <MiniSingleBoxPlot
                label="Moves"
                stats={active.moves}
                color="#0ea5e9"
                formatVal={(v) => `${Math.round(v)}`}
              />
              <MiniSingleBoxPlot
                label="Undos"
                stats={active.undos}
                color="#f59e0b"
                formatVal={(v) => `${Number(v.toFixed(1))}`}
              />
              <MiniSingleBoxPlot
                label="Restarts"
                stats={active.restarts}
                color="#ef4444"
                formatVal={(v) => `${Number(v.toFixed(1))}`}
              />
            </div>

            <div className="cognitive-box">
              <div className="section-mini-title">인지 부하 진단 (첫 수 망설임 vs 브루트포스)</div>
              <div className="cognitive-metrics mono">
                <div className="cog-stat">
                  <span className="cog-label">1st Move 대기</span>
                  <strong className={(active.firstThinkMed ?? 0) >= 8.5 ? "text-warn" : ""}>
                    {active.firstThinkMed !== null ? `${active.firstThinkMed}s` : "—"}
                  </strong>
                  <span className="cog-base">전체 기준 {summary.baselineFirstThinkMed}s</span>
                </div>
                <div className="cog-stat">
                  <span className="cog-label">후속 사고시간</span>
                  <strong>{active.avgThinkMed !== null ? `${active.avgThinkMed}s` : "—"}</strong>
                  <span className="cog-base">전체 기준 {summary.baselineAvgThinkMed}s</span>
                </div>
                <div className="cog-stat">
                  <span className="cog-label">평균 이동 / Undo=0</span>
                  <strong>
                    {active.avgMoves}수 / {active.undoZeroRate}%
                  </strong>
                  <span className="cog-base">오조작 {active.toolMisopsTotal}회</span>
                </div>
              </div>
              <p className="cognitive-note">{active.cognitiveNote}</p>
            </div>
          </div>

          {/* Right: Piece Friction Breakdown */}
          <div className="puzzle-detail-card">
            <div className="section-mini-title">조각별 마찰 분석 (Piece Friction Breakdown)</div>
            {active.pieces.length === 0 ? (
              <div className="boxplot-empty mono">조각 입력 로그 없음</div>
            ) : (
              <div className="piece-friction-list">
                {active.pieces.map((piece) => {
                  const totalInvalids = piece.tool1stInvalids + piece.tool2ndInvalids
                  const barPct = Math.round(
                    ((piece.placements + totalInvalids) / maxPieceActivity) * 100,
                  )
                  const invPct =
                    piece.placements + totalInvalids > 0
                      ? Math.round((totalInvalids / (piece.placements + totalInvalids)) * 100)
                      : 0
                  return (
                    <div key={piece.pieceId} className="piece-friction-row">
                      <div className="piece-friction-top mono">
                        <strong className="piece-name">{piece.pieceId}</strong>
                        <span className="piece-meta">
                          배치 {piece.placements} · 사고 {piece.avgThinkSec}s
                          {totalInvalids > 0 ? (
                            <span className="text-danger">
                              {" "}
                              · 오조작 {totalInvalids} ({piece.invalidRate}%)
                            </span>
                          ) : null}
                        </span>
                      </div>
                      <div className="piece-friction-track">
                        <div
                          className="piece-friction-fill"
                          style={{ width: `${Math.max(4, barPct)}%` }}
                        >
                          {invPct > 0 ? (
                            <div className="piece-friction-invalid" style={{ width: `${invPct}%` }} />
                          ) : null}
                        </div>
                      </div>
                      {piece.tool1stPicks > 0 || totalInvalids > 0 ? (
                        <div className="piece-tool-sub mono">
                          1차선택 {piece.tool1stPicks} · 1차무효 {piece.tool1stInvalids} · 2차성공{" "}
                          {piece.tool2ndValid} · 2차무효 {piece.tool2ndInvalids}
                        </div>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export function DropoffAutopsyPanel({
  metrics,
  onExcludeSession,
}: {
  metrics: DropoffAutopsyMetrics
  onExcludeSession?: (sessionId: SessionId) => void
}) {
  if (metrics.totalSessions === 0) {
    return (
      <div className="chart-slot">
        <span className="chart-slot-title">No session telemetry yet</span>
        <span className="chart-slot-sub">Incomplete sessions and their final 10s behaviors will appear here.</span>
      </div>
    )
  }

  return (
    <div className="analytics-stack">
      <div className="analytics-meta-row analytics-meta-between">
        <div className="analytics-meta-row">
          <span className="analytics-pill">
            미완주 세션{" "}
            <strong className={`mono${metrics.dropoutCount > 0 ? " text-danger" : " text-ok"}`}>
              {metrics.dropoutCount}/{metrics.totalSessions} ({metrics.dropoutRate}%)
            </strong>
          </span>
          <span className="analytics-pill">
            데모 완주 <strong className="mono text-ok">{metrics.completerCount}명</strong>
          </span>
        </div>
        <div className="analytics-meta-row">
          {metrics.byCause.map((item) => (
            <span key={item.cause} className="badge mono">
              {item.label} {item.count}
            </span>
          ))}
        </div>
      </div>

      {metrics.dropouts.length === 0 ? (
        <div className="boxplot-empty mono">모든 활성 세션이 Demo End까지 완주했습니다.</div>
      ) : (
        <div className="autopsy-list">
          {metrics.dropouts.map((d) => {
            const badgeClass =
              d.cause === "mid_puzzle_stuck"
                ? "badge-danger"
                : d.cause === "post_clear_exhaustion" || d.cause === "locked_door_or_map"
                  ? "badge-warn"
                  : ""
            return (
              <div key={d.sessionId} className="autopsy-card">
                <div className="autopsy-head">
                  <div className="autopsy-id-wrap">
                    <strong className="mono">{d.sessionId.slice(0, 12)}</strong>
                    {d.clientId ? <span className="autopsy-client mono">PC {d.clientId}</span> : null}
                    <span className={`badge ${badgeClass}`}>{d.causeLabel}</span>
                  </div>
                  <div className="autopsy-metrics mono">
                    <span>클리어 {d.clearedCount}개</span>
                    <span>체류 {formatDuration(d.durationSec)}</span>
                    <span>마지막 {d.lastPuzzleId ?? d.lastScene}</span>
                    {onExcludeSession ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        title="Exclude this session"
                        onClick={() => onExcludeSession(d.sessionId as SessionId)}
                      >
                        <EyeSlash size={13} />
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="autopsy-body">
                  <span className="autopsy-10s-label">종료 직전 10초:</span>
                  <span className="autopsy-10s-text mono">{d.last10sSummary}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function ProgressionSplitPanel({ metrics }: { metrics: ProgressionSplitMetrics }) {
  if (metrics.totalSessions === 0) {
    return (
      <div className="chart-slot">
        <span className="chart-slot-title">No progression data yet</span>
        <span className="chart-slot-sub">Puzzle order and post-unlock retention patterns appear here.</span>
      </div>
    )
  }

  const maxBucket = Math.max(1, ...metrics.latencyBuckets.map((b) => b.count))

  return (
    <div className="analytics-stack">
      <div className="analytics-meta-row">
        <span className="analytics-pill">
          튜토리얼(vs_100) 스킵{" "}
          <strong className={`mono${metrics.tutorialSkipRate >= 15 ? " text-warn" : ""}`}>
            {metrics.tutorialSkipCount}/{metrics.totalSessions} ({metrics.tutorialSkipRate}%)
          </strong>
        </span>
        <span className="analytics-pill">
          즉시 해금(&lt;30s) vs 추가 플레이{" "}
          <strong className="mono">
            {metrics.immediateUnlockCount}명 / {metrics.extendedPlayCount}명
          </strong>
        </span>
        <span className="analytics-pill">
          해금 경로{" "}
          <strong className="mono">
            화랑 문 {metrics.unlockChannels.galleryDoor} · 맵 {metrics.unlockChannels.mapScreen}
          </strong>
        </span>
        <span className="analytics-pill">
          엔딩 후 계속 풀기{" "}
          <strong className="mono text-ok">
            {metrics.postDemoContinueCount}/{metrics.demoEndCount} ({metrics.postDemoContinueRate}%)
          </strong>
        </span>
      </div>

      <div className="puzzle-detail-two-col">
        {/* Left: Post-Unlock Bimodal Latency Histogram + PC Cohort Split */}
        <div className="puzzle-detail-card">
          <div className="section-mini-title">
            2층 해금 준비 &rarr; 실제 해금 지연 분포 (추가 클리어 평균 +{metrics.avgExtraClearsWhenExtended}개)
          </div>
          <div className="split-bucket-list">
            {metrics.latencyBuckets.map((b) => (
              <div key={b.id} className="split-bucket-row">
                <span className="split-bucket-label">{b.label}</span>
                <div className="reentry-track">
                  <div
                    className={`reentry-seg ${b.id === "lt30s" ? "seg-accent" : b.id === "gt10m" ? "seg-ok" : "seg-amber"}`}
                    style={{ width: `${Math.round((b.count / maxBucket) * 100)}%` }}
                  />
                </div>
                <span className="split-bucket-val mono">
                  <strong>{b.count}명</strong>
                  {b.count > 0 && b.avgExtraClears > 0 ? ` (+${b.avgExtraClears}개)` : ""}
                </span>
              </div>
            ))}
          </div>

          {metrics.clientSplits.length > 0 ? (
            <div className="analytics-table-wrap" style={{ marginTop: 6 }}>
              <div className="section-mini-title">PC(client_id)별 해금 양극화 비교</div>
              <table className="analytics-table mono">
                <thead>
                  <tr>
                    <th>PC</th>
                    <th>세션</th>
                    <th>완주</th>
                    <th>즉시해금</th>
                    <th>추가정복</th>
                    <th>평균클리어</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.clientSplits.map((c) => (
                    <tr key={c.clientId}>
                      <td>{c.clientId}</td>
                      <td>{c.sessions}</td>
                      <td>{c.demoEndCount}</td>
                      <td>{c.immediateUnlockCount}</td>
                      <td>{c.extendedPlayCount}</td>
                      <td>{c.avgClearedPuzzles}개</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>

        {/* Right: Actual Progression Order & First Puzzle Picks */}
        <div className="puzzle-detail-card">
          <div className="section-mini-title">실제 퍼즐 진입 평균 순번 (Progression Order)</div>
          <div className="analytics-meta-row" style={{ marginBottom: 4 }}>
            {metrics.firstPuzzlePicks.slice(0, 4).map((fp) => (
              <span key={fp.puzzleId} className="badge mono">
                1st: {fp.puzzleId} ({fp.count}명 · {fp.pct}%)
              </span>
            ))}
          </div>
          <div className="analytics-table-wrap">
            <table className="analytics-table mono">
              <thead>
                <tr>
                  <th>평균 순번</th>
                  <th>퍼즐</th>
                  <th>방</th>
                  <th>진입 세션</th>
                  <th>첫 진입</th>
                </tr>
              </thead>
              <tbody>
                {metrics.orderRows.map((row) => (
                  <tr key={row.puzzleId}>
                    <td>#{row.avgRank}</td>
                    <td>{row.puzzleId}</td>
                    <td>{row.roomId}</td>
                    <td>{row.enteredCount}</td>
                    <td>{row.firstPickCount > 0 ? `${row.firstPickCount}명` : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
