import {
  ArrowClockwise,
  BookOpen,
  CheckCircle,
  CloudArrowUp,
  FileText,
  FloppyDisk,
  Globe,
  Kanban,
  Sparkle,
  Table,
  Users,
  WarningCircle,
} from "@phosphor-icons/react"
import { useCallback, useEffect, useMemo, useState } from "react"
import initialSotJson from "../../data/story-l10n.json"
import {
  MAIN_CHARACTERS,
  NOVEL_CHAPTERS,
  PLOT_PARTS,
  WORK_INFO,
} from "../l10n/novelaData"
import "./l10n-workspace.css"

type LocaleCode = "ko-KR" | "en-US" | "ja-JP" | "zh-Hans" | "zh-Hant"
type NavSection =
  | "details"
  | "characters"
  | "plot"
  | "novel"
  | "story-table"
  | "puzzle-table"
  | "all-unity-keys"

interface StoryCutsceneRow {
  section: string
  status: string
  id: string
  room: string
  trigger: string
  cutscene: string
  note: string
  dialogue: string
  remarks: string
}

interface SystemDialogueRow {
  status: string
  id: string
  condition: string
  dialogue: string
  remarks: string
}

interface PuzzleToastRow {
  floor: string
  status: string
  scene: string
  puzzleId: string
  targetObject: string
  character: string
  l10nKey: string
  toastKo: string
}

interface RosterMember {
  code: string
  name: string
  category: "가족 구성원" | "고용인" | "조문객"
  relationOrRole: string
  age: string
  location: string
}

interface L10nStateResponse {
  locales: LocaleCode[]
  sourceOfTruthPath: string
  unityL10nDir: string
  totalUnityKeys: number
  updatedAt: string
  coreMarkdown: string
  storyCutsceneRows: StoryCutsceneRow[]
  systemDialogueRows: SystemDialogueRow[]
  puzzleToastRows: PuzzleToastRow[]
  mansionRoster: RosterMember[]
  translations: Record<string, Partial<Record<LocaleCode, string>>>
  unityStrings: Record<string, { id: string; values: Record<LocaleCode, string> }>
}

const LOCALE_LABELS: Record<LocaleCode, string> = {
  "ko-KR": "한국어 (ko-KR)",
  "en-US": "English (en-US)",
  "ja-JP": "日本語 (ja-JP)",
  "zh-Hans": "简体中文 (zh-Hans)",
  "zh-Hant": "繁體中文 (zh-Hant)",
}

const FALLBACK_STATE: L10nStateResponse = {
  locales: ["ko-KR", "en-US", "ja-JP", "zh-Hans", "zh-Hant"],
  sourceOfTruthPath: "data/story-l10n.json",
  unityL10nDir:
    "C:\\Users\\JUNGLE\\unity\\vanishing-mansion-epic-jungle\\Assets\\Localization\\Tables",
  totalUnityKeys: 0,
  updatedAt: initialSotJson.updatedAt,
  coreMarkdown: initialSotJson.coreMarkdown,
  storyCutsceneRows: initialSotJson.storyCutsceneRows as StoryCutsceneRow[],
  systemDialogueRows: initialSotJson.systemDialogueRows as SystemDialogueRow[],
  puzzleToastRows: initialSotJson.puzzleToastRows as PuzzleToastRow[],
  mansionRoster: initialSotJson.mansionRoster as RosterMember[],
  translations: (initialSotJson.translations ?? {}) as Record<
    string,
    Partial<Record<LocaleCode, string>>
  >,
  unityStrings: {},
}

const STORY_FLOW_ORDER: ReadonlyArray<{
  key: string
  label: string
  match: (section: string, room: string) => boolean
}> = [
  { key: "IntroLetter", label: "IntroLetter — 인트로 편지", match: (_, r) => r.includes("인트로 편지") },
  { key: "IntroMap", label: "IntroMap — 인트로 대문 앞", match: (_, r) => r.includes("대문") },
  { key: "F1_Lobby", label: "Floor 1 · Lobby (로비)", match: (s, r) => s.startsWith("1층") && r.includes("로비") },
  { key: "F1_Dining", label: "Floor 1 · DiningRoom (식당)", match: (s, r) => s.startsWith("1층") && r.includes("식당") },
  { key: "F1_Salon", label: "Floor 1 · Salon (응접실)", match: (s, r) => s.startsWith("1층") && r.includes("응접실") },
  { key: "F1_Summary", label: "Floor 1 · 1층 요약 / 공통", match: (s, r) => s.startsWith("1층") && r === "1층" },
  { key: "F2_Hallway", label: "Floor 2 · Hallway (복도)", match: (s, r) => s.startsWith("2층") && r.includes("복도") },
  { key: "F2_Bookroom", label: "Floor 2 · Bookroom (서재)", match: (s, r) => s.startsWith("2층") && r.includes("서재") },
  { key: "F2_Gallery", label: "Floor 2 · Gallery (화랑)", match: (s, r) => s.startsWith("2층") && r.includes("화랑") },
  { key: "F2_Summary", label: "Floor 2 · 2층 요약 / 공통", match: (s, r) => s.startsWith("2층") && r === "2층" },
  { key: "F3_Observatory", label: "Floor 3 · Observatory (천체 관측실)", match: (s, r) => s.startsWith("3층") && r.includes("천체") },
  { key: "F3_PrivateStudy", label: "Floor 3 · PrivateStudy (개인 작업실)", match: (s, r) => s.startsWith("3층") && r.includes("작업실") },
  { key: "F3_Attic", label: "Floor 3 · Attic (다락방)", match: (s, r) => s.startsWith("3층") && r.includes("다락방") },
  { key: "F3_Summary", label: "Floor 3 · 3층 요약 / 공통", match: (s, r) => s.startsWith("3층") && r === "3층" },
  { key: "Garden1", label: "Garden · GardenSection1 (정원 1구역)", match: (_, r) => r.includes("정원 1") },
  { key: "Garden2", label: "Garden · GardenSection2 (정원 2구역 온실)", match: (_, r) => r.includes("정원 2") || r.includes("온실") },
  { key: "Chapel_Nave", label: "Chapel · Nave (예배당 본당)", match: (_, r) => r.includes("본당") },
  { key: "Chapel_Priest", label: "Chapel · PriestRoom (사제 개인실)", match: (_, r) => r.includes("사제") },
  { key: "Basement", label: "HiddenBasement · 숨겨진 제단 & 엔딩", match: (s, r) => s.startsWith("지하실") || r.includes("제단") || r.includes("엔딩") },
]

