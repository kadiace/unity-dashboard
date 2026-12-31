import {
  ArrowClockwise,
  ChartBar,
  Cube,
  Globe,
  Moon,
  Package,
  Sun,
} from "@phosphor-icons/react"
import { useEffect, useState } from "react"
import { collectorApi, getErrorMessage } from "./api/client"
import { type Build, type Session, TARGET_PROJECT } from "./api/schemas"
import { BuildsView } from "./views/BuildsView"
import { L10nWorkspaceView } from "./views/L10nWorkspaceView"
import { LogDashboardView } from "./views/LogDashboardView"

type Theme = "light" | "dark"
type Tab = "builds" | "logs" | "l10n"

const THEME_STORAGE_KEY = "vm-dashboard-theme"

function resolveInitialTheme(): Theme {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === "light" || saved === "dark") return saved
  } catch {
    // Ignore storage errors
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

function resolveInitialTab(): Tab {
  const path = window.location.pathname.toLowerCase()
  if (path === "/l10n" || path.startsWith("/l10n/")) return "l10n"
  return path === "/dashboard" || path.startsWith("/dashboard/") ? "logs" : "builds"
}

function resolveInitialVersion(): string {
  return new URLSearchParams(window.location.search).get("version") ?? ""
}

function buildUrl(nextTab: Tab, nextVersion: string): string {
  if (nextTab === "l10n") return "/l10n"
  const targetPath = nextTab === "logs" ? "/dashboard" : "/builds"
  if (nextTab === "logs" && nextVersion) {
    const params = new URLSearchParams()
    params.set("version", nextVersion)
    return `${targetPath}?${params.toString()}`
  }
  return targetPath
}

export function App() {
  const [theme, setTheme] = useState<Theme>(resolveInitialTheme)
  const [tab, setTab] = useState<Tab>(resolveInitialTab)
  const [selectedVersion, setSelectedVersion] = useState(resolveInitialVersion)
  const [revision, setRevision] = useState(0)

  const [builds, setBuilds] = useState<readonly Build[]>([])
  const [sessions, setSessions] = useState<readonly Session[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme)
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Ignore storage errors
    }
  }, [theme])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError("")
    void Promise.all([
      collectorApi.listBuilds(TARGET_PROJECT),
      collectorApi.listSessions(TARGET_PROJECT),
    ])
      .then(([nextBuilds, nextSessions]) => {
        if (!active) return
        setBuilds(nextBuilds)
        setSessions(nextSessions)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setError(getErrorMessage(reason))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [revision])

  useEffect(() => {
    const iconHref = tab === "logs" ? "/favicon-dashboard.svg" : "/favicon-builds.svg"
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!link) {
      link = document.createElement("link")
      link.rel = "icon"
      link.type = "image/svg+xml"
      document.head.appendChild(link)
    }
    link.href = iconHref
    document.title =
      tab === "l10n"
        ? "Story & L10N — They Took Nothing"
        : tab === "logs"
          ? "Log Dashboard — They Took Nothing"
          : "Builds — They Took Nothing"
  }, [tab])

  useEffect(() => {
    const targetUrl = buildUrl(tab, selectedVersion)
    if (window.location.pathname === "/") {
      window.history.replaceState(null, "", targetUrl)
    }
    const handlePopState = () => {
      setTab(resolveInitialTab())
      setSelectedVersion(resolveInitialVersion())
    }
    window.addEventListener("popstate", handlePopState)
    return () => window.removeEventListener("popstate", handlePopState)
  }, [])

  function navigateTab(nextTab: Tab) {
    setTab(nextTab)
    const targetUrl = buildUrl(nextTab, selectedVersion)
    if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
      window.history.pushState(null, "", targetUrl)
    }
  }

  function handleSelectVersion(version: string) {
    setSelectedVersion(version)
    const targetUrl = buildUrl(tab, version)
    if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
      window.history.replaceState(null, "", targetUrl)
    }
  }

  function handleOpenLogsForVersion(version: string) {
    setSelectedVersion(version)
    setTab("logs")
    const targetUrl = buildUrl("logs", version)
    if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
      window.history.pushState(null, "", targetUrl)
    }
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <Cube size={18} weight="bold" />
            </div>
            <div className="brand-meta">
              <span className="brand-title">They Took Nothing</span>
              <span className="brand-sub mono">{TARGET_PROJECT}</span>
            </div>
          </div>

          <nav className="nav-tabs" aria-label="Main sections">
            <button
              type="button"
              className="nav-tab"
              aria-current={tab === "builds" ? "page" : undefined}
              onClick={() => navigateTab("builds")}
            >
              <Package size={15} />
              Builds
            </button>
            <button
              type="button"
              className="nav-tab"
              aria-current={tab === "logs" ? "page" : undefined}
              onClick={() => navigateTab("logs")}
            >
              <ChartBar size={15} />
              Log Dashboard
            </button>
            <button
              type="button"
              className="nav-tab"
              aria-current={tab === "l10n" ? "page" : undefined}
              onClick={() => navigateTab("l10n")}
            >
              <Globe size={15} />
              Story &amp; L10N
            </button>
          </nav>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setRevision((r) => r + 1)}
            title="Refresh data"
            aria-label="Refresh data"
          >
            <ArrowClockwise size={17} className={loading ? "spin" : undefined} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </header>

      <main className="main-content">
        {tab === "l10n" ? (
          <L10nWorkspaceView />
        ) : tab === "builds" ? (
          <BuildsView
            projectId={TARGET_PROJECT}
            builds={builds}
            loading={loading}
            error={error}
            onRefresh={() => setRevision((r) => r + 1)}
            onOpenLogsForVersion={handleOpenLogsForVersion}
          />
        ) : (
          <LogDashboardView
            projectId={TARGET_PROJECT}
            builds={builds}
            sessions={sessions}
            selectedVersion={selectedVersion}
            onSelectVersion={handleSelectVersion}
          />
        )}
      </main>
    </div>
  )
}
