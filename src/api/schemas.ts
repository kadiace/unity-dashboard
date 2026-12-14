import { z } from "zod"

export const TARGET_PROJECT_ID = "vanishing-mansion-epic-jungle"

const IdentifierSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/, "Invalid collector identifier")

const IsoUtcSchema = z.string().datetime({ offset: true })

export const ProjectIdSchema = IdentifierSchema.brand<"ProjectId">()
export const BuildIdSchema = IdentifierSchema.brand<"BuildId">()
export const SessionIdSchema = IdentifierSchema.brand<"SessionId">()

export type ProjectId = z.infer<typeof ProjectIdSchema>
export type BuildId = z.infer<typeof BuildIdSchema>
export type SessionId = z.infer<typeof SessionIdSchema>

export const TARGET_PROJECT = ProjectIdSchema.parse(TARGET_PROJECT_ID)

export const BuildChannelSchema = z.enum(["prod", "dev"])

export const BuildSchema = z.object({
  project_id: ProjectIdSchema,
  version: z.string().min(1),
  build_id: BuildIdSchema,
  git_commit_sha: z.string().min(1),
  file_name: z.string().min(1),
  size_bytes: z.number().int().nonnegative(),
  sha256: z.string().min(1),
  uploaded_utc: IsoUtcSchema,
  channel: BuildChannelSchema.default("prod"),
})

export const SessionSchema = z.object({
  session_id: SessionIdSchema,
  project_id: ProjectIdSchema,
  build_ids: z.array(BuildIdSchema),
  versions: z.array(z.string()).default([]),
  client_ids: z.array(z.string()),
  first_timestamp_utc: IsoUtcSchema,
  last_timestamp_utc: IsoUtcSchema,
  log_count: z.number().int().nonnegative(),
  error_count: z.number().int().nonnegative(),
})

export const LogRecordSchema = z.object({
  schema_version: z.literal(1),
  timestamp_utc: IsoUtcSchema,
  project_id: ProjectIdSchema,
  version: z.string().min(1),
  build_id: BuildIdSchema,
  client_id: z.string().min(1),
  session_id: SessionIdSchema,
  seq: z.number().int().nonnegative(),
  kind: z.string().min(1),
  level: z.string().min(1),
  category: z.string().min(1),
  scene: z.string().nullable().optional(),
  message: z.string(),
  event_name: z.string().nullable().optional(),
  stack_trace: z.string().nullable().optional(),
  data_json: z.unknown().optional(),
})

export const AutoBuildRunSchema = z.object({
  tag: z.string(),
  commit_sha: z.string(),
  status: z.string(),
  started_utc: IsoUtcSchema,
  finished_utc: IsoUtcSchema.nullable().optional(),
  build_id: z.string().nullable().optional(),
  error: z.string().nullable().optional(),
  channel: BuildChannelSchema.default("prod"),
})

export const AutoBuildStatusSchema = z.object({
  enabled: z.boolean(),
  state: z.enum(["idle", "checking", "building", "error"]),
  project_id: z.string(),
  repo_path: z.string(),
  branch: z.string(),
  develop_branch: z.string().default("develop"),
  tag_prefix: z.string(),
  poll_interval_seconds: z.number().int(),
  last_checked_utc: IsoUtcSchema.nullable().optional(),
  latest_remote_tag: z.string().nullable().optional(),
  latest_remote_commit: z.string().nullable().optional(),
  active_step: z.string().nullable().optional(),
  last_error: z.string().nullable().optional(),
  recent_runs: z.array(AutoBuildRunSchema).default([]),
})

export const DevelopCommitSchema = z.object({
  sha: z.string().min(1),
  short_sha: z.string().min(1),
  message: z.string(),
  author_name: z.string(),
  author_email: z.string(),
  author_avatar_url: z.string().nullable().optional(),
  authored_utc: IsoUtcSchema,
})

export const DevelopCommitsResponseSchema = z.object({
  branch: z.string(),
  commits: z.array(DevelopCommitSchema),
})

export const WidgetKindSchema = z.enum([
  "kpi-summary",
  "chart-funnel",
  "chart-funnel-boxplot",
  "chart-puzzle-matrix",
  "chart-puzzle-detail",
  "chart-puzzle-boxplots",
  "chart-puzzle-clear-time",
  "chart-puzzle-moves",
  "chart-puzzle-undos",
  "chart-puzzle-restarts",
  "chart-reentry-noise",
  "chart-dropoff-autopsy",
  "chart-progression-split",
  "chart-tool-causality",
  "chart-player-archetype",
  "chart-error-health",
  "chart-room-heatmap",
  "chart-navigation-flow",
  "chart-slot-errors",
  "chart-slot-events",
  "chart-slot-timeline",
  "session-list",
  "chart-slot-custom",
])

export const DashboardCardSchema = z.object({
  id: z.string().min(1),
  kind: WidgetKindSchema,
  title: z.string().min(1),
  x: z.number().int().min(0).max(11),
  y: z.number().int().min(0),
  w: z.number().int().min(2).max(12),
  h: z.number().int().min(2).max(12),
})

export const DashboardLayoutSchema = z.object({
  version: z.literal(1),
  cards: z.array(DashboardCardSchema),
})

export const BuildsResponseSchema = z.object({
  builds: z.array(BuildSchema),
})

export const SessionsResponseSchema = z.object({
  sessions: z.array(SessionSchema),
})

export const LogsResponseSchema = z.object({
  logs: z.array(LogRecordSchema),
  total: z.number().int().nonnegative(),
  offset: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
})

export const DashboardLayoutResponseSchema = z.object({
  project_id: z.string(),
  layout: DashboardLayoutSchema.nullable(),
})

export const CollectorErrorBodySchema = z.object({
  error: z.string(),
  message: z.string(),
})

export type BuildChannel = z.infer<typeof BuildChannelSchema>
export type Build = z.infer<typeof BuildSchema>
export type Session = z.infer<typeof SessionSchema>
export type LogRecord = z.infer<typeof LogRecordSchema>
export type AutoBuildRun = z.infer<typeof AutoBuildRunSchema>
export type AutoBuildStatus = z.infer<typeof AutoBuildStatusSchema>
export type DevelopCommit = z.infer<typeof DevelopCommitSchema>
export type DevelopCommitsResponse = z.infer<typeof DevelopCommitsResponseSchema>
export type WidgetKind = z.infer<typeof WidgetKindSchema>
export type DashboardCard = z.infer<typeof DashboardCardSchema>
export type DashboardLayout = z.infer<typeof DashboardLayoutSchema>
export type LogsPage = z.infer<typeof LogsResponseSchema>
