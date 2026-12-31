import { existsSync, readFileSync, writeFileSync } from "node:fs"
import type { IncomingMessage, ServerResponse } from "node:http"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { Connect, Plugin } from "vite"

const PLUGIN_DIR = dirname(fileURLToPath(import.meta.url))
const SOT_FILE_PATH = join(PLUGIN_DIR, "data", "story-l10n.json")
const UNITY_L10N_DIR =
  "C:\\Users\\JUNGLE\\unity\\vanishing-mansion-epic-jungle\\Assets\\Localization\\Tables"

export const SUPPORTED_LOCALES = ["ko-KR", "en-US", "ja-JP", "zh-Hans", "zh-Hant"] as const
export type LocaleCode = (typeof SUPPORTED_LOCALES)[number]

interface StoryL10nStore {
  version: number
  updatedAt: string
  coreMarkdown: string
  storyCutsceneRows: unknown[]
  systemDialogueRows: unknown[]
  puzzleToastRows: unknown[]
  mansionRoster: unknown[]
  translations: Record<string, Partial<Record<LocaleCode, string>>>
}

function unescapeUnityYamlString(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    const inner = trimmed.slice(1, -1)
    return inner
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) =>
        String.fromCharCode(Number.parseInt(hex, 16)),
      )
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, "\r")
      .replace(/\\t/g, "\t")
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\")
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'")
  }
  return trimmed
}

function escapeUnityYamlString(value: string): string {
  let out = '"'
  for (let i = 0; i < value.length; i++) {
    const ch = value[i]
    const code = value.charCodeAt(i)
    if (ch === "\\") out += "\\\\"
    else if (ch === '"') out += '\\"'
    else if (ch === "\n") out += "\\n"
    else if (ch === "\r") out += "\\r"
    else if (ch === "\t") out += "\\t"
    else if (code > 127) out += `\\u${code.toString(16).toUpperCase().padStart(4, "0")}`
    else out += ch
  }
  out += '"'
  return out
}

function parseSharedTableData(content: string): Map<string, string> {
  const keyToId = new Map<string, string>()
  const lines = content.split(/\r?\n/)
  let currentId = ""
  for (const line of lines) {
    const mId = line.match(/^\s*-\s*m_Id:\s*(-?\d+)/)
    if (mId?.[1]) {
      currentId = mId[1]
      continue
    }
    const mKey = line.match(/^\s*m_Key:\s*(.+)$/)
    if (mKey?.[1] && currentId) {
      keyToId.set(unescapeUnityYamlString(mKey[1]), currentId)
      currentId = ""
    }
  }
  return keyToId
}

function parseLocaleTableData(content: string): Map<string, string> {
  const idToValue = new Map<string, string>()
  const lines = content.split(/\r?\n/)
  let currentId = ""
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ""
    const mId = line.match(/^\s*-\s*m_Id:\s*(-?\d+)/)
    if (mId?.[1]) {
      currentId = mId[1]
      continue
    }
    const mLoc = line.match(/^\s*m_Localized:\s*(.*)$/)
    if (mLoc && currentId) {
      let combined = (mLoc[1] ?? "").trimEnd()
      // Collect YAML multi-line continuation lines (indented deeper than m_Localized)
      while (i + 1 < lines.length) {
        const nextLine = lines[i + 1] ?? ""
        if (/^\s{6,}\S/.test(nextLine) && !/^\s*m_Metadata:/.test(nextLine)) {
          i++
          if (combined.endsWith("\\")) {
            combined = combined.slice(0, -1) + nextLine.trimStart()
          } else {
            combined = `${combined} ${nextLine.trimStart()}`
          }
        } else {
          break
        }
      }
      idToValue.set(currentId, unescapeUnityYamlString(combined))
      currentId = ""
    }
  }
  return idToValue
}

function readSourceOfTruth(): StoryL10nStore {
  const raw = readFileSync(SOT_FILE_PATH, "utf8")
  const parsed = JSON.parse(raw) as StoryL10nStore
  return {
    ...parsed,
    translations: parsed.translations ?? {},
  }
}

function saveSourceOfTruth(
  updates: {
    entries?: Array<{ key: string; values: Partial<Record<LocaleCode, string>> }>
    coreMarkdown?: string
  },
): StoryL10nStore {
  const store = readSourceOfTruth()
  if (typeof updates.coreMarkdown === "string") {
    store.coreMarkdown = updates.coreMarkdown
  }
  if (Array.isArray(updates.entries)) {
    for (const entry of updates.entries) {
      const key = entry.key.trim()
      if (!key) continue
      const existing = store.translations[key] ?? {}
      for (const loc of SUPPORTED_LOCALES) {
        const val = entry.values[loc]
        if (val !== undefined) {
          existing[loc] = val
        }
      }
      store.translations[key] = existing
    }
  }
  store.updatedAt = new Date().toISOString()
  writeFileSync(SOT_FILE_PATH, `${JSON.stringify(store, null, 2)}\n`, "utf8")
  return store
}

