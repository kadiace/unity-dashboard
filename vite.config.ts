import react from "@vitejs/plugin-react"
import { type Connect, defineConfig, type Plugin, type ProxyOptions } from "vite"
import { localCollectorLogsPlugin } from "./localCollectorLogsPlugin"
import { localL10nPlugin } from "./localL10nPlugin"

function localApiGate(): Plugin {
  const install = (middlewares: Connect.Server) =>
    middlewares.use((request, response, next) => {
      if (!request.url?.startsWith("/api")) {
        next()
        return
      }
      const host = request.headers.host
      const allowedHost =
        host === "127.0.0.1:5000" || host === "localhost:5000" || host === "172.21.10.15:5000"
      const origin = request.headers.origin
      const sameOrigin = !origin || (allowedHost && origin === `http://${host}`)
      const site = request.headers["sec-fetch-site"]
      if (!allowedHost || !sameOrigin || (site && site !== "same-origin" && site !== "none")) {
        response.writeHead(403, { "content-type": "application/json" })
        response.end(
          JSON.stringify({
            error: "forbidden_origin",
            message: "Dashboard API requires a localhost same-origin request.",
          }),
        )
        return
      }
      next()
    })
  return {
    name: "local-api-gate",
    configureServer(server) {
      install(server.middlewares)
    },
    configurePreviewServer(server) {
      install(server.middlewares)
    },
  }
}

function collectorProxy(): ProxyOptions {
  return {
    target: "http://localhost:8080",
    changeOrigin: true,
    bypass(request) {
      delete request.headers.origin
      delete request.headers["sec-fetch-site"]
    },
  }
}

// biome-ignore lint/style/noDefaultExport: Vite loads configuration from a default export.
export default defineConfig({
  plugins: [localApiGate(), localCollectorLogsPlugin(), localL10nPlugin(), react()],
  server: {
    host: "0.0.0.0",
    port: 5000,
    strictPort: true,
    proxy: {
      "/api": collectorProxy(),
    },
  },
  preview: {
    host: "0.0.0.0",
    port: 5000,
    strictPort: true,
    proxy: {
      "/api": collectorProxy(),
    },
  },
})
