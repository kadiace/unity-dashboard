import ky, { HTTPError, type KyInstance } from "ky"
import { ZodError, type ZodType } from "zod"
import {
  ApiErrorResponseSchema,
  type Build,
  type BuildId,
  BuildSchema,
  BuildsResponseSchema,
  type LogsResponse,
  LogsResponseSchema,
  type ProjectId,
  ProjectsResponseSchema,
  type Session,
  type SessionId,
  SessionsResponseSchema,
  type UploadBuildResponse,
  UploadBuildResponseSchema,
} from "./schemas"

export type UploadBuildInput = {
  readonly projectId: ProjectId
  readonly version: string
  readonly buildId: BuildId
  readonly gitCommitSha: string
  readonly file: File
}

export type LogsQuery = {
  readonly projectId: ProjectId
  readonly sessionId: SessionId
  readonly buildId?: BuildId | undefined
  readonly offset: number
  readonly limit: number
  readonly level?: string
  readonly search?: string
  readonly category?: string
  readonly eventName?: string
  readonly fromUtc?: string | undefined
  readonly toUtc?: string | undefined
}

export type SessionScope = {
  readonly projectId: ProjectId
  readonly sessionId: SessionId
  readonly buildId?: BuildId | undefined
}

export interface CollectorApi {
  listProjects(): Promise<readonly ProjectId[]>
  listBuilds(projectId?: ProjectId): Promise<readonly Build[]>
  getBuild(projectId: ProjectId, buildId: BuildId): Promise<Build>
  uploadBuild(input: UploadBuildInput): Promise<UploadBuildResponse>
  listSessions(projectId: ProjectId, buildId?: BuildId): Promise<readonly Session[]>
  listLogs(query: LogsQuery): Promise<LogsResponse>
}

export class CollectorApiError extends Error {
  readonly name = "CollectorApiError"

  constructor(
    readonly status: number | undefined,
    readonly code: string,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options)
  }
}

export class CollectorContractError extends Error {
  readonly name = "CollectorContractError"

  constructor(options: ErrorOptions) {
    super("The collector returned data in an unexpected format.", options)
  }
}

const defaultHttp = ky.create({
  prefix: "/api/v1/",
  timeout: 15_000,
  retry: {
    limit: 1,
    methods: ["get"],
  },
})

async function readErrorPayload(response: Response) {
  if (!response.headers.get("content-type")?.includes("application/json")) return undefined

  try {
    const payload: unknown = await response.clone().json()
    const result = ApiErrorResponseSchema.safeParse(payload)
    return result.success ? result.data : undefined
  } catch (error) {
    if (error instanceof SyntaxError) return undefined
    throw error
  }
}

async function requestJson<Output>(request: Promise<Response>, schema: ZodType<Output>) {
  try {
    const response = await request
    const payload: unknown = await response.json()
    return schema.parse(payload)
  } catch (error) {
    if (error instanceof HTTPError) {
      const payload = await readErrorPayload(error.response)
      throw new CollectorApiError(
        error.response.status,
        payload?.error ?? "http_error",
        payload?.message ?? `Collector request failed with HTTP ${error.response.status}.`,
        { cause: error },
      )
    }
    if (error instanceof ZodError) {
      throw new CollectorContractError({ cause: error })
    }
    if (error instanceof Error) {
      throw new CollectorApiError(
        undefined,
        "request_failed",
        "The collector could not be reached through the local dashboard proxy.",
        { cause: error },
      )
    }
    throw error
  }
}

function sessionSearchParams(projectId: ProjectId, buildId?: BuildId) {
  const searchParams = new URLSearchParams({ project_id: projectId })
  if (buildId !== undefined) searchParams.set("build_id", buildId)
  return searchParams
}

export function createCollectorApi(http: KyInstance = defaultHttp): CollectorApi {
  return {
    async listProjects() {
      return requestJson(http.get("projects"), ProjectsResponseSchema)
    },
    async listBuilds(projectId) {
      const request =
        projectId === undefined
          ? http.get("builds")
          : http.get("builds", { searchParams: { project_id: projectId } })
      return (await requestJson(request, BuildsResponseSchema)).builds
    },
    async getBuild(projectId, buildId) {
      return requestJson(
        http.get(`builds/${encodeURIComponent(buildId)}`, {
          searchParams: { project_id: projectId },
        }),
        BuildSchema,
      )
    },
    async uploadBuild(input) {
      const body = new FormData()
      body.set("project_id", input.projectId)
      body.set("version", input.version)
      body.set("build_id", input.buildId)
      body.set("git_commit_sha", input.gitCommitSha)
      body.set("file", input.file, input.file.name)
      return requestJson(http.post("builds", { body, retry: 0 }), UploadBuildResponseSchema)
    },
    async listSessions(projectId, buildId) {
      return (
        await requestJson(
          http.get("sessions", { searchParams: sessionSearchParams(projectId, buildId) }),
          SessionsResponseSchema,
        )
      ).sessions
    },
    async listLogs(query) {
      const searchParams = sessionSearchParams(query.projectId, query.buildId)
      searchParams.set("offset", String(query.offset))
      searchParams.set("limit", String(query.limit))
      if (query.level) searchParams.set("level", query.level)
      if (query.search) searchParams.set("search", query.search)
      if (query.category) searchParams.set("category", query.category)
      if (query.eventName) searchParams.set("event_name", query.eventName)
      if (query.fromUtc) searchParams.set("from_utc", query.fromUtc)
      if (query.toUtc) searchParams.set("to_utc", query.toUtc)
      return requestJson(
        http.get(`sessions/${encodeURIComponent(query.sessionId)}/logs`, { searchParams }),
        LogsResponseSchema,
      )
    },
  }
}

export function buildDownloadUrl(projectId: ProjectId, buildId: BuildId) {
  const searchParams = new URLSearchParams({ project_id: projectId })
  return `/api/v1/builds/${encodeURIComponent(buildId)}/download?${searchParams}`
}

export function buildSessionExportUrl(scope: SessionScope) {
  const searchParams = sessionSearchParams(scope.projectId, scope.buildId)
  return `/api/v1/sessions/${encodeURIComponent(scope.sessionId)}/export?${searchParams}`
}

export function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "An unexpected error occurred."
}

export const collectorApi = createCollectorApi()