function decodeIfEscaped(text: string): string {
  if (!text.includes("\\u")) return text
  return text
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
    .replace(/\\n/g, "\n")
    .replace(/\\"/g, '"')
}

function renderInlineMarkdown(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g)
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="mono"
          style={{
            padding: "1px 5px",
            borderRadius: "4px",
            background: "var(--bg-subtle)",
            fontSize: "0.9em",
          }}
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={idx}>{part.slice(1, -1)}</em>
    }
    return part
  })
}

function MarkdownPreview({ markdown }: { markdown: string }) {
  const lines = markdown.split(/\r?\n/)
  const nodes: React.ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i] ?? ""
    const trimmed = line.trim()

    if (!trimmed) {
      i++
      continue
    }
    if (trimmed === "---") {
      nodes.push(
        <hr
          key={`hr-${i}`}
          style={{ border: 0, borderTop: "1px solid var(--border-subtle)", margin: "12px 0" }}
        />,
      )
      i++
      continue
    }
    if (trimmed.startsWith("#### ")) {
      nodes.push(
        <h5 key={`h5-${i}`} style={{ margin: "12px 0 6px", fontSize: "13px", fontWeight: 700 }}>
          {renderInlineMarkdown(trimmed.slice(5))}
        </h5>,
      )
      i++
      continue
    }
    if (trimmed.startsWith("### ")) {
      nodes.push(
        <h4 key={`h4-${i}`} style={{ margin: "14px 0 6px", fontSize: "14px", fontWeight: 700 }}>
          {renderInlineMarkdown(trimmed.slice(4))}
        </h4>,
      )
      i++
      continue
    }
    if (trimmed.startsWith("## ")) {
      nodes.push(
        <h3
          key={`h3-${i}`}
          style={{
            margin: "16px 0 8px",
            fontSize: "15px",
            fontWeight: 700,
            color: "var(--text-primary)",
          }}
        >
          {renderInlineMarkdown(trimmed.slice(3))}
        </h3>,
      )
      i++
      continue
    }
    if (trimmed.startsWith("# ")) {
      nodes.push(
        <h2 key={`h2-${i}`} style={{ margin: "4px 0 10px", fontSize: "17px", fontWeight: 700 }}>
          {renderInlineMarkdown(trimmed.slice(2))}
        </h2>,
      )
      i++
      continue
    }
    if (trimmed.startsWith("> ")) {
      const quoteLines: string[] = []
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("> ")) {
        quoteLines.push((lines[i] ?? "").trim().slice(2))
        i++
      }
      nodes.push(
        <blockquote
          key={`bq-${i}`}
          style={{
            margin: "8px 0",
            padding: "8px 12px",
            borderLeft: "3px solid var(--accent)",
            background: "var(--bg-subtle)",
            borderRadius: "0 6px 6px 0",
            fontSize: "12.5px",
            lineHeight: 1.6,
          }}
        >
          {quoteLines.map((ql, qIdx) => (
            <div key={qIdx}>{renderInlineMarkdown(ql)}</div>
          ))}
        </blockquote>,
      )
      continue
    }
    if (trimmed.startsWith("|")) {
      const tableLines: string[] = []
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("|")) {
        tableLines.push((lines[i] ?? "").trim())
        i++
      }
      const parseRow = (r: string) =>
        r
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim())
      const headerCells = tableLines[0] ? parseRow(tableLines[0]) : []
      const bodyRows = tableLines
        .slice(1)
        .filter((r) => !/^\|\s*:?-+:?\s*\|/.test(r))
        .map(parseRow)
      nodes.push(
        <div key={`tbl-${i}`} className="l10n-table-wrap" style={{ margin: "10px 0" }}>
          <table className="l10n-table">
            <thead>
              <tr>
                {headerCells.map((hc, cIdx) => (
                  <th key={cIdx}>{renderInlineMarkdown(hc)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((br, rIdx) => (
                <tr key={rIdx}>
                  {br.map((cell, cIdx) => (
                    <td key={cIdx}>{renderInlineMarkdown(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      )
      continue
    }
    if (/^[-*]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      const items: string[] = []
      while (
        i < lines.length &&
        (/^[-*]\s+/.test((lines[i] ?? "").trim()) || /^\d+\.\s+/.test((lines[i] ?? "").trim()))
      ) {
        items.push((lines[i] ?? "").trim().replace(/^([-*]|\d+\.)\s+/, ""))
        i++
      }
      nodes.push(
        <ul
          key={`ul-${i}`}
          style={{ margin: "6px 0 10px", paddingLeft: "18px", fontSize: "13px", lineHeight: 1.65 }}
        >
          {items.map((it, itIdx) => (
            <li key={itIdx} style={{ marginBottom: "4px" }}>
              {renderInlineMarkdown(it)}
            </li>
          ))}
        </ul>,
      )
      continue
    }

    nodes.push(
      <p key={`p-${i}`} style={{ margin: "6px 0", fontSize: "13px", lineHeight: 1.65 }}>
        {renderInlineMarkdown(trimmed)}
      </p>,
    )
    i++
  }

  return <div>{nodes}</div>
}

export function L10nWorkspaceView() {
  const [section, setSection] = useState<NavSection>("story-table")
  const [locale, setLocale] = useState<LocaleCode>("ko-KR")
  const [data, setData] = useState<L10nStateResponse>(FALLBACK_STATE)
  const [apiConnected, setApiConnected] = useState<boolean>(false)
  const [busy, setBusy] = useState(false)
  const [banner, setBanner] = useState("")
  const [warnMsg, setWarnMsg] = useState("")

  const [drafts, setDrafts] = useState<Record<string, Partial<Record<LocaleCode, string>>>>({})
  const [searchQuery, setSearchQuery] = useState("")
  const [storyFloorFilter, setStoryFloorFilter] = useState("전체")
  const [puzzleFloorFilter, setPuzzleFloorFilter] = useState("전체")
  const [unityPrefixFilter, setUnityPrefixFilter] = useState("전체")
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})
  const [rosterFilter, setRosterFilter] = useState<"전체" | "가족 구성원" | "고용인" | "조문객">(
    "전체",
  )
  const [selectedChapterId, setSelectedChapterId] = useState(NOVEL_CHAPTERS[0]?.id ?? "ch0")
  const [chapterEdits, setChapterEdits] = useState<Record<string, string>>({})

  const loadState = useCallback(async () => {
    try {
      const res = await fetch("/api/l10n/state")
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = (await res.json()) as L10nStateResponse
      setData(json)
      setApiConnected(true)
      setWarnMsg("")
    } catch {
      setApiConnected(false)
      setWarnMsg(
        "로컬 API(/api/l10n/state)에 연결되지 않아 내장된 story-l10n.json 스냅샷으로 표시 중입니다. Unity 일괄 적용을 사용하려면 unity-dashboard 서버를 재시작해 주세요.",
      )
    }
  }, [])

  useEffect(() => {
    void loadState()
  }, [loadState])

  const getLocalizedValue = useCallback(
    (key: string, fallbackKo: string, targetLocale: LocaleCode): string => {
      const draftVal = drafts[key]?.[targetLocale]
      if (draftVal !== undefined) return draftVal
      const sotVal = data.translations?.[key]?.[targetLocale]
      if (sotVal !== undefined && sotVal !== "") return sotVal
      const unityVal = data.unityStrings[key]?.values[targetLocale]
      if (unityVal !== undefined && unityVal !== "") return decodeIfEscaped(unityVal)
      if (targetLocale === "ko-KR") return fallbackKo
      return ""
    },
    [data, drafts],
  )

  const setLocalizedDraft = (key: string, targetLocale: LocaleCode, value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...(prev[key] ?? {}), [targetLocale]: value },
    }))
  }

  const resolveRowUnityKeys = useCallback(
    (row: StoryCutsceneRow): string[] => {
      if (row.id === "dialogue.intro.letter.dialogue.0~1b" || row.id === "intro.letter.dialogue.0~1b") {
        return [
          "dialogue.intro.letter.dialogue.0",
          "dialogue.intro.letter.dialogue.1",
          "dialogue.intro.letter.dialogue.1b",
        ]
      }
      if (data.unityStrings[row.id]) {
        return [row.id]
      }
      const prefix = `dialogue.${row.id}.line.`
      const matched = Object.keys(data.unityStrings)
        .filter((k) => k.startsWith(prefix))
        .sort((a, b) => {
          const na = Number.parseInt(a.slice(prefix.length), 10)
          const nb = Number.parseInt(b.slice(prefix.length), 10)
          return (Number.isNaN(na) ? 999 : na) - (Number.isNaN(nb) ? 999 : nb)
        })
      if (matched.length > 0) return matched
      return [`dialogue.${row.id}.line.0`]
    },
    [data.unityStrings],
  )

  const allManagedEntries = useMemo(() => {
    const entries: Array<{ key: string; fallbackKo: string }> = []
    for (const row of data.storyCutsceneRows) {
      if (!row.id) continue
      const keys = resolveRowUnityKeys(row)
      for (const k of keys) {
        entries.push({ key: k, fallbackKo: keys.length === 1 ? row.dialogue : "" })
      }
    }
    for (const row of data.systemDialogueRows) {
      if (row.id) entries.push({ key: `dialogue.${row.id}.line.0`, fallbackKo: row.dialogue })
    }
    for (const row of data.puzzleToastRows) {
      entries.push({ key: row.l10nKey, fallbackKo: row.toastKo })
    }
    const existingKeys = new Set(entries.map((e) => e.key))
    for (const key of Object.keys(data.unityStrings)) {
      if (!existingKeys.has(key)) {
        entries.push({ key, fallbackKo: "" })
      }
    }
    return entries
  }, [data, resolveRowUnityKeys])

  const pendingDraftCount = useMemo(
    () => Object.values(drafts).reduce((acc, rec) => acc + Object.keys(rec).length, 0),
    [drafts],
  )

  const handleSaveJson = async () => {
    setBusy(true)
    setBanner("")
    try {
      const entries = Object.entries(drafts).map(([key, values]) => ({ key, values }))
      const res = await fetch("/api/l10n/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ entries }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setBanner(`Source of Truth (data/story-l10n.json) 저장 완료 (${entries.length}개 키)`)
      setDrafts({})
      await loadState()
    } catch (err) {
      setWarnMsg(`저장 실패: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(false)
    }
  }

  const handleApplyToUnity = async (mode: "single" | "all") => {
    setBusy(true)
    setBanner("")
    try {
      const localesToBuild: LocaleCode[] = mode === "all" ? data.locales : [locale]
      const payloadEntries = allManagedEntries.map(({ key, fallbackKo }) => {
        const values: Partial<Record<LocaleCode, string>> = {}
        for (const loc of localesToBuild) {
          const val = getLocalizedValue(key, fallbackKo, loc)
          if (val !== "" || drafts[key]?.[loc] !== undefined) {
            values[loc] = val
          }
        }
        return { key, values }
      })

      const res = await fetch("/api/l10n/apply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode, locale, entries: payloadEntries }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const result = (await res.json()) as {
        updatedLocales: string[]
        addedKeysCount: number
        updatedEntries: number
      }
      setBanner(
        `Unity MainTable 적용 완료 — 언어: ${result.updatedLocales.join(", ")} | 신규 키 ${result.addedKeysCount}개 | 반영 ${result.updatedEntries}건`,
      )
      setDrafts({})
      await loadState()
    } catch (err) {
      setWarnMsg(`Unity 적용 실패: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(false)
    }
  }

  const storySections = useMemo(() => {
    const set = new Set<string>(["전체"])
    for (const r of data.storyCutsceneRows) {
      const short = r.section.split("—")[0]?.trim() || r.section
      if (short) set.add(short)
    }
    return Array.from(set)
  }, [data.storyCutsceneRows])

  const puzzleFloors = useMemo(() => {
    const set = new Set<string>(["전체"])
    for (const r of data.puzzleToastRows) {
      const short = r.floor.split("—")[0]?.trim() || r.floor
      if (short) set.add(short)
    }
    return Array.from(set)
  }, [data.puzzleToastRows])

  const filteredStoryRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return data.storyCutsceneRows.filter((r) => {
      if (storyFloorFilter !== "전체" && !r.section.startsWith(storyFloorFilter)) return false
      if (!q) return true
      return (
        r.id.toLowerCase().includes(q) ||
        r.room.toLowerCase().includes(q) ||
        r.dialogue.toLowerCase().includes(q) ||
        r.trigger.toLowerCase().includes(q)
      )
    })
  }, [data.storyCutsceneRows, storyFloorFilter, searchQuery])

  const expandedStoryRows = useMemo(() => {
    const out: Array<{
      rowKey: string
      l10nKey: string
      assetId: string
      section: string
      status: string
      room: string
      trigger: string
      note: string
      remarks: string
      fallbackKo: string
    }> = []
    for (const row of filteredStoryRows) {
      const keys = resolveRowUnityKeys(row)
      const splitLines = row.dialogue
        .split(/\r?\n/)
        .map((l) =>
          l
            .replace(/^#\d+\s*\[[^\]]+\]\s*(?:\[[^\]]+\]\s*)?/, "")
            .replace(/^"|"$/g, "")
            .trim(),
        )
        .filter(Boolean)
      for (let idx = 0; idx < keys.length; idx++) {
        const l10nKey = keys[idx] ?? `dialogue.${row.id}.line.${idx}`
        out.push({
          rowKey: `${row.section}-${l10nKey}`,
          l10nKey,
          assetId: row.id,
          section: row.section,
          status: row.status,
          room: row.room,
          trigger: row.trigger,
          note: row.note,
          remarks: row.remarks,
          fallbackKo: keys.length === 1 ? row.dialogue : (splitLines[idx] ?? ""),
        })
      }
    }
    return out
  }, [filteredStoryRows, resolveRowUnityKeys])

  const groupedStoryRows = useMemo(() => {
    const groups = new Map<string, { key: string; label: string; rows: typeof expandedStoryRows }>()
    for (const def of STORY_FLOW_ORDER) {
      groups.set(def.key, { key: def.key, label: def.label, rows: [] })
    }
    const other: { key: string; label: string; rows: typeof expandedStoryRows } = {
      key: "Other",
      label: "기타",
      rows: [],
    }
    for (const row of expandedStoryRows) {
      const matched = STORY_FLOW_ORDER.find((def) => def.match(row.section, row.room))
      if (matched) {
        groups.get(matched.key)?.rows.push(row)
      } else {
        other.rows.push(row)
      }
    }
    const ordered = Array.from(groups.values()).filter((g) => g.rows.length > 0)
    if (other.rows.length > 0) ordered.push(other)
    return ordered
  }, [expandedStoryRows])

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const setAllGroupsCollapsed = (collapsed: boolean) => {
    const next: Record<string, boolean> = {}
    for (const g of groupedStoryRows) {
      next[g.key] = collapsed
    }
    setCollapsedGroups(next)
  }

  const filteredPuzzleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return data.puzzleToastRows.filter((r) => {
      if (puzzleFloorFilter !== "전체" && !r.floor.startsWith(puzzleFloorFilter)) return false
      if (!q) return true
      return (
        r.puzzleId.toLowerCase().includes(q) ||
        r.scene.toLowerCase().includes(q) ||
        r.targetObject.toLowerCase().includes(q) ||
        r.character.toLowerCase().includes(q) ||
        r.toastKo.toLowerCase().includes(q)
      )
    })
  }, [data.puzzleToastRows, puzzleFloorFilter, searchQuery])

  const unityPrefixOptions = useMemo(() => {
    const counts = new Map<string, number>()
    for (const key of Object.keys(data.unityStrings)) {
      const prefix = key.includes(".") ? `${key.split(".")[0]}.` : "기타"
      counts.set(prefix, (counts.get(prefix) ?? 0) + 1)
    }
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([p]) => p)
    return ["전체", ...sorted]
  }, [data.unityStrings])

  const filteredAllUnityKeys = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return Object.keys(data.unityStrings)
      .sort((a, b) => a.localeCompare(b))
      .filter((key) => {
        if (unityPrefixFilter !== "전체") {
          const prefix = key.includes(".") ? `${key.split(".")[0]}.` : "기타"
          if (prefix !== unityPrefixFilter) return false
        }
        if (!q) return true
        const val = getLocalizedValue(key, "", locale).toLowerCase()
        return key.toLowerCase().includes(q) || val.includes(q)
      })
  }, [data.unityStrings, unityPrefixFilter, searchQuery, getLocalizedValue, locale])

  const filteredRoster = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return data.mansionRoster.filter((m) => {
      if (rosterFilter !== "전체" && m.category !== rosterFilter) return false
      if (!q) return true
      return (
        m.name.toLowerCase().includes(q) ||
        m.relationOrRole.toLowerCase().includes(q) ||
        m.location.toLowerCase().includes(q)
      )
    })
  }, [data.mansionRoster, rosterFilter, searchQuery])

  const activeChapter =
    NOVEL_CHAPTERS.find((c) => c.id === selectedChapterId) ?? NOVEL_CHAPTERS[0]
  const activeChapterText = activeChapter
    ? (chapterEdits[activeChapter.id] ?? activeChapter.body)
    : ""

  return (
    <div className="l10n-shell">
      {/* Novela-style Left Sidebar */}
      <aside className="l10n-sidebar" aria-label="Story & L10N Navigation">
        <div className="l10n-ws-header">
          <div className="l10n-ws-title">{WORK_INFO.title}</div>
          <div className="l10n-ws-sub">
            Source of Truth · {apiConnected ? `Unity ${data.totalUnityKeys} keys` : "Snapshot"}
          </div>
        </div>

        <div className="l10n-nav-group">
          <div className="l10n-nav-label">작품 기획</div>
          <button
            type="button"
            className="l10n-nav-item"
            aria-current={section === "details" ? "page" : undefined}
            onClick={() => setSection("details")}
          >
            <span className="l10n-nav-item-left">
              <Sparkle size={15} />
              <span className="l10n-nav-item-text">작품 정보 · 세계관</span>
            </span>
          </button>
          <button
            type="button"
            className="l10n-nav-item"
            aria-current={section === "characters" ? "page" : undefined}
            onClick={() => setSection("characters")}
          >
            <span className="l10n-nav-item-left">
              <Users size={15} />
              <span className="l10n-nav-item-text">등장인물</span>
            </span>
            <span className="l10n-badge">
              {MAIN_CHARACTERS.length}/{data.mansionRoster.length}
            </span>
          </button>
          <button
            type="button"
            className="l10n-nav-item"
            aria-current={section === "plot" ? "page" : undefined}
            onClick={() => setSection("plot")}
          >
            <span className="l10n-nav-item-left">
              <Kanban size={15} />
              <span className="l10n-nav-item-text">플롯 보드</span>
            </span>
            <span className="l10n-badge">{PLOT_PARTS.length}</span>
          </button>
        </div>

        <div className="l10n-nav-group">
          <div className="l10n-nav-label">게임 · L10N (Unity)</div>
          <button
            type="button"
            className="l10n-nav-item"
            aria-current={section === "story-table" ? "page" : undefined}
            onClick={() => setSection("story-table")}
          >
            <span className="l10n-nav-item-left">
              <Table size={15} />
              <span className="l10n-nav-item-text">스토리 컷씬 표</span>
            </span>
            <span className="l10n-badge">
              {data.storyCutsceneRows.length + data.systemDialogueRows.length}
            </span>
          </button>
          <button
            type="button"
            className="l10n-nav-item"
            aria-current={section === "puzzle-table" ? "page" : undefined}
            onClick={() => setSection("puzzle-table")}
          >
            <span className="l10n-nav-item-left">
              <Table size={15} />
              <span className="l10n-nav-item-text">퍼즐 토스트 · 인물 표</span>
            </span>
            <span className="l10n-badge">{data.puzzleToastRows.length}</span>
          </button>
          <button
            type="button"
            className="l10n-nav-item"
            aria-current={section === "all-unity-keys" ? "page" : undefined}
            onClick={() => setSection("all-unity-keys")}
          >
            <span className="l10n-nav-item-left">
              <Globe size={15} />
              <span className="l10n-nav-item-text">전체 Unity L10N 키</span>
            </span>
            <span className="l10n-badge">{Object.keys(data.unityStrings).length}</span>
          </button>
        </div>

        <div className="l10n-nav-group">
          <div className="l10n-nav-label">문서 (소설 초안)</div>
          {NOVEL_CHAPTERS.map((ch) => (
            <button
              key={ch.id}
              type="button"
              className="l10n-nav-item"
              aria-current={section === "novel" && selectedChapterId === ch.id ? "page" : undefined}
              onClick={() => {
                setSelectedChapterId(ch.id)
                setSection("novel")
              }}
            >
              <span className="l10n-nav-item-left">
                <FileText size={14} />
                <span className="l10n-nav-item-text">{ch.title}</span>
              </span>
            </button>
          ))}
        </div>
      </aside>

      {/* Main Content */}
      <div className="l10n-main">
        <div className="l10n-topbar">
          <div className="l10n-topbar-left">
            <input
              type="search"
              className="l10n-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ID, 방, 인물, 대사 검색..."
            />
            {pendingDraftCount > 0 && (
              <span className="l10n-badge" style={{ color: "var(--warn)" }}>
                미저장 {pendingDraftCount}건
              </span>
            )}
          </div>

          <div className="l10n-topbar-actions">
            <label style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <Globe size={15} />
              <select
                className="l10n-select"
                value={locale}
                onChange={(e) => setLocale(e.target.value as LocaleCode)}
              >
                {(Object.keys(LOCALE_LABELS) as LocaleCode[]).map((code) => (
                  <option key={code} value={code}>
                    {LOCALE_LABELS[code]}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              className="l10n-btn"
              disabled={busy || !apiConnected || pendingDraftCount === 0}
              onClick={() => void handleSaveJson()}
            >
              <FloppyDisk size={15} />
              저장 (JSON)
            </button>

            <button
              type="button"
              className="l10n-btn l10n-btn-accent"
              disabled={busy || !apiConnected}
              onClick={() => void handleApplyToUnity("single")}
            >
              <CloudArrowUp size={15} />
              선택 언어({locale}) 적용
            </button>

            <button
              type="button"
              className="l10n-btn l10n-btn-primary"
              disabled={busy || !apiConnected}
              onClick={() => void handleApplyToUnity("all")}
            >
              <CloudArrowUp size={15} weight="bold" />
              모든 언어 일괄 적용
            </button>

            <button
              type="button"
              className="l10n-btn"
              onClick={() => void loadState()}
              title="다시 불러오기"
            >
              <ArrowClockwise size={15} />
            </button>
          </div>
        </div>

        <div className="l10n-body">
          {banner && (
            <div className="l10n-banner l10n-banner-ok">
              <CheckCircle size={17} weight="fill" />
              <span>{banner}</span>
            </div>
          )}
          {warnMsg && (
            <div className="l10n-banner l10n-banner-warn">
              <WarningCircle size={17} weight="fill" />
              <span>{warnMsg}</span>
            </div>
          )}

          {/* 1. Details & Worldbuilding */}
          {section === "details" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1.2fr", gap: "16px" }}>
              <div className="l10n-card">
                <h3 className="l10n-card-title">{WORK_INFO.title}</h3>
                <p style={{ margin: "0 0 12px 0", fontSize: "13.5px", lineHeight: 1.7 }}>
                  {WORK_INFO.synopsis}
                </p>
                <div className="l10n-pills">
                  {WORK_INFO.tags.map((t) => (
                    <span key={t} className="l10n-pill" aria-pressed="true">
                      #{t}
                    </span>
                  ))}
                </div>
              </div>
              <div className="l10n-card">
                <h3 className="l10n-card-title">핵심 배경 · 어투 가이드 · 혜성 주기 타임라인</h3>
                <div style={{ maxHeight: "660px", overflowY: "auto", paddingRight: "4px" }}>
                  <MarkdownPreview markdown={data.coreMarkdown} />
                </div>
              </div>
            </div>
          )}

          {/* 2. Characters */}
          {section === "characters" && (
            <>
              <div className="l10n-card">
                <h3 className="l10n-card-title">주요 인물 ({MAIN_CHARACTERS.length}명)</h3>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
                    gap: "12px",
                  }}
                >
                  {MAIN_CHARACTERS.map((ch) => (
                    <div
                      key={ch.id}
                      style={{
                        padding: "12px 14px",
                        borderRadius: "8px",
                        border: "1px solid var(--border-subtle)",
                        background: "var(--bg-canvas)",
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px",
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: "14px" }}>{ch.name}</div>
                      <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                        {ch.summary}
                      </div>
                      <div className="l10n-pills">
                        {ch.tags.map((t) => (
                          <span key={t} className="l10n-pill" aria-pressed="true">
                            #{t}
                          </span>
                        ))}
                      </div>
                      {ch.blocks.map((b) => (
                        <div
                          key={b.title}
                          style={{
                            padding: "8px 10px",
                            borderRadius: "6px",
                            background: "var(--bg-surface)",
                            border: "1px solid var(--border-subtle)",
                            fontSize: "12px",
                            lineHeight: 1.5,
                          }}
                        >
                          <strong>{b.title}</strong>
                          <div style={{ marginTop: "2px", color: "var(--text-secondary)" }}>
                            {b.content}
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>

              <div className="l10n-card">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "8px",
                    marginBottom: "12px",
                  }}
                >
                  <h3 className="l10n-card-title" style={{ margin: 0 }}>
                    1826.09.22 저택 전체 인물표 ({filteredRoster.length}명)
                  </h3>
                  <div className="l10n-pills">
                    {(["전체", "가족 구성원", "고용인", "조문객"] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        className="l10n-pill"
                        aria-pressed={rosterFilter === cat}
                        onClick={() => setRosterFilter(cat)}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="l10n-table-wrap" style={{ maxHeight: "460px", overflowY: "auto" }}>
                  <table className="l10n-table">
                    <thead>
                      <tr>
                        <th>코드</th>
                        <th>이름</th>
                        <th>분류</th>
                        <th>촌수 / 직책 / 신분</th>
                        <th>연령</th>
                        <th>1826.09.22 위치</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRoster.map((m) => (
                        <tr key={m.code}>
                          <td className="mono">{m.code}</td>
                          <td style={{ fontWeight: 600 }}>{m.name}</td>
                          <td>{m.category}</td>
                          <td>{m.relationOrRole}</td>
                          <td>{m.age}</td>
                          <td style={{ color: "var(--text-secondary)" }}>{m.location}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* 3. Plot Board */}
          {section === "plot" && (
            <div className="l10n-plot-board">
              {PLOT_PARTS.map((part) => (
                <div key={part.id} className="l10n-plot-col">
                  <div style={{ fontWeight: 700, fontSize: "13.5px" }}>{part.title}</div>
                  {part.blocks.map((b) => (
                    <div key={b.title} className="l10n-plot-card">
                      <div style={{ fontWeight: 600, fontSize: "13px", marginBottom: "4px" }}>
                        {b.title}
                      </div>
                      <div style={{ fontSize: "12.5px", lineHeight: 1.55, color: "var(--text-secondary)" }}>
                        {b.summary}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {/* 4. Novel Draft Editor */}
          {section === "novel" && activeChapter && (
            <div className="l10n-novel-page">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <BookOpen size={18} />
                  <h2 style={{ margin: 0, fontSize: "18px" }}>{activeChapter.title}</h2>
                </div>
                <span className="l10n-badge">{activeChapterText.length.toLocaleString()} 자</span>
              </div>
              <textarea
                className="l10n-textarea"
                rows={20}
                value={activeChapterText}
                onChange={(e) =>
                  setChapterEdits((prev) => ({ ...prev, [activeChapter.id]: e.target.value }))
                }
                style={{ fontSize: "14.5px", lineHeight: 1.85, padding: "14px 16px" }}
              />
            </div>
          )}

          {/* 5. Story Cutscene & System Dialogue Table */}
          {section === "story-table" && (
            <>
              <div className="l10n-card">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "10px",
                    marginBottom: "12px",
                  }}
                >
                  <h3 className="l10n-card-title" style={{ margin: 0 }}>
                    스토리 컷씬 표 ({expandedStoryRows.length}개 키) — {LOCALE_LABELS[locale]}
                  </h3>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <div className="l10n-pills">
                      {storySections.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          className="l10n-pill"
                          aria-pressed={storyFloorFilter === sec}
                          onClick={() => setStoryFloorFilter(sec)}
                        >
                          {sec}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="l10n-pill"
                      onClick={() => setAllGroupsCollapsed(false)}
                    >
                      모두 펼치기
                    </button>
                    <button
                      type="button"
                      className="l10n-pill"
                      onClick={() => setAllGroupsCollapsed(true)}
                    >
                      모두 접기
                    </button>
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {groupedStoryRows.map((group) => {
                    const isCollapsed = Boolean(collapsedGroups[group.key])
                    const linkedInGroup = group.rows.filter((r) =>
                      Boolean(data.unityStrings[r.l10nKey]),
                    ).length
                    return (
                      <div
                        key={group.key}
                        style={{
                          border: "1px solid var(--border-subtle)",
                          borderRadius: "8px",
                          overflow: "hidden",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => toggleGroup(group.key)}
                          aria-expanded={!isCollapsed}
                          style={{
                            width: "100%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            padding: "10px 14px",
                            border: 0,
                            background: "var(--bg-subtle)",
                            color: "var(--text-primary)",
                            fontSize: "13px",
                            fontWeight: 700,
                            cursor: "pointer",
                            textAlign: "left",
                          }}
                        >
                          <span>
                            {isCollapsed ? "▸ " : "▾ "}
                            {group.label}
                          </span>
                          <span style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
                            <span className="l10n-badge">{group.rows.length}개 키</span>
                            <span
                              className="l10n-badge"
                              style={{
                                color:
                                  linkedInGroup === group.rows.length
                                    ? "var(--ok)"
                                    : "var(--warn)",
                              }}
                            >
                              Unity {linkedInGroup}/{group.rows.length}
                            </span>
                          </span>
                        </button>
                        {!isCollapsed && (
                          <div className="l10n-table-wrap">
                            <table className="l10n-table">
                              <thead>
                                <tr>
                                  <th style={{ width: "84px" }}>상태</th>
                                  <th style={{ width: "220px" }}>L10N Key · 방</th>
                                  <th style={{ minWidth: "460px", width: "48%" }}>
                                    대사 ({locale})
                                  </th>
                                  <th>트리거 · 노트 / 비고</th>
                                </tr>
                              </thead>
                              <tbody>
                                {group.rows.map((row) => {
                                  const inUnity = Boolean(data.unityStrings[row.l10nKey])
                                  const val = getLocalizedValue(row.l10nKey, row.fallbackKo, locale)
                                  const lineCount = Math.min(
                                    8,
                                    Math.max(
                                      2,
                                      Math.ceil(val.length / 46) + val.split("\n").length - 1,
                                    ),
                                  )
                                  return (
                                    <tr key={row.rowKey}>
                                      <td style={{ whiteSpace: "nowrap" }}>
                                        <div>{row.status}</div>
                                        <div
                                          style={{
                                            fontSize: "10.5px",
                                            color: inUnity ? "var(--ok)" : "var(--warn)",
                                          }}
                                        >
                                          {inUnity ? "Unity 연동" : "신규 키"}
                                        </div>
                                      </td>
                                      <td>
                                        <div
                                          className="mono"
                                          style={{ fontSize: "11.5px", fontWeight: 600 }}
                                        >
                                          {row.l10nKey}
                                        </div>
                                        <div
                                          style={{
                                            fontSize: "11.5px",
                                            color: "var(--text-muted)",
                                            marginTop: "2px",
                                          }}
                                        >
                                          {row.room}
                                        </div>
                                      </td>
                                      <td>
                                        <textarea
                                          className="l10n-textarea"
                                          rows={lineCount}
                                          value={val}
                                          onChange={(e) =>
                                            setLocalizedDraft(row.l10nKey, locale, e.target.value)
                                          }
                                          placeholder={`${locale} 번역 입력...`}
                                          style={{ fontSize: "13.5px", lineHeight: 1.55 }}
                                        />
                                      </td>
                                      <td style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                                        <div>{row.trigger}</div>
                                        {(row.note !== "-" || row.remarks) && (
                                          <div
                                            style={{
                                              marginTop: "4px",
                                              color: "var(--text-muted)",
                                            }}
                                          >
                                            {row.note !== "-" ? row.note : row.remarks}
                                          </div>
                                        )}
                                      </td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="l10n-card">
                <h3 className="l10n-card-title">
                  시스템 대사 ({data.systemDialogueRows.length}건) — {LOCALE_LABELS[locale]}
                </h3>
                <div className="l10n-table-wrap">
                  <table className="l10n-table">
                    <thead>
                      <tr>
                        <th>L10N Key / ID</th>
                        <th>상황 · 조건</th>
                        <th style={{ minWidth: "360px" }}>대사 ({locale})</th>
                        <th>비고</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.systemDialogueRows.map((row) => (
                        <tr key={row.id}>
                          <td className="mono">{row.id}</td>
                          <td>{row.condition}</td>
                          <td>
                            <input
                              type="text"
                              className="l10n-input"
                              value={getLocalizedValue(row.id, row.dialogue, locale)}
                              onChange={(e) => setLocalizedDraft(row.id, locale, e.target.value)}
                              placeholder={`${locale} 번역 입력...`}
                            />
                          </td>
                          <td style={{ color: "var(--text-secondary)" }}>{row.remarks}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* 6. Puzzle Toast & Character Table */}
          {section === "puzzle-table" && (
            <div className="l10n-card">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "10px",
                  marginBottom: "12px",
                }}
              >
                <h3 className="l10n-card-title" style={{ margin: 0 }}>
                  퍼즐 ID별 토스트 · 배치 인물 표 ({filteredPuzzleRows.length}개) —{" "}
                  {LOCALE_LABELS[locale]}
                </h3>
                <div className="l10n-pills">
                  {puzzleFloors.map((fl) => (
                    <button
                      key={fl}
                      type="button"
                      className="l10n-pill"
                      aria-pressed={puzzleFloorFilter === fl}
                      onClick={() => setPuzzleFloorFilter(fl)}
                    >
                      {fl}
                    </button>
                  ))}
                </div>
              </div>
              <div className="l10n-table-wrap">
                <table className="l10n-table">
                  <thead>
                    <tr>
                      <th style={{ width: "160px" }}>퍼즐 ID · 씬</th>
                      <th style={{ minWidth: "460px", width: "48%" }}>
                        토스트 잔향 문구 ({locale})
                      </th>
                      <th>배치 인물</th>
                      <th>진입 오브젝트 · L10N Key</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPuzzleRows.map((row) => {
                      const inUnity = Boolean(data.unityStrings[row.l10nKey])
                      return (
                        <tr key={row.puzzleId}>
                          <td style={{ whiteSpace: "nowrap" }}>
                            <div className="mono" style={{ fontWeight: 600 }}>
                              {row.puzzleId}
                            </div>
                            <div style={{ fontSize: "11.5px", color: "var(--text-muted)" }}>
                              {row.scene}
                            </div>
                          </td>
                          <td>
                            <input
                              type="text"
                              className="l10n-input"
                              value={getLocalizedValue(row.l10nKey, row.toastKo, locale)}
                              onChange={(e) =>
                                setLocalizedDraft(row.l10nKey, locale, e.target.value)
                              }
                              placeholder={`${locale} 토스트 번역 입력...`}
                              style={{ fontSize: "13.5px" }}
                            />
                          </td>
                          <td style={{ whiteSpace: "nowrap" }}>{row.character}</td>
                          <td className="mono" style={{ fontSize: "11.5px", color: "var(--text-secondary)" }}>
                            <div>{row.targetObject}</div>
                            <div style={{ color: "var(--text-muted)" }}>
                              {row.l10nKey}{" "}
                              <span style={{ color: inUnity ? "var(--ok)" : "var(--warn)" }}>
                                {inUnity ? "●" : "○"}
                              </span>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {/* 7. All Unity L10N Keys (Auto-synced) */}
          {section === "all-unity-keys" && (
            <div className="l10n-card">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "10px",
                  marginBottom: "12px",
                }}
              >
                <h3 className="l10n-card-title" style={{ margin: 0 }}>
                  전체 Unity L10N 키 ({filteredAllUnityKeys.length} /{" "}
                  {Object.keys(data.unityStrings).length}개) — {LOCALE_LABELS[locale]}
                </h3>
                <div className="l10n-pills">
                  {unityPrefixOptions.map((prefix) => (
                    <button
                      key={prefix}
                      type="button"
                      className="l10n-pill"
                      aria-pressed={unityPrefixFilter === prefix}
                      onClick={() => setUnityPrefixFilter(prefix)}
                    >
                      {prefix}
                    </button>
                  ))}
                </div>
              </div>
              <div className="l10n-table-wrap">
                <table className="l10n-table">
                  <thead>
                    <tr>
                      <th style={{ width: "260px" }}>Unity L10N Key</th>
                      <th style={{ minWidth: "480px", width: "58%" }}>문구 ({locale})</th>
                      <th>한국어 원문 (참고)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAllUnityKeys.map((key) => {
                      const val = getLocalizedValue(key, "", locale)
                      const koRef = getLocalizedValue(key, "", "ko-KR")
                      const lineCount = Math.min(
                        6,
                        Math.max(1, Math.ceil(val.length / 54) + val.split("\n").length - 1),
                      )
                      return (
                        <tr key={key}>
                          <td className="mono" style={{ fontSize: "11.5px", fontWeight: 600 }}>
                            {key}
                          </td>
                          <td>
                            <textarea
                              className="l10n-textarea"
                              rows={lineCount}
                              value={val}
                              onChange={(e) => setLocalizedDraft(key, locale, e.target.value)}
                              placeholder={`${locale} 번역 입력...`}
                              style={{ fontSize: "13px", lineHeight: 1.5 }}
                            />
                          </td>
                          <td
                            style={{
                              fontSize: "12px",
                              color: "var(--text-secondary)",
                              whiteSpace: "pre-wrap",
                            }}
                          >
                            {koRef}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
