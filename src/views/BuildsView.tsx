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
} from "@phosphor-icons/react"
import { useEffect, useState } from "react"
import { buildDownloadUrl, collectorApi, getErrorMessage } from "../api/client"
import type { AutoBuildStatus, Build, ProjectId } from "../api/schemas"

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatTime(iso: string | null | undefined): string {
  if (!iso) return "—"
  return new Date(iso).toLocaleString()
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

  useEffect(() => {
    let active = true
    async function loadStatus() {
      try {
        const next = await collectorApi.getAutoBuildStatus()
        if (active) {
          setAutoStatus(next)
          setStatusError("")
        }
      } catch (err) {
        if (active) setStatusError(getErrorMessage(err))
      }
    }
    void loadStatus()
    const timer = window.setInterval(() => {
      void loadStatus()
    }, 5000)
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
                  ? "Building"
                  : autoStatus.state === "checking"
                    ? "Checking remote"
                    : autoStatus.state === "error"
                      ? "Error"
                      : "Watching"}
              </span>
            ) : (
              <span className="badge">Connecting…</span>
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

          {autoStatus?.active_step ? (
            <div className="autobuild-meta" style={{ color: "var(--accent)" }}>
              {autoStatus.active_step}
            </div>
          ) : null}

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
          <h2>Builds ({builds.length})</h2>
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
        ) : builds.length === 0 ? (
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
                  <th>Version</th>
                  <th>Build ID</th>
                  <th>Commit</th>
                  <th>Size</th>
                  <th>Uploaded</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {builds.map((build) => (
                  <tr key={build.build_id}>
                    <td>
                      <span className="badge badge-accent mono">{build.version}</span>
                    </td>
                    <td className="mono" style={{ fontSize: 12.5 }}>
                      {build.build_id}
                    </td>
                    <td className="mono" style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                      {build.git_commit_sha.slice(0, 10)}
                    </td>
                    <td className="mono" style={{ fontSize: 12.5 }}>
                      {formatBytes(build.size_bytes)}
                    </td>
                    <td style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                      {formatTime(build.uploaded_utc)}
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onOpenLogsForVersion(build.version)}
                        >
                          <ChartBar size={14} />
                          Logs
                        </button>
                        <a
                          className="btn btn-sm btn-primary"
                          href={buildDownloadUrl(projectId, build.build_id)}
                          download={build.file_name}
                        >
                          <DownloadSimple size={14} weight="bold" />
                          ZIP
                        </a>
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
