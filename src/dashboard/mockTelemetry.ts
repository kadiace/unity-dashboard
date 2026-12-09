import {
  BuildIdSchema,
  type LogRecord,
  type ProjectId,
  type Session,
  SessionIdSchema,
} from "../api/schemas"

export const MOCK_VERSION_TAG = "v0.0.0"

export interface MockTelemetryDataset {
  sessions: readonly Session[]
  logs: readonly LogRecord[]
}

const MOCK_BUILD_ID = BuildIdSchema.parse("mock-v0.0.0-preview")

const MOCK_PUZZLES = [
  { id: "P1_Reception", clearSec: 42, moves: 7, undos: 1, restarts: 0, thinkSec: 4.1, toolMisops: 0 },
  { id: "P2_Dining", clearSec: 118, moves: 9, undos: 2, restarts: 1, thinkSec: 10.8, toolMisops: 1 },
  { id: "P3_Kitchen", clearSec: 74, moves: 22, undos: 5, restarts: 2, thinkSec: 2.9, toolMisops: 2 },
  { id: "P4_Gallery", clearSec: 95, moves: 14, undos: 3, restarts: 1, thinkSec: 5.4, toolMisops: 1 },
  { id: "P5_Mirror", clearSec: 156, moves: 28, undos: 7, restarts: 3, thinkSec: 4.8, toolMisops: 4 },
] as const

const MOCK_ROOM_SPOTS: Record<
  string,
  readonly { x: number; y: number; targetId: string; isHit: boolean; count: number; hoverRatio?: number }[]
> = {
  ReceptionRoom: [
    { x: 0.32, y: 0.44, targetId: "P1_Reception", isHit: true, count: 14, hoverRatio: 1.2 },
    { x: 0.68, y: 0.52, targetId: "inspect_desk", isHit: true, count: 8, hoverRatio: 1.6 },
    { x: 0.51, y: 0.72, targetId: "none", isHit: false, count: 9 },
  ],
  DiningRoom: [
    { x: 0.48, y: 0.46, targetId: "P2_Dining", isHit: true, count: 12, hoverRatio: 1.25 },
    { x: 0.22, y: 0.61, targetId: "none", isHit: false, count: 11 },
    { x: 0.76, y: 0.39, targetId: "inspect_chandelier", isHit: true, count: 5, hoverRatio: 2.2 },
  ],
  Kitchen: [
    { x: 0.36, y: 0.42, targetId: "P3_Kitchen", isHit: true, count: 13, hoverRatio: 1.23 },
    { x: 0.62, y: 0.68, targetId: "none", isHit: false, count: 14 },
    { x: 0.79, y: 0.41, targetId: "inspect_drawer", isHit: true, count: 4, hoverRatio: 3.0 },
  ],
  Gallery: [
    { x: 0.44, y: 0.48, targetId: "P4_Gallery", isHit: true, count: 11, hoverRatio: 1.27 },
    { x: 0.72, y: 0.54, targetId: "P5_Mirror", isHit: true, count: 9, hoverRatio: 1.33 },
    { x: 0.18, y: 0.55, targetId: "none", isHit: false, count: 7 },
  ],
}

const MOCK_ROOM_PATHS: Record<string, readonly string[]> = {
  ReceptionRoom: [
    "0.120,0.480;0.210,0.460;0.310,0.440;0.420,0.520;0.510,0.700;0.660,0.530",
    "0.850,0.500;0.700,0.510;0.520,0.690;0.340,0.450",
  ],
  DiningRoom: [
    "0.150,0.520;0.230,0.610;0.350,0.540;0.480,0.460;0.640,0.440",
    "0.800,0.420;0.740,0.400;0.520,0.470;0.220,0.600",
  ],
  Kitchen: [
    "0.180,0.500;0.350,0.430;0.520,0.600;0.620,0.680;0.770,0.430",
    "0.600,0.660;0.630,0.690;0.440,0.520;0.360,0.420",
  ],
  Gallery: [
    "0.140,0.540;0.280,0.510;0.440,0.480;0.600,0.510;0.720,0.540",
    "0.750,0.520;0.580,0.500;0.430,0.490;0.190,0.550",
  ],
}

