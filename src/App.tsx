import { type FormEvent, useEffect, useRef, useState } from "react"
import {
  buildDownloadUrl,
  buildSessionExportUrl,
  collectorApi,
  getErrorMessage,
} from "./api/client"
import {
  type Build,
  type BuildId,
  BuildIdSchema,
  type LogRecord,
  type ProjectId,
  ProjectIdSchema,
  type Session,
  type SessionId,
} from "./api/schemas"
import {
  Button,
  DetailPanel,
  Field,
  Pagination,
  RecordButton,
  StatePanel,
  StatusTag,
} from "./components/ui"

const PAGE_SIZE = 50

function date(value: string) {
  return new Date(value).toLocaleString()
}

function useLoad<T>(load: () => Promise<T>, dependencies: readonly unknown[], initial: T) {
  const loadRef = useRef(load)
  loadRef.current = load
  const key = JSON.stringify(dependencies)
  const [value, setValue] = useState(initial)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  useEffect(() => {
    if (!key) return
    let current = true
    setLoading(true)
    setError("")
    void loadRef
      .current()
      .then((result) => {
        if (current) setValue(result)
      })
      .catch((reason: unknown) => {
        if (current) setError(getErrorMessage(reason))
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [key])
  return { value, loading, error }
}

export function App() {
  const [tab, setTab] = useState<"builds" | "logs">("builds")
  const [project, setProject] = useState<ProjectId | "">("")
  const [buildId, setBuildId] = useState<BuildId | "">("")
  const [sessionId, setSessionId] = useState<SessionId | "">("")
  const [revision, setRevision] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState("")
  const [uploadNotice, setUploadNotice] = useState("")
  const [level, setLevel] = useState("")
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("")
  const [eventName, setEventName] = useState("")
  const [fromUtc, setFromUtc] = useState("")
  const [toUtc, setToUtc] = useState("")
  const [page, setPage] = useState(1)

  const projects = useLoad(
    () => collectorApi.listProjects(),
    [revision],
    [] as readonly ProjectId[],
  )
  const builds = useLoad(
    () => collectorApi.listBuilds(project || undefined),
    [project, revision],
    [] as readonly Build[],
  )
  const sessions = useLoad(
    () =>
      project
        ? collectorApi.listSessions(project, buildId || undefined)
        : Promise.resolve([] as readonly Session[]),
    [project, buildId, revision],
    [] as readonly Session[],
  )
  const logResult = useLoad(
    () =>
      project && sessionId
        ? collectorApi.listLogs({
            projectId: project,
            sessionId,
            buildId: buildId || undefined,
            offset: (page - 1) * PAGE_SIZE,
            limit: PAGE_SIZE,
            level,
            search,
            category,
            eventName,
            fromUtc: fromUtc ? new Date(fromUtc).toISOString() : undefined,
            toUtc: toUtc ? new Date(toUtc).toISOString() : undefined,
          })
        : Promise.resolve({
            logs: [] as readonly LogRecord[],
            total: 0,
            offset: 0,
            limit: PAGE_SIZE,
          }),
    [
      project,
      buildId,
      sessionId,
      page,
      level,
      search,
      category,
      eventName,
      fromUtc,
      toUtc,
      revision,
    ],
    { logs: [] as readonly LogRecord[], total: 0, offset: 0, limit: PAGE_SIZE },
  )
  const selectedBuild = builds.value.find(
    (build) => build.build_id === buildId && build.project_id === project,
  )
  const selectedSession = sessions.value.find((session) => session.session_id === sessionId)

  function selectProject(value: string) {
    setProject(value ? ProjectIdSchema.parse(value) : "")
    setBuildId("")
    setSessionId("")
    setPage(1)
  }

  function selectBuild(value: BuildId | "") {
    setBuildId(value)
    setSessionId("")
    setPage(1)
  }

  function goToLogs(id: BuildId) {
    selectBuild(id)
    setTab("logs")
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setUploadError("")
    setUploadNotice("")
    try {
      setUploading(true)
      const file = form.get("file")
      if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".zip") || file.size === 0)
        throw new Error("Choose a nonempty ZIP file.")
      const projectId = ProjectIdSchema.parse(form.get("project_id"))
      const response = await collectorApi.uploadBuild({
        projectId,
        version: String(form.get("version") ?? ""),
        buildId: BuildIdSchema.parse(form.get("build_id")),
        gitCommitSha: String(form.get("git_commit_sha") ?? ""),
        file,
      })
      setProject(projectId)
      selectBuild(response.build.build_id)
      setRevision((value) => value + 1)
      setUploadNotice(
        response.duplicate ? "This build is already registered." : "Build uploaded successfully.",
      )
    } catch (reason) {
      setUploadError(getErrorMessage(reason))
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="hub">
      <header className="hub__header">
        <div>
          <p className="hub__eyebrow">UNITY TEST HUB / INTERNAL PLAYTEST</p>
          <h1>Builds & telemetry</h1>
          <p className="hub__subtitle">Ship a build. Follow every session.</p>
        </div>
        <span className="hub__environment">
          LOCAL WORKSPACE <span aria-hidden="true">●</span>
        </span>
      </header>
      <nav className="hub__nav" aria-label="Main navigation">
        <button
          type="button"
          className={tab === "builds" ? "hub__tab hub__tab--active" : "hub__tab"}
          aria-current={tab === "builds" ? "page" : undefined}
          onClick={() => setTab("builds")}
        >
          Builds
        </button>
        <button
          type="button"
          className={tab === "logs" ? "hub__tab hub__tab--active" : "hub__tab"}
          aria-current={tab === "logs" ? "page" : undefined}
          onClick={() => setTab("logs")}
        >
          Logs
        </button>
      </nav>
      <main className="hub__main">
        <div className="hub__toolbar">
          <Field label="Project" htmlFor="project">
            <select
              id="project"
              className="control"
              value={project}
              onChange={(event) => selectProject(event.target.value)}
            >
              <option value="">All projects</option>
              {projects.value.map((id) => (
                <option value={id} key={id}>
                  {id}
                </option>
              ))}
            </select>
          </Field>
          {projects.error && <p role="alert">{projects.error}</p>}
          <Button variant="ghost" onClick={() => setRevision((value) => value + 1)}>
            Refresh
          </Button>
        </div>
        {tab === "builds" ? (
          <>
            <div className="hub__heading">
              <div>
                <p className="hub__eyebrow">ARTIFACT LIBRARY</p>
                <h2>Build history</h2>
              </div>
              <span>{builds.value.length} builds</span>
            </div>
            {builds.error ? (
              <StatePanel kind="error" title="Builds unavailable" message={builds.error} />
            ) : builds.loading ? (
              <StatePanel kind="loading" title="Loading builds" message="Fetching build history" />
            ) : builds.value.length === 0 ? (
              <StatePanel
                kind="empty"
                title="No builds yet"
                message="Upload your first ZIP build below."
              />
            ) : (
              <div className="list-detail">
                <div className="record-list">
                  {builds.value.map((build) => (
                    <RecordButton
                      key={`${build.project_id}/${build.build_id}`}
                      selected={
                        selectedBuild?.build_id === build.build_id &&
                        selectedBuild?.project_id === build.project_id
                      }
                      onClick={() => {
                        setProject(build.project_id)
                        selectBuild(build.build_id)
                      }}
                    >
                      <div className="record-identity">
                        <strong>
                          {build.version} · {build.build_id}
                        </strong>
                        <span className="mono">
                          {build.project_id} / {build.git_commit_sha.slice(0, 12)}
                        </span>
                      </div>
                      <span className="record-meta">{date(build.uploaded_utc)}</span>
                    </RecordButton>
                  ))}
                </div>
                {selectedBuild && (
                  <DetailPanel
                    title={selectedBuild.build_id}
                    eyebrow="Build details"
                    actions={
                      <>
                        <a
                          className="button button--secondary"
                          href={buildDownloadUrl(selectedBuild.project_id, selectedBuild.build_id)}
                        >
                          Download ZIP
                        </a>
                        <Button onClick={() => goToLogs(selectedBuild.build_id)}>
                          View sessions
                        </Button>
                      </>
                    }
                  >
                    <dl className="description-list">
                      <div>
                        <dt>Project</dt>
                        <dd>{selectedBuild.project_id}</dd>
                      </div>
                      <div>
                        <dt>Version</dt>
                        <dd>{selectedBuild.version}</dd>
                      </div>
                      <div>
                        <dt>Git commit</dt>
                        <dd className="mono">{selectedBuild.git_commit_sha}</dd>
                      </div>
                      <div>
                        <dt>Uploaded</dt>
                        <dd>{date(selectedBuild.uploaded_utc)}</dd>
                      </div>
                      <div>
                        <dt>File</dt>
                        <dd>
                          {selectedBuild.file_name} ·{" "}
                          {(selectedBuild.size_bytes / 1024 / 1024).toFixed(2)} MB
                        </dd>
                      </div>
                      <div>
                        <dt>SHA-256</dt>
                        <dd className="mono">{selectedBuild.sha256}</dd>
                      </div>
                    </dl>
                  </DetailPanel>
                )}
              </div>
            )}
            <section className="hub__upload" aria-labelledby="upload-title">
              <div>
                <p className="hub__eyebrow">NEW RELEASE</p>
                <h2 id="upload-title">Upload a build</h2>
                <p className="hub__subtitle">
                  Register a ZIP without replacing a previously published build ID.
                </p>
              </div>
              <form
                className="hub__form"
                onSubmit={(event) => {
                  void upload(event)
                }}
              >
                <Field label="Project ID" htmlFor="upload-project">
                  <input
                    className="control"
                    id="upload-project"
                    name="project_id"
                    defaultValue={project}
                    required
                  />
                </Field>
                <Field label="Version" htmlFor="upload-version">
                  <input
                    className="control"
                    id="upload-version"
                    name="version"
                    placeholder="1.0.0"
                    required
                  />
                </Field>
                <Field label="Build ID" htmlFor="upload-build">
                  <input
                    className="control"
                    id="upload-build"
                    name="build_id"
                    placeholder="build-guid"
                    required
                  />
                </Field>
                <Field label="Git commit SHA" htmlFor="upload-commit">
                  <input
                    className="control"
                    id="upload-commit"
                    name="git_commit_sha"
                    placeholder="abcdef123"
                    required
                  />
                </Field>
                <Field label="Build ZIP" htmlFor="upload-file">
                  <input
                    className="control"
                    id="upload-file"
                    name="file"
                    type="file"
                    accept=".zip,application/zip"
                    required
                  />
                </Field>
                <Button variant="primary" busy={uploading} type="submit">
                  Upload ZIP
                </Button>
              </form>
              {uploadError && (
                <p role="alert" className="hub__error">
                  {uploadError}
                </p>
              )}
              {uploadNotice && <p role="status">{uploadNotice}</p>}
            </section>
          </>
        ) : (
          <>
            <div className="hub__heading">
              <div>
                <p className="hub__eyebrow">SESSION EXPLORER</p>
                <h2>Logs</h2>
              </div>
              <span>Project / Build / Session / Logs</span>
            </div>
            {!project ? (
              <StatePanel
                kind="initial"
                title="Choose a project"
                message="Select a project above to inspect its play sessions."
              />
            ) : (
              <>
                <Field label="Build" htmlFor="filter-build">
                  <select
                    id="filter-build"
                    className="control"
                    value={buildId}
                    onChange={(event) =>
                      selectBuild(event.target.value ? BuildIdSchema.parse(event.target.value) : "")
                    }
                  >
                    <option value="">All builds</option>
                    {builds.value.map((build) => (
                      <option value={build.build_id} key={build.build_id}>
                        {build.version} / {build.build_id}
                      </option>
                    ))}
                  </select>
                </Field>
                {sessions.error ? (
                  <StatePanel kind="error" title="Sessions unavailable" message={sessions.error} />
                ) : sessions.loading ? (
                  <StatePanel
                    kind="loading"
                    title="Loading sessions"
                    message="Fetching play sessions"
                  />
                ) : sessions.value.length === 0 ? (
                  <StatePanel
                    kind="empty"
                    title="No sessions yet"
                    message="Run a Unity client using this project and build ID to collect logs."
                  />
                ) : (
                  <div className="list-detail">
                    <div className="record-list">
                      {sessions.value.map((session) => (
                        <RecordButton
                          key={session.session_id}
                          selected={sessionId === session.session_id}
                          onClick={() => {
                            setSessionId(session.session_id)
                            setPage(1)
                          }}
                        >
                          <div className="record-identity">
                            <strong className="mono">{session.session_id}</strong>
                            <span>
                              {date(session.first_timestamp_utc)} · {session.log_count} records
                            </span>
                          </div>
                          <StatusTag tone={session.error_count > 0 ? "error" : "success"}>
                            {session.error_count} errors
                          </StatusTag>
                          <span className="record-meta">
                            Last {date(session.last_timestamp_utc)}
                          </span>
                        </RecordButton>
                      ))}
                    </div>
                    {selectedSession && (
                      <DetailPanel
                        title="Session details"
                        eyebrow={selectedSession.session_id}
                        actions={
                          <a
                            className="button button--secondary"
                            href={buildSessionExportUrl({
                              projectId: project,
                              sessionId: selectedSession.session_id,
                              buildId: buildId || undefined,
                            })}
                          >
                            Download JSONL
                          </a>
                        }
                      >
                        <dl className="description-list">
                          <div>
                            <dt>Started</dt>
                            <dd>{date(selectedSession.first_timestamp_utc)}</dd>
                          </div>
                          <div>
                            <dt>Last log</dt>
                            <dd>{date(selectedSession.last_timestamp_utc)}</dd>
                          </div>
                          <div>
                            <dt>Errors</dt>
                            <dd>{selectedSession.error_count}</dd>
                          </div>
                          <div>
                            <dt>Clients</dt>
                            <dd className="mono">{selectedSession.client_ids.join(", ")}</dd>
                          </div>
                          <div>
                            <dt>Builds</dt>
                            <dd className="mono">{selectedSession.build_ids.join(", ")}</dd>
                          </div>
                        </dl>
                      </DetailPanel>
                    )}
                  </div>
                )}
                {sessionId && (
                  <section className="hub__logs" aria-labelledby="records-title">
                    <div className="hub__heading">
                      <h2 id="records-title">Session records</h2>
                      <span>{logResult.value.total} matches</span>
                    </div>
                    <div className="hub__filters">
                      <Field label="Level" htmlFor="filter-level">
                        <select
                          className="control"
                          id="filter-level"
                          value={level}
                          onChange={(event) => {
                            setLevel(event.target.value)
                            setPage(1)
                          }}
                        >
                          <option value="">All levels</option>
                          <option value="info">Info</option>
                          <option value="warning">Warning</option>
                          <option value="error">Error</option>
                        </select>
                      </Field>
                      <Field label="Keyword" htmlFor="filter-search">
                        <input
                          className="control"
                          id="filter-search"
                          value={search}
                          onChange={(event) => {
                            setSearch(event.target.value)
                            setPage(1)
                          }}
                          placeholder="Message or stack trace"
                        />
                      </Field>
                      <Field label="Category" htmlFor="filter-category">
                        <input
                          className="control"
                          id="filter-category"
                          value={category}
                          onChange={(event) => {
                            setCategory(event.target.value)
                            setPage(1)
                          }}
                        />
                      </Field>
                      <Field label="Event name" htmlFor="filter-event">
                        <input
                          className="control"
                          id="filter-event"
                          value={eventName}
                          onChange={(event) => {
                            setEventName(event.target.value)
                            setPage(1)
                          }}
                        />
                      </Field>
                      <Field label="From" htmlFor="filter-from">
                        <input
                          className="control"
                          id="filter-from"
                          type="datetime-local"
                          value={fromUtc}
                          onChange={(event) => {
                            setFromUtc(event.target.value)
                            setPage(1)
                          }}
                        />
                      </Field>
                      <Field label="To" htmlFor="filter-to">
                        <input
                          className="control"
                          id="filter-to"
                          type="datetime-local"
                          value={toUtc}
                          onChange={(event) => {
                            setToUtc(event.target.value)
                            setPage(1)
                          }}
                        />
                      </Field>
                    </div>
                    {logResult.error ? (
                      <StatePanel kind="error" title="Logs unavailable" message={logResult.error} />
                    ) : logResult.loading ? (
                      <StatePanel
                        kind="loading"
                        title="Loading logs"
                        message="Fetching session records"
                      />
                    ) : logResult.value.logs.length === 0 ? (
                      <StatePanel
                        kind="empty"
                        title="No matching logs"
                        message="Try another filter or upload telemetry from a client."
                      />
                    ) : (
                      <>
                        <div className="hub__log-list">
                          {logResult.value.logs.map((log) => (
                            <LogRow
                              key={`${log.client_id}/${log.session_id}/${log.seq}`}
                              log={log}
                            />
                          ))}
                        </div>
                        <Pagination
                          currentPage={page}
                          totalPages={Math.ceil(logResult.value.total / PAGE_SIZE)}
                          totalItems={logResult.value.total}
                          pageSize={PAGE_SIZE}
                          onPageChange={setPage}
                          label="Log pages"
                        />
                      </>
                    )}
                  </section>
                )}
              </>
            )}
          </>
        )}
      </main>
      <footer className="hub__footer">
        Internal network · Logs are client-provided metadata, not verified identities.
      </footer>
    </div>
  )
}

function LogRow({ log }: { readonly log: LogRecord }) {
  return (
    <details className={`hub__log hub__log--${log.level}`}>
      <summary>
        <time className="mono" dateTime={log.timestamp_utc}>
          {date(log.timestamp_utc)}
        </time>
        <StatusTag
          tone={log.level === "error" ? "error" : log.level === "warning" ? "warning" : "info"}
        >
          {log.level}
        </StatusTag>
        <strong>{log.category}</strong>
        <span>{log.event_name || log.message || log.kind}</span>
        <small className="mono">#{log.seq}</small>
      </summary>
      <div className="hub__log-detail">
        <p>{log.message}</p>
        {log.stack_trace && <pre>{log.stack_trace}</pre>}
        {log.data_json != null && (
          <pre>
            {typeof log.data_json === "string"
              ? log.data_json
              : JSON.stringify(log.data_json, null, 2)}
          </pre>
        )}
        <p className="mono">
          {log.kind} · {log.scene || "unknown scene"} · {log.client_id}
        </p>
      </div>
    </details>
  )
}
