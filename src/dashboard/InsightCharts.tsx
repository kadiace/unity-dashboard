import { ArrowCounterClockwise, Check, Copy, EyeSlash, Funnel, Warning, X } from "@phosphor-icons/react"
import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import type { LogRecord, ProjectId, SessionId } from "../api/schemas"
import type {
  BoxPlotStats,
  DropoffAutopsyMetrics,
  ErrorLogEntry,
  PlayerArchetypeMetrics,
  PlayerArchetypePoint,
  ProgressionSplitMetrics,
  PuzzleDetailItem,
  PuzzleDetailSummary,
  TelemetryHealthMetrics,
  ToolCausalityMetrics,
  ToolCausalityRow,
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

type GimmickTab = "all" | "silex" | "talio" | "mirror"

function renderCausalityTable(rows: readonly ToolCausalityRow[], showToolBadge: boolean) {
  if (rows.length === 0) {
    return <div className="boxplot-empty mono">해당 도구 오조작/사용 데이터 없음</div>
  }
  return (
    <div className="analytics-table-wrap">
      <table className="analytics-table mono">
        <thead>
          <tr>
            {showToolBadge ? <th>도구</th> : null}
            <th>퍼즐</th>
            <th>1단계 선택 조각</th>
            <th>1차 선택</th>
            <th>2차 성공</th>
            <th>동일 조각 재클릭</th>
            <th>타 영역/조각 무효</th>
            <th>1차 무효</th>
            <th>취소</th>
            <th>실패율</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const totalFail = r.invalid1st + r.samePieceInvalid2nd + r.otherInvalid2nd
            return (
              <tr key={`${r.tool}-${r.puzzleId}-${r.firstPiece}`}>
                {showToolBadge ? (
                  <td>
                    <span className={`badge ${r.tool === "silex" ? "badge-warn" : "badge-ok"}`}>
                      {r.tool === "silex" ? "Silex" : "Talio"}
                    </span>
                  </td>
                ) : null}
                <td>{r.puzzleId}</td>
                <td>
                  <strong>{r.firstPiece}</strong>
                </td>
                <td>{r.picks1st}</td>
                <td className="text-ok">{r.valid2nd}</td>
                <td className={r.samePieceInvalid2nd > 0 ? "text-danger" : ""}>{r.samePieceInvalid2nd}</td>
                <td className={r.otherInvalid2nd > 0 ? "text-danger" : ""}>{r.otherInvalid2nd}</td>
                <td className={r.invalid1st > 0 ? "text-warn" : ""}>{r.invalid1st}</td>
                <td>{r.cancels}</td>
                <td className={totalFail > 0 && r.failRate >= 50 ? "text-danger" : ""}>{r.failRate}%</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function ToolCausalityPanel({ metrics }: { metrics: ToolCausalityMetrics }) {
  const [tab, setTab] = useState<GimmickTab>("all")

  const hasAny =
    metrics.silexRows.length > 0 ||
    metrics.talioRows.length > 0 ||
    metrics.mirrorRows.length > 0

  if (!hasAny) {
    return (
      <div className="chart-slot">
        <span className="chart-slot-title">No special gimmick telemetry yet</span>
        <span className="chart-slot-sub">Silex, Talio, and Mirror gimmick interactions will appear here.</span>
      </div>
    )
  }

  const visibleSummaries =
    tab === "all"
      ? metrics.toolSummaries
      : tab === "silex" || tab === "talio"
        ? metrics.toolSummaries.filter((s) => s.tool === tab)
        : []

  const visibleRows =
    tab === "all"
      ? [...metrics.silexRows, ...metrics.talioRows]
      : tab === "silex"
        ? metrics.silexRows
        : tab === "talio"
          ? metrics.talioRows
          : []

  return (
    <div className="analytics-stack">
      <div className="analytics-meta-row analytics-meta-between">
        <div className="gimmick-tab-bar" role="tablist" aria-label="Special gimmick filter">
          {(
            [
              ["all", "전체 기믹"],
              ["silex", `실렉스 Silex (${metrics.silexRows.length})`],
              ["talio", `탈리오 Talio (${metrics.talioRows.length})`],
              ["mirror", `거울 Mirror (${metrics.mirrorRows.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`btn btn-sm${tab === id ? " btn-primary" : ""}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="analytics-meta-row">
          {visibleSummaries
            .filter((s) => s.maxInvalidBurst >= 3)
            .slice(0, 4)
            .map((s) => (
              <span key={`${s.tool}-${s.puzzleId}`} className="badge badge-danger mono">
                <Warning size={12} /> {s.tool}:{s.puzzleId} 최대 {s.maxInvalidBurst}연속 오클릭
              </span>
            ))}
        </div>
      </div>

      {visibleSummaries.length > 0 ? (
        <div className="gimmick-summary-grid">
          {visibleSummaries.map((s) => (
            <div key={`${s.tool}-${s.puzzleId}`} className="gimmick-mini-card mono">
              <div className="gimmick-mini-top">
                <strong>
                  {s.tool === "silex" ? "Silex" : "Talio"} · {s.puzzleId}
                </strong>
                {s.maxInvalidBurst >= 3 ? (
                  <span className="text-danger">Burst {s.maxInvalidBurst}연속</span>
                ) : null}
              </div>
              <div className="gimmick-mini-nums">
                <span>성공 {s.validExecs}</span>
                <span className={s.totalInvalids > 0 ? "text-danger" : ""}>무효 {s.totalInvalids}</span>
                <span>취소 {s.cancels}</span>
                <span>소진클릭 {s.depleted}</span>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {tab !== "mirror" ? renderCausalityTable(visibleRows, tab === "all") : null}

      {(tab === "all" || tab === "mirror") && metrics.mirrorRows.length > 0 ? (
        <div className="puzzle-detail-card" style={{ marginTop: 4 }}>
          <div className="section-mini-title">거울(Mirror) 기믹 — 배치 비중 &amp; 브루트포스 지표</div>
          <div className="analytics-table-wrap">
            <table className="analytics-table mono">
              <thead>
                <tr>
                  <th>퍼즐</th>
                  <th>거울 배치</th>
                  <th>조각 배치</th>
                  <th>거울 비중</th>
                  <th>평균 수</th>
                  <th>평균 사고</th>
                  <th>Undo=0 비율</th>
                </tr>
              </thead>
              <tbody>
                {metrics.mirrorRows.map((m) => (
                  <tr key={m.puzzleId}>
                    <td>
                      <strong>{m.puzzleId}</strong>
                    </td>
                    <td>{m.mirrorPlaces}</td>
                    <td>{m.piecePlaces}</td>
                    <td>{m.mirrorSharePct}%</td>
                    <td>{m.avgMoves}수</td>
                    <td>{m.avgThinkSec}s</td>
                    <td className={m.undoZeroRate >= 80 && m.avgMoves >= 25 ? "text-warn" : ""}>
                      {m.undoZeroRate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  )
}

type ArchetypeAxisMode = "undo_restart" | "speed_misops"
type BrushActionMode = "filter" | "exclude"

const ARCHETYPE_COLORS: Record<PlayerArchetypePoint["archetype"], string> = {
  precision: "#22c55e",
  undo_explorer: "#3b82f6",
  restart_resetter: "#f59e0b",
  trial_struggler: "#ef4444",
}

export function PlayerArchetypeScatterPanel({
  metrics,
  brushFilteredIds,
  excludedCount,
  onSetBrushFilter,
  onExcludeSessions,
  onClearBrushFilter,
  onClearExcluded,
  onResetAllFilters,
}: {
  metrics: PlayerArchetypeMetrics
  brushFilteredIds: readonly SessionId[] | null
  excludedCount: number
  onSetBrushFilter: (ids: readonly SessionId[] | null) => void
  onExcludeSessions: (ids: readonly SessionId[]) => void
  onClearBrushFilter: () => void
  onClearExcluded: () => void
  onResetAllFilters: () => void
}) {
  const [axisMode, setAxisMode] = useState<ArchetypeAxisMode>("undo_restart")
  const [dragMode, setDragMode] = useState<BrushActionMode>("filter")
  const [inspectedId, setInspectedId] = useState<string | null>(null)
  const [dragBox, setDragBox] = useState<{
    startX: number
    startY: number
    curX: number
    curY: number
  } | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)

  if (metrics.points.length === 0) {
    return (
      <div className="chart-slot">
        <span className="chart-slot-title">No session archetype data yet</span>
        <span className="chart-slot-sub">Drag across points to filter or exclude matching sessions globally.</span>
      </div>
    )
  }

  const W = 560
  const H = 260
  const padL = 48
  const padR = 20
  const padT = 22
  const padB = 34
  const plotW = W - padL - padR
  const plotH = H - padT - padB

  const getX = (p: PlayerArchetypePoint) =>
    axisMode === "undo_restart" ? p.undos : p.avgSecPerClear
  const getY = (p: PlayerArchetypePoint) =>
    axisMode === "undo_restart" ? p.restarts : p.misops

  const maxX = Math.max(10, ...metrics.points.map(getX)) * 1.1
  const maxY = Math.max(5, ...metrics.points.map(getY)) * 1.15
  const medX = axisMode === "undo_restart" ? metrics.medianUndos : metrics.medianSecPerClear
  const medY = axisMode === "undo_restart" ? metrics.medianRestarts : metrics.medianMisops

  const toSvgX = (val: number) => padL + (val / maxX) * plotW
  const toSvgY = (val: number) => padT + plotH - (val / maxY) * plotH

  const filterSet = brushFilteredIds ? new Set<string>(brushFilteredIds) : null

  const positioned = metrics.points.map((p) => ({
    point: p,
    cx: toSvgX(getX(p)),
    cy: toSvgY(getY(p)),
  }))

  const clientToSvg = (e: ReactPointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current
    if (!svg) return { x: 0, y: 0 }
    const rect = svg.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * W
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * H
    return { x, y }
  }

  const boxRect = dragBox
    ? {
        x1: Math.min(dragBox.startX, dragBox.curX),
        x2: Math.max(dragBox.startX, dragBox.curX),
        y1: Math.min(dragBox.startY, dragBox.curY),
        y2: Math.max(dragBox.startY, dragBox.curY),
      }
    : null

  const liveCapturedIds: SessionId[] = boxRect
    ? positioned
        .filter((item) => item.cx >= boxRect.x1 && item.cx <= boxRect.x2 && item.cy >= boxRect.y1 && item.cy <= boxRect.y2)
        .map((item) => item.point.sessionId as SessionId)
    : []
  const liveCapturedSet = new Set<string>(liveCapturedIds)

  const handlePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return
    e.stopPropagation()
    const pos = clientToSvg(e)
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragBox({ startX: pos.x, startY: pos.y, curX: pos.x, curY: pos.y })
  }

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!dragBox) return
    e.stopPropagation()
    const pos = clientToSvg(e)
    setDragBox((prev) => (prev ? { ...prev, curX: pos.x, curY: pos.y } : null))
  }

  const handlePointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!dragBox) return
    e.stopPropagation()
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    const dx = Math.abs(dragBox.curX - dragBox.startX)
    const dy = Math.abs(dragBox.curY - dragBox.startY)
    const captured = liveCapturedIds
    setDragBox(null)

    if (dx < 6 && dy < 6) return
    if (captured.length === 0) return

    if (dragMode === "filter") {
      onSetBrushFilter(captured)
    } else {
      onExcludeSessions(captured)
    }
  }

  const counts = {
    precision: metrics.points.filter((p) => p.archetype === "precision").length,
    undo_explorer: metrics.points.filter((p) => p.archetype === "undo_explorer").length,
    restart_resetter: metrics.points.filter((p) => p.archetype === "restart_resetter").length,
    trial_struggler: metrics.points.filter((p) => p.archetype === "trial_struggler").length,
  }

  const inspected = inspectedId
    ? metrics.points.find((p) => p.sessionId === inspectedId) ?? null
    : null

  return (
    <div className="analytics-stack">
      <div className="analytics-meta-row analytics-meta-between">
        <div className="analytics-meta-row">
          <div className="gimmick-tab-bar">
            <button
              type="button"
              className={`btn btn-sm${axisMode === "undo_restart" ? " btn-primary" : ""}`}
              onClick={() => setAxisMode("undo_restart")}
            >
              Undo vs Restart
            </button>
            <button
              type="button"
              className={`btn btn-sm${axisMode === "speed_misops" ? " btn-primary" : ""}`}
              onClick={() => setAxisMode("speed_misops")}
            >
              클리어속도 vs 오조작
            </button>
          </div>

          <div className="gimmick-tab-bar">
            <button
              type="button"
              className={`btn btn-sm${dragMode === "filter" ? " btn-primary" : ""}`}
              onClick={() => setDragMode("filter")}
              title="드래그한 영역의 세션만 전체 대시보드에서 필터링"
            >
              <Funnel size={13} /> 드래그: 필터
            </button>
            <button
              type="button"
              className={`btn btn-sm${dragMode === "exclude" ? " btn-danger-soft" : ""}`}
              onClick={() => setDragMode("exclude")}
              title="드래그한 영역의 세션을 즉시 Exclude"
            >
              <EyeSlash size={13} /> 드래그: 제외
            </button>
          </div>
        </div>

        <div className="analytics-meta-row">
          {brushFilteredIds !== null ? (
            <>
              <span className="badge badge-ok mono">필터 적용중 {brushFilteredIds.length}명</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  onExcludeSessions(brushFilteredIds)
                  onClearBrushFilter()
                }}
                title="현재 필터링된 세션들을 Exclude로 넘기고 필터 해제"
              >
                <EyeSlash size={13} /> 선택 제외
              </button>
              <button type="button" className="btn btn-sm" onClick={onClearBrushFilter}>
                <X size={13} /> 필터 초기화
              </button>
            </>
          ) : null}
          {excludedCount > 0 ? (
            <button type="button" className="btn btn-sm" onClick={onClearExcluded}>
              제외 초기화 ({excludedCount})
            </button>
          ) : null}
          {brushFilteredIds !== null || excludedCount > 0 ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={onResetAllFilters}>
              <ArrowCounterClockwise size={13} /> 전체 초기화
            </button>
          ) : null}
        </div>
      </div>

      <div className="chart-legend-inline">
        <span className="legend-chip legend-chip-ok">정밀 추론형 ({counts.precision})</span>
        <span className="legend-chip legend-chip-accent">Undo 탐색형 ({counts.undo_explorer})</span>
        <span className="legend-chip legend-chip-amber">Restart 리셋형 ({counts.restart_resetter})</span>
        <span className="legend-chip legend-chip-danger">시행착오 고전형 ({counts.trial_struggler})</span>
        <span className="mono" style={{ marginLeft: "auto", fontSize: 10.5 }}>
          드래그로 즉시 {dragMode === "filter" ? "필터링" : "제외"} · 점 클릭으로 상세 확인
        </span>
      </div>

      <div className="archetype-svg-wrap">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="archetype-svg"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
        >
          <title>Player Archetype Scatter Plot</title>
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            fill="var(--bg-subtle)"
            stroke="var(--border-subtle)"
            rx={6}
          />

          <line
            x1={toSvgX(medX)}
            x2={toSvgX(medX)}
            y1={padT}
            y2={padT + plotH}
            stroke="var(--border-strong)"
            strokeDasharray="4 4"
          />
          <line
            x1={padL}
            x2={padL + plotW}
            y1={toSvgY(medY)}
            y2={toSvgY(medY)}
            stroke="var(--border-strong)"
            strokeDasharray="4 4"
          />

          <text x={padL + 8} y={padT + 13} className="matrix-quad-label">
            {axisMode === "undo_restart" ? "Restart 리셋형" : "고오조작·빠름"}
          </text>
          <text x={padL + plotW - 8} y={padT + 13} textAnchor="end" className="matrix-quad-label matrix-quad-danger">
            {axisMode === "undo_restart" ? "시행착오 고전형" : "고오조작·지연"}
          </text>
          <text x={padL + 8} y={padT + plotH - 6} className="matrix-quad-label">
            {axisMode === "undo_restart" ? "정밀 추론형" : "저오조작·빠름"}
          </text>
          <text x={padL + plotW - 8} y={padT + plotH - 6} textAnchor="end" className="matrix-quad-label">
            {axisMode === "undo_restart" ? "Undo 탐색형" : "저오조작·지연"}
          </text>

          {positioned.map(({ point, cx, cy }) => {
            const inFilter = filterSet === null || filterSet.has(point.sessionId)
            const inLiveDrag = dragBox !== null && liveCapturedSet.has(point.sessionId)
            const isInspected = inspectedId === point.sessionId
            const fill = ARCHETYPE_COLORS[point.archetype]
            const opacity = dragBox
              ? inLiveDrag
                ? 1
                : 0.25
              : inFilter
                ? 0.92
                : 0.2
            return (
              // biome-ignore lint/a11y/useSemanticElements: SVG scatter point group cannot use an HTML button element.
              <g
                key={point.sessionId}
                role="button"
                tabIndex={0}
                className="matrix-point"
                onClick={(ev) => {
                  ev.stopPropagation()
                  setInspectedId(point.sessionId)
                }}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter" || ev.key === " ") {
                    ev.preventDefault()
                    setInspectedId(point.sessionId)
                  }
                }}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={isInspected || inLiveDrag ? 7.5 : point.reachedDemoEnd ? 5.5 : 6}
                  fill={fill}
                  fillOpacity={opacity}
                  stroke={isInspected ? "var(--text-primary)" : point.reachedDemoEnd ? "#ffffff" : "#ef4444"}
                  strokeWidth={isInspected ? 2.2 : point.reachedDemoEnd ? 1.2 : 1.8}
                />
                {inLiveDrag || isInspected ? (
                  <text x={cx + 8} y={cy + 3} className="matrix-point-label mono">
                    {point.sessionId.slice(0, 6)}
                  </text>
                ) : null}
              </g>
            )
          })}

          {boxRect ? (
            <rect
              x={boxRect.x1}
              y={boxRect.y1}
              width={Math.max(1, boxRect.x2 - boxRect.x1)}
              height={Math.max(1, boxRect.y2 - boxRect.y1)}
              fill={dragMode === "filter" ? "rgba(59, 91, 219, 0.16)" : "rgba(220, 38, 38, 0.16)"}
              stroke={dragMode === "filter" ? "var(--accent)" : "var(--danger)"}
              strokeWidth={1.5}
              strokeDasharray="4 2"
            />
          ) : null}

          <text x={padL + plotW / 2} y={H - 8} textAnchor="middle" className="matrix-axis-label">
            {axisMode === "undo_restart"
              ? `총 Undo 횟수 (중앙값 ${medX}) →`
              : `클리어당 평균 시간 sec (중앙값 ${medX}s) →`}
          </text>
          <text
            x={14}
            y={padT + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${padT + plotH / 2})`}
            className="matrix-axis-label"
          >
            {axisMode === "undo_restart" ? `Restart (중앙 ${medY})` : `오조작 (중앙 ${medY})`}
          </text>
        </svg>
      </div>

      {inspected ? (
        <div className="matrix-detail-bar mono">
          <span className="matrix-detail-name">{inspected.sessionId.slice(0, 12)}</span>
          <span>PC {inspected.clientId}</span>
          <span>{inspected.archetypeLabel}</span>
          <span>클리어 {inspected.clears}</span>
          <span>Undo {inspected.undos}</span>
          <span>Restart {inspected.restarts}</span>
          <span>오조작 {inspected.misops}</span>
          <span>{inspected.avgSecPerClear}s/클리어</span>
          <span style={{ marginLeft: "auto", display: "inline-flex", gap: 6 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onSetBrushFilter([inspected.sessionId as SessionId])}
            >
              이 세션만 보기
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                onExcludeSessions([inspected.sessionId as SessionId])
                setInspectedId(null)
              }}
            >
              제외
            </button>
          </span>
        </div>
      ) : null}
    </div>
  )
}

const ERROR_PAGE_SIZE = 20

export function ErrorHealthPanel({
  metrics,
  projectId,
  selectedVersion,
  excludedIds,
  brushFilteredIds,
  useLocalEndpoint,
  fallbackLogs,
}: {
  metrics: TelemetryHealthMetrics
  projectId: ProjectId
  selectedVersion: string
  excludedIds: readonly SessionId[]
  brushFilteredIds: readonly SessionId[] | null
  useLocalEndpoint: boolean
  fallbackLogs: readonly LogRecord[]
}) {
  const [selectedMessage, setSelectedMessage] = useState<string>("")
  const [items, setItems] = useState<readonly ErrorLogEntry[]>([])
  const [total, setTotal] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const scrollBoxRef = useRef<HTMLDivElement | null>(null)
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const offsetRef = useRef(0)
  const loadingRef = useRef(false)
  const requestGenRef = useRef(0)

  const excludeKey = excludedIds.join(",")
  const includeKey = brushFilteredIds ? brushFilteredIds.join(",") : ""

  const clientErrorLogs = useMemo<readonly ErrorLogEntry[]>(() => {
    if (useLocalEndpoint) return []
    return fallbackLogs
      .filter((log) => {
        if (log.level.toLowerCase() !== "error") return false
        if (selectedMessage && (log.message || log.event_name || "").trim() !== selectedMessage) {
          return false
        }
        return true
      })
      .sort((a, b) => b.timestamp_utc.localeCompare(a.timestamp_utc) || b.seq - a.seq)
      .map((log, idx) => ({
        id: `${log.session_id}-${log.seq}-${idx}`,
        timestamp_utc: log.timestamp_utc,
        session_id: log.session_id,
        scene: log.scene ?? "",
        category: log.category,
        seq: log.seq,
        message: log.message || log.event_name || "(empty error)",
        stack_trace: log.stack_trace ?? "",
      }))
  }, [useLocalEndpoint, fallbackLogs, selectedMessage])

  const loadPage = useCallback(
    async (reset: boolean) => {
      if (loadingRef.current && !reset) return
      const gen = reset ? ++requestGenRef.current : requestGenRef.current
      const nextOffset = reset ? 0 : offsetRef.current

      if (!useLocalEndpoint) {
        const nextSlice = clientErrorLogs.slice(nextOffset, nextOffset + ERROR_PAGE_SIZE)
        const nextLoaded = nextOffset + nextSlice.length
        offsetRef.current = nextLoaded
        setItems((prev) => (reset ? nextSlice : [...prev, ...nextSlice]))
        setTotal(clientErrorLogs.length)
        setHasMore(nextLoaded < clientErrorLogs.length)
        return
      }

      loadingRef.current = true
      setLoading(true)
      try {
        const params = new URLSearchParams({
          project_id: projectId,
          offset: String(nextOffset),
          limit: String(ERROR_PAGE_SIZE),
        })
        if (selectedVersion) params.set("version", selectedVersion)
        if (excludeKey) params.set("exclude", excludeKey)
        if (includeKey) params.set("include", includeKey)
        if (selectedMessage) params.set("message", selectedMessage)

        const res = await fetch(`/local-logs/errors?${params.toString()}`, { method: "GET" })
        if (!res.ok || gen !== requestGenRef.current) return
        const data = (await res.json()) as {
          total: number
          offset: number
          limit: number
          has_more: boolean
          items: ErrorLogEntry[]
        }
        if (gen !== requestGenRef.current) return
        offsetRef.current = nextOffset + data.items.length
        setItems((prev) => (reset ? data.items : [...prev, ...data.items]))
        setTotal(data.total)
        setHasMore(data.has_more)
      } catch {
        // Ignore transient fetch failures
      } finally {
        if (gen === requestGenRef.current) {
          loadingRef.current = false
          setLoading(false)
        }
      }
    },
    [
      useLocalEndpoint,
      clientErrorLogs,
      projectId,
      selectedVersion,
      excludeKey,
      includeKey,
      selectedMessage,
    ],
  )

  useEffect(() => {
    offsetRef.current = 0
    void loadPage(true)
  }, [loadPage])

  useEffect(() => {
    const root = scrollBoxRef.current
    const sentinel = sentinelRef.current
    if (!root || !sentinel || !hasMore) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadPage(false)
        }
      },
      { root, rootMargin: "40px" },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasMore, loadPage])

  const handleCopyAll = () => {
    if (items.length === 0) return
    const text = items
      .map((item) => (item.stack_trace ? `${item.message}\n${item.stack_trace}` : item.message))
      .join("\n")
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    })
  }

  return (
    <div className="analytics-stack error-health-root">
      {/* Telemetry Health KPIs */}
      <div className="analytics-meta-row analytics-meta-between no-select">
        <div className="analytics-meta-row">
          <span className="analytics-pill">
            런타임 에러{" "}
            <strong className={`mono${metrics.totalErrorLogs > 0 ? " text-danger" : " text-ok"}`}>
              {metrics.totalErrorLogs}건
            </strong>
          </span>
          <span className="analytics-pill">
            영향 세션{" "}
            <strong className={`mono${metrics.affectedSessionRate > 0 ? " text-danger" : " text-ok"}`}>
              {metrics.affectedSessionCount}/{metrics.totalSessions} ({metrics.affectedSessionRate}%)
            </strong>
          </span>
          <span className="analytics-pill">
            미완료 퍼즐 시작{" "}
            <strong className={`mono${metrics.unfinishedStartCount > 0 ? " text-warn" : ""}`}>
              {metrics.unfinishedStartCount}/{metrics.totalValidStarts} ({metrics.unfinishedStartRate}%)
            </strong>
          </span>
        </div>

        <div className="analytics-meta-row">
          {selectedMessage ? (
            <button type="button" className="btn btn-sm" onClick={() => setSelectedMessage("")}>
              <X size={12} /> 시그니처 필터 해제
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-sm"
            disabled={items.length === 0}
            onClick={handleCopyAll}
            title="현재 로드된 에러 로그 텍스트만 복사"
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            {copied ? "복사됨" : `로그 복사 (${items.length})`}
          </button>
        </div>
      </div>

      {/* Grouped Error Signatures */}
      {metrics.errorSignatures.length > 0 ? (
        <div className="error-sig-strip no-select">
          {metrics.errorSignatures.map((sig) => {
            const active = selectedMessage === sig.message
            return (
              <button
                key={sig.message}
                type="button"
                className={`error-sig-pill${active ? " is-selected" : ""}`}
                onClick={() => setSelectedMessage(active ? "" : sig.message)}
                title="클릭하여 해당 에러 로그만 필터링"
              >
                <span className="badge badge-danger mono">
                  {sig.affectedSessions}/{metrics.totalSessions} ({sig.affectedSessionRate}%)
                </span>
                <span className="error-sig-msg mono">{sig.message}</span>
                <span className="error-sig-cnt mono">{sig.count}건</span>
              </button>
            )
          })}
        </div>
      ) : null}

      {/* 5-Line Default Viewport Infinite-Scroll Error Log Stream (Drag selects ONLY log text) */}
      <div className="error-stream-shell">
        <div className="error-stream-header no-select mono">
          <span>발생 에러 로그 전체 (기본 5줄 · 무한 스크롤 · 드래그 시 로그 텍스트만 선택됨)</span>
          <span>
            표시 {items.length} / {total}건
          </span>
        </div>
        {items.length === 0 && !loading ? (
          <div className="boxplot-empty mono no-select">발생한 런타임 에러 로그가 없습니다.</div>
        ) : (
          <div
            ref={scrollBoxRef}
            className="error-stream-viewport"
            onScroll={(e) => {
              const el = e.currentTarget
              if (hasMore && !loading && el.scrollHeight - el.scrollTop - el.clientHeight < 48) {
                void loadPage(false)
              }
            }}
          >
            {items.map((entry, idx) => (
              <div key={entry.id} className="error-stream-row">
                <div className="error-row-meta no-select mono">
                  <span className="error-row-idx">#{idx + 1}</span>
                  <span className="error-row-time">{entry.timestamp_utc.slice(11, 19)}</span>
                  <span className="error-row-sid">{entry.session_id.slice(0, 8)}</span>
                  {entry.scene ? <span className="error-row-scene">{entry.scene}</span> : null}
                </div>
                <div className="error-row-log-text mono">
                  {entry.message}
                  {entry.stack_trace ? `\n${entry.stack_trace}` : ""}
                </div>
              </div>
            ))}
            <div ref={sentinelRef} className="error-stream-footer no-select mono">
              {loading
                ? "추가 에러 로그 불러오는 중..."
                : hasMore
                  ? "스크롤하여 더 불러오기..."
                  : `총 ${total}건 모두 표시됨`}
            </div>
          </div>
        )}
      </div>

      {/* Compact Event Category Distribution */}
      {metrics.eventDistribution.length > 0 ? (
        <div className="event-dist-strip no-select">
          <div className="section-mini-title">
            이벤트 유형 분포 (총 {metrics.totalLogs.toLocaleString()}건)
          </div>
          <div className="event-dist-chips mono">
            {metrics.eventDistribution.map((ev) => (
              <span key={ev.eventName} className="analytics-pill">
                {ev.eventName} <strong>{ev.count.toLocaleString()}</strong> ({ev.pct}%)
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