const TOOL_MISOP_ACTIONS = [
  "talio_1st_piece_invalid",
  "talio_2nd_piece_invalid",
  "talio_cancel",
  "silex_2nd_piece_invalid",
  "silex_depleted",
] as const

function makeIso(baseMs: number, offsetSec: number): string {
  return new Date(baseMs + offsetSec * 1000).toISOString()
}

function clampNorm(v: number): number {
  return Math.min(0.98, Math.max(0.02, Number(v.toFixed(3))))
}

export function createMockTelemetryDataset(projectId: ProjectId): MockTelemetryDataset {
  const baseMs = Date.parse("2026-12-09T06:00:00.000Z")
  const sessionCount = 12
  const sessions: Session[] = []
  const logs: LogRecord[] = []

  for (let i = 0; i < sessionCount; i++) {
    const sessionId = SessionIdSchema.parse(`mock-v000-s${String(i + 1).padStart(2, "0")}`)
    const sessionStartMs = baseMs + i * 900_000
    let seq = 0
    let elapsed = 0

    const pushEvent = (
      category: string,
      eventName: string,
      scene: string,
      data: Record<string, unknown>,
      stepSec = 4,
    ) => {
      elapsed += stepSec
      logs.push({
        schema_version: 1,
        timestamp_utc: makeIso(sessionStartMs, elapsed),
        project_id: projectId,
        version: MOCK_VERSION_TAG,
        build_id: MOCK_BUILD_ID,
        client_id: `mock-tester-${(i % 4) + 1}`,
        session_id: sessionId,
        seq: seq++,
        kind: "event",
        level: "info",
        category,
        scene,
        message: eventName,
        event_name: eventName,
        data_json: data,
      })
    }

    const jitter = (seed: number) => (((i * 13 + seed * 7) % 9) - 4) * 0.009

    // 1. Title Start (12/12 = 100%)
    pushEvent(
      "funnel",
      "funnel_checkpoint",
      "Title",
      { checkpoint: "title_start", detail: "", session_elapsed_sec: 3 + (i % 3) },
      3 + (i % 3),
    )

    // 2. Intro Complete (10/12 = 83%)
    if (i < 10) {
      pushEvent(
        "navigation",
        "scene_transition",
        "Intro",
        { from_scene: "Title", to_scene: "Intro", dwell_sec: 4 + (i % 3) },
        4,
      )
      pushEvent(
        "funnel",
        "funnel_checkpoint",
        "Intro",
        { checkpoint: "intro_complete", detail: "", session_elapsed_sec: elapsed + 16 },
        16 + (i % 5),
      )
    }

    // 3. First Room Enter (9/12 = 75%)
    if (i < 9) {
      pushEvent(
        "navigation",
        "scene_transition",
        "Map",
        { from_scene: "Intro", to_scene: "Map", dwell_sec: 18 + (i % 4) },
        3,
      )
      pushEvent(
        "input",
        "map_click",
        "Map",
        {
          norm_x: clampNorm(0.32 + jitter(1)),
          norm_y: clampNorm(0.34 + jitter(2)),
          target_type: "floor",
          target_id: "1층",
          unlocked: true,
        },
        2,
      )
      if (i % 3 === 0) {
        pushEvent(
          "input",
          "map_click",
          "Map",
          {
            norm_x: clampNorm(0.88 + jitter(3)),
            norm_y: clampNorm(0.88 + jitter(4)),
            target_type: "guide",
            target_id: "Map",
            unlocked: true,
          },
          2,
        )
      }
      if (i % 2 === 1) {
        pushEvent(
          "input",
          "map_click",
          "Map",
          {
            norm_x: clampNorm(0.62 + jitter(5)),
            norm_y: clampNorm(0.22 + jitter(6)),
            target_type: "empty",
            target_id: "none",
            unlocked: false,
          },
          1,
        )
      }
      pushEvent(
        "navigation",
        "scene_transition",
        "ReceptionRoom",
        { from_scene: "Map", to_scene: "ReceptionRoom", dwell_sec: 9 + (i % 4) },
        4,
      )
      pushEvent(
        "funnel",
        "funnel_checkpoint",
        "ReceptionRoom",
        { checkpoint: "first_room_enter", detail: "ReceptionRoom", session_elapsed_sec: elapsed },
        1,
      )
      pushEvent(
        "funnel",
        "funnel_checkpoint",
        "ReceptionRoom",
        { checkpoint: "room_first_enter", detail: "ReceptionRoom", session_elapsed_sec: elapsed },
        0,
      )
    }

    // 4. First Puzzle Enter (8/12 = 67%)
    if (i < 8) {
      pushEvent(
        "navigation",
        "scene_transition",
        "Puzzle",
        { from_scene: "ReceptionRoom", to_scene: "Puzzle", dwell_sec: 20 + (i % 7) * 2 },
        4,
      )
      pushEvent(
        "funnel",
        "funnel_checkpoint",
        "Puzzle",
        { checkpoint: "first_puzzle_enter", detail: "Puzzle", session_elapsed_sec: elapsed },
        1,
      )
    }

    // Puzzles + puzzle_input + first_puzzle_clear (7/12 = 58%)
    let clearedCount = 0
    if (i < 8) {
      for (let pIdx = 0; pIdx < MOCK_PUZZLES.length; pIdx++) {
        const puzzle = MOCK_PUZZLES[pIdx]
        if (!puzzle) continue
        if (i >= 6 && pIdx >= 3) break

        const variance = ((i * 7 + pIdx * 3) % 5) - 2
        const clearSec = Math.max(18, puzzle.clearSec + variance * 11)
        const moves = Math.max(3, puzzle.moves + variance * 2)
        const undos = Math.max(0, puzzle.undos + (i % 2))
        const restarts = Math.max(0, puzzle.restarts + (i % 3 === 0 ? 1 : 0))
        // Ensure P1 has 1 abandon (session 7) so first_puzzle_clear is 7/12 (58%)
        // and P5_Mirror has high abandon rate (>=30%)
        const abandoned =
          (pIdx === 0 && i === 7) ||
          (pIdx === 4 && i % 3 === 0) ||
          (pIdx > 0 && pIdx < 4 && (i + pIdx) % 6 === 5)

        pushEvent(
          "puzzle",
          "puzzle_start",
          "Puzzle",
          {
            puzzle_id: puzzle.id,
            elapsed_sec: 0,
            move_count: 0,
            undo_count: 0,
            restart_count: 0,
            avg_think_sec: 0,
          },
          2,
        )
        pushEvent(
          "funnel",
          "funnel_checkpoint",
          "Puzzle",
          { checkpoint: "puzzle_first_enter", detail: puzzle.id, session_elapsed_sec: elapsed },
          0,
        )

        // Representative puzzle_input events (piece_place, mirror_place, undo, tool misops)
        pushEvent(
          "input",
          "puzzle_input",
          "Puzzle",
          {
            puzzle_id: puzzle.id,
            action_type: pIdx === 4 ? "mirror_place" : "piece_place",
            target_id: pIdx === 4 ? "edge_mirror" : `piece_${pIdx + 1}`,
            think_time_sec: puzzle.thinkSec,
          },
          2,
        )
        if (undos > 0) {
          pushEvent(
            "input",
            "puzzle_input",
            "Puzzle",
            {
              puzzle_id: puzzle.id,
              action_type: "undo",
              target_id: "none",
              think_time_sec: 1.4,
            },
            1,
          )
        }
        const misopCount = puzzle.toolMisops + (i % 2 === 0 && pIdx >= 2 ? 1 : 0)
        for (let m = 0; m < misopCount; m++) {
          const misopAction = TOOL_MISOP_ACTIONS[(pIdx + m + i) % TOOL_MISOP_ACTIONS.length] ?? "talio_cancel"
          pushEvent(
            "input",
            "puzzle_input",
            "Puzzle",
            {
              puzzle_id: puzzle.id,
              action_type: misopAction,
              target_id: misopAction.startsWith("silex") ? "silex" : "talio",
              think_time_sec: 2.1,
            },
            1,
          )
        }

        if (abandoned) {
          pushEvent(
            "puzzle",
            "puzzle_abandon",
            "Puzzle",
            {
              puzzle_id: puzzle.id,
              elapsed_sec: Math.round(clearSec * 0.7),
              move_count: Math.max(2, Math.round(moves * 0.6)),
              undo_count: undos,
              restart_count: restarts,
              avg_think_sec: puzzle.thinkSec,
            },
            Math.round(clearSec * 0.7),
          )
        } else {
          clearedCount++
          pushEvent(
            "puzzle",
            "puzzle_clear",
            "Puzzle",
            {
              puzzle_id: puzzle.id,
              elapsed_sec: clearSec,
              move_count: moves,
              undo_count: undos,
              restart_count: restarts,
              avg_think_sec: puzzle.thinkSec,
            },
            clearSec,
          )
          if (clearedCount === 1) {
            pushEvent(
              "funnel",
              "funnel_checkpoint",
              "Puzzle",
              {
                checkpoint: "first_puzzle_clear",
                detail: puzzle.id,
                session_elapsed_sec: elapsed,
              },
              1,
            )
          }
        }
      }
    }

    // Room navigation & locked door
    if (i < 8) {
      pushEvent(
        "navigation",
        "scene_transition",
        "DiningRoom",
        { from_scene: "ReceptionRoom", to_scene: "DiningRoom", dwell_sec: 26 + (i % 5) * 3 },
        4,
      )
      pushEvent(
        "funnel",
        "funnel_checkpoint",
        "DiningRoom",
        { checkpoint: "room_first_enter", detail: "DiningRoom", session_elapsed_sec: elapsed },
        0,
      )
      pushEvent(
        "navigation",
        "scene_transition",
        "Kitchen",
        { from_scene: "DiningRoom", to_scene: "Kitchen", dwell_sec: 22 + (i % 6) * 4 },
        4,
      )
      pushEvent(
        "funnel",
        "funnel_checkpoint",
        "Kitchen",
        { checkpoint: "room_first_enter", detail: "Kitchen", session_elapsed_sec: elapsed },
        0,
      )
      if (i % 2 === 0) {
        pushEvent(
          "navigation",
          "scene_transition",
          "Map",
          { from_scene: "Kitchen", to_scene: "Map", dwell_sec: 12 + (i % 4) * 3 },
          3,
        )
        pushEvent(
          "input",
          "map_click",
          "Map",
          {
            norm_x: clampNorm(0.51 + jitter(7)),
            norm_y: clampNorm(0.56 + jitter(8)),
            target_type: "floor",
            target_id: "2층",
            unlocked: false,
          },
          2,
        )
        if (i === 2) {
          pushEvent(
            "input",
            "map_click",
            "Map",
            {
              norm_x: clampNorm(0.68 + jitter(9)),
              norm_y: clampNorm(0.76 + jitter(10)),
              target_type: "floor",
              target_id: "3층",
              unlocked: false,
            },
            2,
          )
        }
        pushEvent(
          "navigation",
          "scene_transition",
          "Gallery",
          { from_scene: "Map", to_scene: "Gallery", dwell_sec: 10 + (i % 3) * 2 },
          3,
        )
      } else {
        pushEvent(
          "navigation",
          "scene_transition",
          "Gallery",
          { from_scene: "Kitchen", to_scene: "Gallery", dwell_sec: 19 + (i % 4) * 3 },
          4,
        )
      }
      pushEvent(
        "funnel",
        "funnel_checkpoint",
        "Gallery",
        { checkpoint: "room_first_enter", detail: "Gallery", session_elapsed_sec: elapsed },
        0,
      )
      if (i < 6) {
        pushEvent(
          "navigation",
          "locked_door_click",
          "Gallery",
          {
            room_id: "Gallery",
            door_id: "gallery_second_floor_door",
          },
          2,
        )
      }
    }

    // 6. Floor 2 Unlock Ready (6/12 = 50%)
    if (i < 6) {
      pushEvent(
        "funnel",
        "funnel_checkpoint",
        "Puzzle",
        {
          checkpoint: "floor2_unlock_ready",
          detail: "4/4",
          session_elapsed_sec: elapsed,
        },
        4,
      )
    }

    // 7. Floor 2 Unlocked (5/12 = 42%) & 8. Demo End (5/12 = 42%)
    if (i < 5) {
      pushEvent(
        "input",
        "map_click",
        "Map",
        {
          norm_x: clampNorm(0.51 + jitter(11)),
          norm_y: clampNorm(0.56 + jitter(12)),
          target_type: "floor",
          target_id: "2층",
          unlocked: true,
        },
        3,
      )
      pushEvent(
        "funnel",
        "funnel_checkpoint",
        "Map",
        {
          checkpoint: "floor2_unlocked",
          detail: "cost=4",
          session_elapsed_sec: elapsed,
        },
        2,
      )
      pushEvent(
        "funnel",
        "funnel_checkpoint",
        "Map",
        {
          checkpoint: "demo_end",
          detail: "",
          session_elapsed_sec: elapsed + 18,
        },
        18,
      )
    }

    // Room clicks, hovers & mouse paths distributed across sessions
    if (i < 4) {
      for (const [roomId, spots] of Object.entries(MOCK_ROOM_SPOTS)) {
        for (const spot of spots) {
          const perSession = Math.max(1, Math.round(spot.count / 4))
          const hoverCount = spot.isHit ? Math.max(perSession, Math.round(perSession * (spot.hoverRatio ?? 1.25))) : 0
          for (let h = 0; h < hoverCount; h++) {
            pushEvent("exploration", "room_hover", roomId, { room_id: roomId, target_id: spot.targetId }, 0)
          }
          for (let c = 0; c < perSession; c++) {
            const jitterX = (((i * 13 + c * 7) % 9) - 4) * 0.008
            const jitterY = (((i * 11 + c * 5) % 9) - 4) * 0.008
            pushEvent(
              "input",
              "room_click",
              roomId,
              {
                room_id: roomId,
                norm_x: clampNorm(spot.x + jitterX),
                norm_y: clampNorm(spot.y + jitterY),
                target_id: spot.targetId,
                is_hit: spot.isHit,
              },
              1,
            )
          }
        }
        const paths = MOCK_ROOM_PATHS[roomId]
        const pathCsv = paths?.[i % paths.length]
        if (pathCsv) {
          pushEvent(
            "periodic",
            "room_mouse_path",
            roomId,
            {
              room_id: roomId,
              sample_count: pathCsv.split(";").length,
              interval_sec: 0.25,
              points_csv: pathCsv,
            },
            2,
          )
        }
      }
    }

    sessions.push({
      session_id: sessionId,
      project_id: projectId,
      build_ids: [MOCK_BUILD_ID],
      versions: [MOCK_VERSION_TAG],
      client_ids: [`mock-tester-${(i % 4) + 1}`],
      first_timestamp_utc: makeIso(sessionStartMs, 0),
      last_timestamp_utc: makeIso(sessionStartMs, elapsed),
      log_count: seq,
      error_count: 0,
    })
  }

  return { sessions, logs }
}
