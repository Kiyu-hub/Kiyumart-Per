import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // "prompt": a new version waits until the user taps "Update now" in the
      // update pop-up (owner decision, 5 Dec 2026). It never takes over or reloads
      // a page someone is using.
      registerType: "prompt",
      // manifest: false — do NOT generate a static manifest.webmanifest.
      // The dynamic manifest is served by the backend at /api/public/app-manifest
      // (reads icon, name, and primaryColor from the DB so admins can update
      // them without a redeploy). index.html already has:
      //   <link rel="manifest" href="/api/public/app-manifest" />
      manifest: false,
      injectRegister: false,
      workbox: {
        cleanupOutdatedCaches: true,
        // Phone notifications (messages, calls) when the app is closed.
        importScripts: ["/push-sw.js"],
        skipWaiting: false,
        clientsClaim: false,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // Precache ONLY the core app shell: index.html plus the entry bundle and
        // stylesheet (Vite names them assets/index-*). Precaching every lazy
        // page chunk (~229 files, ~7 MB) made each new release download in full
        // before it could take over, so phones kept showing the old version for
        // a minute or more. Page chunks and fonts are now cached the first time
        // they are used (see the "page-chunks" rule below); images as before.
        // index.html is NOT precached: a precached start page outlives a release
        // and points at code files that no longer exist ("Failed to fetch
        // dynamically imported module"). Pages are fetched network-first instead
        // (see "pages" below), with the cached copy used only when offline.
        globPatterns: ["assets/index-*.{js,css}", "*.ico"],
        navigateFallback: null,
        runtimeCaching: [
          {
            // All API calls: network first so online users always get fresh data.
            // Falls back to cache only when offline (timeout 10s).
            urlPattern: ({ url }: { url: URL }) =>
              url.pathname.startsWith("/api/") &&
              !url.pathname.startsWith("/api/webhooks") &&
              !url.pathname.startsWith("/api/socket") &&
              // Never answer "who is signed in" or staff data from the offline
              // copy: a slow server start showed a signed-out person the admin
              // dashboard from an old saved answer.
              !url.pathname.startsWith("/api/auth") &&
              !url.pathname.startsWith("/api/admin") &&
              !url.pathname.startsWith("/api/push") &&
              !url.pathname.startsWith("/api/payments"),
            handler: "NetworkFirst",
            options: {
              cacheName: "api-cache",
              networkTimeoutSeconds: 10,
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Every page navigation (any route): always ask the network first so a
            // new release is picked up immediately; cached copy only when offline.
            urlPattern: ({ request, url }: { request: Request; url: URL }) =>
              request.mode === "navigate" && !url.pathname.startsWith("/api/"),
            handler: "NetworkFirst",
            options: {
              cacheName: "pages",
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 7 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }: { url: URL }) => url.pathname === "/" || url.pathname === "/index.html",
            handler: "NetworkFirst",
            options: {
              cacheName: "html-cache",
              networkTimeoutSeconds: 10,
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Lazy page chunks, styles and fonts under /assets/. File names are
            // content-hashed, so a cached copy never goes stale: CacheFirst is safe,
            // and pages visited once keep working offline.
            urlPattern: ({ url, sameOrigin }: { url: URL; sameOrigin: boolean }) =>
              sameOrigin && url.pathname.startsWith("/assets/") && /\.(?:js|css|woff2?)$/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              // v2: older caches could hold the start page saved under a code
              // file's name (HTML served for a missing file), which breaks pages.
              cacheName: "page-chunks-v2",
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] },
              plugins: [
                {
                  // Only keep real code, style and font files — never an HTML page.
                  cacheWillUpdate: async ({ response }: { response: Response }) =>
                    response && response.status === 200 && !/text\/html/i.test(response.headers.get("content-type") || "")
                      ? response
                      : null,
                },
              ],
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com/,
            handler: "StaleWhileRevalidate",
            options: { cacheName: "google-fonts-stylesheets" },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com/,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-webfonts",
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          {
            urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|avif)$/,
            handler: "CacheFirst",
            options: {
              cacheName: "images-cache",
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  root: path.resolve(import.meta.dirname, "client"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
    // NOTE: do NOT add a custom rollupOptions.output.manualChunks here. A manual
    // vendor split caused a chunk init-order crash ("Cannot access 'X' before
    // initialization") that left React unmounted and the whole app dead. Rollup's
    // automatic per-route splitting is the known-good behaviour — keep it.
  },
  server: {
    hmr: {
      overlay: false,
    },
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
        secure: false,
      },
      "/socket.io": {
        target: "http://localhost:5000",
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