function readUnityL10nState() {
  const sharedPath = join(UNITY_L10N_DIR, "MainTable Shared Data.asset")
  if (!existsSync(sharedPath)) {
    return { unityStrings: {} as Record<string, { id: string; values: Record<LocaleCode, string> }> }
  }
  const sharedText = readFileSync(sharedPath, "utf8")
  const keyToId = parseSharedTableData(sharedText)

  const localeMaps: Record<LocaleCode, Map<string, string>> = {
    "ko-KR": new Map(),
    "en-US": new Map(),
    "ja-JP": new Map(),
    "zh-Hans": new Map(),
    "zh-Hant": new Map(),
  }

  for (const locale of SUPPORTED_LOCALES) {
    const localePath = join(UNITY_L10N_DIR, `MainTable_${locale}.asset`)
    if (existsSync(localePath)) {
      localeMaps[locale] = parseLocaleTableData(readFileSync(localePath, "utf8"))
    }
  }

  const unityStrings: Record<string, { id: string; values: Record<LocaleCode, string> }> = {}
  for (const [key, id] of keyToId.entries()) {
    unityStrings[key] = {
      id,
      values: {
        "ko-KR": localeMaps["ko-KR"].get(id) ?? "",
        "en-US": localeMaps["en-US"].get(id) ?? "",
        "ja-JP": localeMaps["ja-JP"].get(id) ?? "",
        "zh-Hans": localeMaps["zh-Hans"].get(id) ?? "",
        "zh-Hant": localeMaps["zh-Hant"].get(id) ?? "",
      },
    }
  }

  return { unityStrings }
}

interface ApplyEntryInput {
  key: string
  values: Partial<Record<LocaleCode, string>>
}

function applyToUnityTables(
  mode: "single" | "all",
  targetLocale: LocaleCode | undefined,
  entries: ApplyEntryInput[],
) {
  // Always persist to Source of Truth first
  saveSourceOfTruth({ entries })

  const sharedPath = join(UNITY_L10N_DIR, "MainTable Shared Data.asset")
  let sharedText = readFileSync(sharedPath, "utf8")
  const keyToId = parseSharedTableData(sharedText)

  let maxId = 9000000000000n
  for (const idStr of keyToId.values()) {
    try {
      const n = BigInt(idStr)
      if (n > maxId) maxId = n
    } catch {
      // ignore
    }
  }

  const addedKeys: string[] = []
  const newSharedBlocks: string[] = []

  for (const entry of entries) {
    const key = entry.key.trim()
    if (!key) continue
    if (!keyToId.has(key)) {
      maxId += 1n
      const newId = maxId.toString()
      keyToId.set(key, newId)
      addedKeys.push(key)
      newSharedBlocks.push(
        `  - m_Id: ${newId}\n    m_Key: ${key}\n    m_Metadata:\n      m_Items: []`,
      )
    }
  }

  if (newSharedBlocks.length > 0) {
    const metadataIdx = sharedText.indexOf("\n  m_Metadata:\n")
    const keyGenIdx = sharedText.indexOf("  m_KeyGenerator:")
    const insertIdx = metadataIdx >= 0 ? metadataIdx + 1 : keyGenIdx
    const insertText = `${newSharedBlocks.join("\n")}\n`
    if (insertIdx >= 0) {
      sharedText = sharedText.slice(0, insertIdx) + insertText + sharedText.slice(insertIdx)
    } else {
      sharedText = `${sharedText.trimEnd()}\n${insertText}`
    }
    writeFileSync(sharedPath, sharedText, "utf8")
  }

  const localesToUpdate: readonly LocaleCode[] =
    mode === "all" ? SUPPORTED_LOCALES : targetLocale ? [targetLocale] : ["ko-KR"]

  let updatedEntries = 0

  for (const locale of localesToUpdate) {
    const localePath = join(UNITY_L10N_DIR, `MainTable_${locale}.asset`)
    const localeRaw = readFileSync(localePath, "utf8")
    const existingMap = parseLocaleTableData(localeRaw)
    const lines = localeRaw.split(/\r?\n/)

    const idToLocalizedSpan = new Map<string, { start: number; end: number }>()
    let curId = ""
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? ""
      const mId = line.match(/^\s*-\s*m_Id:\s*(-?\d+)/)
      if (mId?.[1]) {
        curId = mId[1]
        continue
      }
      if (curId && /^\s*m_Localized:/.test(line)) {
        const start = i
        let end = i
        while (end + 1 < lines.length) {
          const nextLine = lines[end + 1] ?? ""
          if (/^\s{6,}\S/.test(nextLine) && !/^\s*m_Metadata:/.test(nextLine)) {
            end++
          } else {
            break
          }
        }
        idToLocalizedSpan.set(curId, { start, end })
        i = end
        curId = ""
      }
    }

    const appendedBlocks: string[] = []
    let localeChanged = false
    for (const entry of entries) {
      const key = entry.key.trim()
      const id = keyToId.get(key)
      if (!id) continue
      const val = entry.values[locale]
      if (val === undefined) continue
      const span = idToLocalizedSpan.get(id)
      if (span !== undefined && existingMap.get(id) === val) {
        continue
      }
      const encoded = escapeUnityYamlString(val)
      if (span !== undefined) {
        lines[span.start] = `    m_Localized: ${encoded}`
        for (let k = span.start + 1; k <= span.end; k++) {
          lines[k] = "__DELETE_LINE__"
        }
      } else {
        appendedBlocks.push(
          `  - m_Id: ${id}\n    m_Localized: ${encoded}\n    m_Metadata:\n      m_Items: []`,
        )
      }
      localeChanged = true
      updatedEntries++
    }

    if (!localeChanged) continue

    let nextText = lines.filter((l) => l !== "__DELETE_LINE__").join("\n")
    if (appendedBlocks.length > 0) {
      const refsIdx = nextText.indexOf("  references:")
      const blockStr = `${appendedBlocks.join("\n")}\n`
      if (refsIdx >= 0) {
        nextText = nextText.slice(0, refsIdx) + blockStr + nextText.slice(refsIdx)
      } else {
        nextText = `${nextText.trimEnd()}\n${blockStr}`
      }
    }
    writeFileSync(localePath, nextText, "utf8")
  }

  return {
    ok: true,
    updatedLocales: localesToUpdate,
    addedKeysCount: addedKeys.length,
    updatedEntries,
  }
}

