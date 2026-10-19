import { z } from "zod"

const IdentifierSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/)
const UtcTimestampSchema = z
  .string()
  .regex(/(?:Z|\+00:00)$/)
  .refine((value) => !Number.isNaN(Date.parse(value)), "Expected a valid UTC timestamp")
const Sha256Schema = z.string().regex(/^[a-f0-9]{64}$/)

export const ProjectIdSchema = IdentifierSchema.brand<"ProjectId">()
export const BuildIdSchema = IdentifierSchema.brand<"BuildId">()
export const SessionIdSchema = IdentifierSchema.brand<"SessionId">()
export const ClientIdSchema = IdentifierSchema.brand<"ClientId">()
export const VersionSchema = z.string().trim().min(1).max(256)
export const GitCommitShaSchema = z.string().trim().min(1).max(128)

const ProjectReferenceSchema = z.union([
  ProjectIdSchema,
  z.object({ project_id: ProjectIdSchema }).readonly(),
])
const ProjectCollectionSchema = z.array(ProjectReferenceSchema).readonly()

export const ProjectsResponseSchema = z
  .union([ProjectCollectionSchema, z.object({ projects: ProjectCollectionSchema }).readonly()])
  .transform((response): readonly ProjectId[] => {
    const projects = "projects" in response ? response.projects : response
    return Object.freeze(
      projects.map((project) => (typeof project === "string" ? project : project.project_id)),
    )
  })

export const BuildSchema = z
  .object({
    project_id: ProjectIdSchema,
    version: VersionSchema,
    build_id: BuildIdSchema,
    git_commit_sha: GitCommitShaSchema,
    file_name: z.string().min(1).max(255),
    size_bytes: z.number().int().nonnegative().safe(),
    sha256: Sha256Schema,
    uploaded_utc: UtcTimestampSchema,
  })
  .readonly()

export const BuildsResponseSchema = z.object({ builds: z.array(BuildSchema).readonly() }).readonly()

export const UploadBuildResponseSchema = z
  .object({
    build: BuildSchema,
    duplicate: z.boolean(),
  })
  .readonly()

export const SessionSchema = z
  .object({
    session_id: SessionIdSchema,
    project_id: ProjectIdSchema,
    build_ids: z.array(BuildIdSchema).readonly(),
    client_ids: z.array(ClientIdSchema).readonly(),
    first_timestamp_utc: UtcTimestampSchema,
    last_timestamp_utc: UtcTimestampSchema,
    log_count: z.number().int().nonnegative().safe(),
    error_count: z.number().int().nonnegative().safe(),
  })
  .readonly()

export const SessionsResponseSchema = z
  .object({ sessions: z.array(SessionSchema).readonly() })
  .readonly()

export const LogRecordSchema = z
  .object({
    schema_version: z.literal(1),
    timestamp_utc: UtcTimestampSchema,
    project_id: ProjectIdSchema,
    version: VersionSchema,
    build_id: BuildIdSchema,
    client_id: ClientIdSchema,
    session_id: SessionIdSchema,
    seq: z.number().int().nonnegative().safe(),
    kind: z.string().trim().min(1).max(128),
    level: z.string().trim().min(1).max(128),
    category: z.string().trim().min(1).max(256),
    scene: z.string().nullable(),
    event_name: z.string().nullable().optional(),
    message: z.string(),
    stack_trace: z.string().nullable().optional(),
    data_json: z.unknown().optional(),
  })
  .readonly()

export const LogsResponseSchema = z
  .object({
    logs: z.array(LogRecordSchema).readonly(),
    total: z.number().int().nonnegative().safe(),
    offset: z.number().int().nonnegative().safe(),
    limit: z.number().int().positive().safe(),
  })
  .readonly()

export const ApiErrorResponseSchema = z
  .object({
    error: z.string().min(1),
    message: z.string().min(1),
  })
  .readonly()

export type ProjectId = z.infer<typeof ProjectIdSchema>
export type BuildId = z.infer<typeof BuildIdSchema>
export type SessionId = z.infer<typeof SessionIdSchema>
export type Build = z.infer<typeof BuildSchema>
export type Session = z.infer<typeof SessionSchema>
export type LogRecord = z.infer<typeof LogRecordSchema>
export type LogsResponse = z.infer<typeof LogsResponseSchema>
export type UploadBuildResponse = z.infer<typeof UploadBuildResponseSchema>
export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>
