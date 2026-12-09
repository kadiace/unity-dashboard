import {
  ArrowClockwise,
  ChartBar,
  CheckCircle,
  Clock,
  DownloadSimple,
  GitBranch,
  Package,
  Play,
  SpinnerGap,
  Tag,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react"
import { useEffect, useMemo, useRef, useState } from "react"
import { buildDownloadUrl, collectorApi, getErrorMessage } from "../api/client"
import type { AutoBuildStatus, Build, ProjectId } from "../api/schemas"

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return "—"
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatTime(iso: string | null | undefined): string {
  if (!iso) return "—"
  return new Date(iso).toLocaleString()
}

interface UnifiedBuildRow {
  key: string
  status: "building" | "succeeded" | "failed"
  version: string
  buildId: string
  commitSha: string
  startedUtc: string | null
  finishedUtc: string | null
  sizeBytes: number | null
  fileName: string | null
  activeStep: string | null
  error: string | null
  build: Build | null
}

export interface BuildsViewProps {
  projectId: ProjectId
  builds: readonly Build[]
  loading: boolean
  error: string
  onRefresh: () => void
  onOpenLogsForVersion: (version: string) => void
}

export function BuildsView({
  projectId,
  builds,
  loading,
  error,
  onRefresh,
  onOpenLogsForVersion,
}: BuildsViewProps) {
  const [autoStatus, setAutoStatus] = useState<AutoBuildStatus | null>(null)
  const [statusError, setStatusError] = useState("")
  const [triggering, setTriggering] = useState(false)
  const prevStateRef = useRef<string | null>(null)
  const onRefreshRef = useRef(onRefresh)
  onRefreshRef.current = onRefresh

  useEffect(() => {
    let active = true
    async function loadStatus() {
      try {
        const next = await collectorApi.getAutoBuildStatus()
        if (!active) return
        if (prevStateRef.current === "building" && next.state !== "building") {
          onRefreshRef.current()
        }
        prevStateRef.current = next.state
        setAutoStatus(next)
        setStatusError("")
      } catch (err) {
        if (active) setStatusError(getErrorMessage(err))
      }
    }
    void loadStatus()
    const timer = window.setInterval(() => {
      void loadStatus()
    }, 4000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [])

  async function handleSync(force: boolean) {
    setTriggering(true)
    try {
      await collectorApi.triggerAutoBuildSync(force)
      const next = await collectorApi.getAutoBuildStatus()
      setAutoStatus(next)
      setStatusError("")
      onRefresh()
    } catch (err) {
      setStatusError(getErrorMessage(err))
    } finally {
      setTriggering(false)
    }
  }

  const unifiedRows = useMemo<UnifiedBuildRow[]>(() => {
    const buildById = new Map<string, Build>()
    for (const b of builds) buildById.set(b.build_id, b)

    const seenBuildIds = new Set<string>()
    const rows: UnifiedBuildRow[] = []

    for (const run of autoStatus?.recent_runs ?? []) {
      const matchedBuild = run.build_id ? (buildById.get(run.build_id) ?? null) : null
      if (matchedBuild) seenBuildIds.add(matchedBuild.build_id)

      const normalizedStatus: UnifiedBuildRow["status"] =
        run.status === "building"
          ? "building"
          : run.status === "failed"
            ? "failed"
            : "succeeded"

      rows.push({
        key: run.build_id ?? `${run.tag}-${run.started_utc}`,
        status: normalizedStatus,
        version: run.tag,
        buildId: run.build_id ?? "—",
        commitSha: run.commit_sha,
        startedUtc: run.started_utc,
        finishedUtc: run.finished_utc ?? matchedBuild?.uploaded_utc ?? null,
        sizeBytes: matchedBuild?.size_bytes ?? null,
        fileName: matchedBuild?.file_name ?? null,
        activeStep: normalizedStatus === "building" ? (autoStatus?.active_step ?? null) : null,
        error: run.error ?? null,
        build: matchedBuild,
      })
    }

    for (const build of builds) {
      if (seenBuildIds.has(build.build_id)) continue
      rows.push({
        key: build.build_id,
        status: "succeeded",
        version: build.version,
        buildId: build.build_id,
        commitSha: build.git_commit_sha,
        startedUtc: null,
        finishedUtc: build.uploaded_utc,
        sizeBytes: build.size_bytes,
        fileName: build.file_name,
        activeStep: null,
        error: null,
        build,
      })
    }

    return rows.sort((a, b) => {
      if (a.status === "building" && b.status !== "building") return -1
      if (b.status === "building" && a.status !== "building") return 1
      const timeA = Date.parse(a.startedUtc ?? a.finishedUtc ?? "") || 0
      const timeB = Date.parse(b.startedUtc ?? b.finishedUtc ?? "") || 0
      return timeB - timeA
    })
  }, [autoStatus, builds])

  const isBusy = autoStatus?.state === "checking" || autoStatus?.state === "building"

  return (
    <div className="section-stack">
      <section className="autobuild-card" aria-label="Auto-Build Status">
        <div className="autobuild-info">
          <div className="autobuild-title-row">
            <h2 className="autobuild-title">Auto-Build Pipeline</h2>
            {autoStatus ? (
              <span
                className={`badge ${
                  autoStatus.state === "building" || autoStatus.state === "checking"
                    ? "badge-accent"
                    : autoStatus.state === "error"
                      ? "badge-danger"
                      : "badge-ok"
                }`}
              >
                {isBusy ? (
                  <SpinnerGap size={13} className="spin" />
                ) : autoStatus.state === "error" ? (
                  <WarningCircle size={13} />
                ) : (
                  <CheckCircle size={13} />
                )}
                {autoStatus.state === "building"
                  ? "빌드 중"
                  : autoStatus.state === "checking"
                    ? "원격 확인 중"
                    : autoStatus.state === "error"
                      ? "오류"
                      : "감시 중"}
              </span>
            ) : (
              <span className="badge">연결 중…</span>
            )}
            {autoStatus?.latest_remote_tag ? (
              <span className="badge badge-accent mono">
                <Tag size={12} />
                {autoStatus.latest_remote_tag}
              </span>
            ) : null}
          </div>

          <div className="autobuild-meta">
            <span>
              <GitBranch size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
              <span className="mono">
                origin/{autoStatus?.branch ?? "master"} ({autoStatus?.tag_prefix ?? "v"}*)
              </span>
            </span>
            {autoStatus?.latest_remote_commit ? (
              <span className="mono">commit {autoStatus.latest_remote_commit.slice(0, 10)}</span>
            ) : null}
            <span>
              <Clock size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
              Last check: {formatTime(autoStatus?.last_checked_utc)}
            </span>
          </div>

          {autoStatus?.last_error || statusError ? (
            <div className="autobuild-error" role="alert">
              {autoStatus?.last_error || statusError}
            </div>
          ) : null}
        </div>

        <div className="autobuild-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={triggering || isBusy}
            onClick={() => void handleSync(false)}
          >
            {isBusy || triggering ? (
              <SpinnerGap size={15} className="spin" />
            ) : (
              <Play size={15} weight="fill" />
            )}
            Check &amp; Build
          </button>
          <button
            type="button"
            className="btn"
            disabled={triggering || isBusy}
            onClick={() => void handleSync(true)}
            title="Force rebuild of the latest remote version tag"
          >
            <ArrowClockwise size={15} />
            Rebuild Latest
          </button>
        </div>
      </section>

      <section className="list-card" aria-label="Builds List">
        <div className="list-header">
          <h2>Builds ({unifiedRows.length})</h2>
          <button type="button" className="btn btn-sm" onClick={onRefresh} disabled={loading}>
            <ArrowClockwise size={14} className={loading ? "spin" : undefined} />
            Refresh
          </button>
        </div>

        {error ? (
          <div className="empty-state" role="alert">
            <WarningCircle size={28} color="var(--danger)" />
            <h3>Failed to load builds</h3>
            <span>{error}</span>
          </div>
        ) : unifiedRows.length === 0 ? (
          <div className="empty-state">
            <Package size={30} />
            <h3>{loading ? "Loading builds…" : "No builds yet"}</h3>
            <span>
              Push a version tag (e.g. <span className="mono">v0.1.0</span>) to{" "}
              <span className="mono">origin/master</span> or click Check &amp; Build.
            </span>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="builds-table">
              <thead>
                <tr>
                  <th>상태</th>
                  <th>버전</th>
                  <th>커밋</th>
                  <th>빌드 시작</th>
                  <th>빌드 종료</th>
                  <th>용량</th>
                  <th style={{ textAlign: "right" }}>작업</th>
                </tr>
              </thead>
              <tbody>
                {unifiedRows.map((row) => (
                  <tr key={row.key}>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        {row.status === "building" ? (
                          <span className="badge badge-accent" style={{ width: "fit-content" }}>
                            <SpinnerGap size={13} className="spin" />
                            빌드 중
                          </span>
                        ) : row.status === "failed" ? (
                          <span className="badge badge-danger" style={{ width: "fit-content" }}>
                            <XCircle size={13} />
                            빌드 실패
                          </span>
                        ) : (
                          <span className="badge badge-ok" style={{ width: "fit-content" }}>
                            <CheckCircle size={13} />
                            빌드 성공
                          </span>
                        )}
                        {row.activeStep ? (
                          <span style={{ fontSize: 11.5, color: "var(--accent)" }}>
                            {row.activeStep}
                          </span>
                        ) : null}
                        {row.error ? (
                          <span
                            style={{
                              fontSize: 11.5,
                              color: "var(--danger)",
                              maxWidth: 260,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                            title={row.error}
                          >
                            {row.error}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        <span className="badge badge-accent mono" style={{ width: "fit-content" }}>
                          {row.version}
                        </span>
                        <span className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                          {row.buildId}
                        </span>
                      </div>
                    </td>
                    <td className="mono" style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                      {row.commitSha.slice(0, 10)}
                    </td>
                    <td style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                      {formatTime(row.startedUtc)}
                    </td>
                    <td style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                      {formatTime(row.finishedUtc)}
                    </td>
                    <td className="mono" style={{ fontSize: 12.5 }}>
                      {formatBytes(row.sizeBytes)}
                    </td>
                    <td>
                      <div className="row-actions">
                        {row.status === "succeeded" && row.build ? (
                          <>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => onOpenLogsForVersion(row.version)}
                            >
                              <ChartBar size={14} />
                              Logs
                            </button>
                            <a
                              className="btn btn-sm btn-primary"
                              href={buildDownloadUrl(projectId, row.build.build_id)}
                              download={row.fileName ?? undefined}
                            >
                              <DownloadSimple size={14} weight="bold" />
                              ZIP
                            </a>
                          </>
                        ) : (
                          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            {row.status === "building" ? "진행 중…" : "—"}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
