import "@fontsource-variable/jetbrains-mono"
import "@fontsource-variable/rubik"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./App"
import "./styles.css"

if (import.meta.env.DEV && import.meta.env.VITE_DISABLE_REACT_DEVTOOLS !== "1") {
  void import("react-grab")
  void import("react-scan")
}

class RootElementMissingError extends Error {
  readonly name = "RootElementMissingError"

  constructor() {
    super("The #root element is missing from index.html")
  }
}

const rootElement = document.getElementById("root")

if (!(rootElement instanceof HTMLElement)) {
  throw new RootElementMissingError()
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