function readJsonBody(request: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    request.on("data", (chunk: Buffer) => chunks.push(chunk))
    request.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8")
        resolve(text ? JSON.parse(text) : {})
      } catch (err) {
        reject(err)
      }
    })
    request.on("error", reject)
  })
}

function sendJson(response: ServerResponse, statusCode: number, payload: unknown) {
  response.writeHead(statusCode, { "content-type": "application/json; charset=utf-8" })
  response.end(JSON.stringify(payload))
}

export function localL10nPlugin(): Plugin {
  const install = (middlewares: Connect.Server) => {
    middlewares.use((request, response, next) => {
      const url = request.url?.split("?")[0]
      if (url === "/api/l10n/state" && request.method === "GET") {
        try {
          const store = readSourceOfTruth()
          const { unityStrings } = readUnityL10nState()
          sendJson(response, 200, {
            locales: SUPPORTED_LOCALES,
            sourceOfTruthPath: "data/story-l10n.json",
            unityL10nDir: UNITY_L10N_DIR,
            totalUnityKeys: Object.keys(unityStrings).length,
            updatedAt: store.updatedAt,
            coreMarkdown: store.coreMarkdown,
            storyCutsceneRows: store.storyCutsceneRows,
            systemDialogueRows: store.systemDialogueRows,
            puzzleToastRows: store.puzzleToastRows,
            mansionRoster: store.mansionRoster,
            translations: store.translations,
            unityStrings,
          })
        } catch (err) {
          sendJson(response, 500, {
            error: "l10n_read_failed",
            message: err instanceof Error ? err.message : String(err),
          })
        }
        return
      }

      if (url === "/api/l10n/save" && request.method === "POST") {
        void readJsonBody(request)
          .then((body) => {
            const parsed = body as {
              entries?: ApplyEntryInput[]
              coreMarkdown?: string
            }
            const saved = saveSourceOfTruth(parsed)
            sendJson(response, 200, { ok: true, updatedAt: saved.updatedAt })
          })
          .catch((err) => {
            sendJson(response, 500, {
              error: "l10n_save_failed",
              message: err instanceof Error ? err.message : String(err),
            })
          })
        return
      }

      if (url === "/api/l10n/apply" && request.method === "POST") {
        void readJsonBody(request)
          .then((body) => {
            const parsed = body as {
              mode?: "single" | "all"
              locale?: LocaleCode
              entries?: ApplyEntryInput[]
            }
            const mode = parsed.mode === "all" ? "all" : "single"
            const entries = Array.isArray(parsed.entries) ? parsed.entries : []
            const result = applyToUnityTables(mode, parsed.locale, entries)
            sendJson(response, 200, result)
          })
          .catch((err) => {
            sendJson(response, 500, {
              error: "l10n_apply_failed",
              message: err instanceof Error ? err.message : String(err),
            })
          })
        return
      }

      next()
    })
  }

  return {
    name: "local-l10n-plugin",
    configureServer(server) {
      install(server.middlewares)
    },
    configurePreviewServer(server) {
      install(server.middlewares)
    },
  }
}
