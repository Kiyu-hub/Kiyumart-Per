import { io, type ManagerOptions, type SocketOptions } from "socket.io-client";

/**
 * Opens the live-updates connection to this site's server.
 *
 * On Netlify (e.g. kiyumartofficial.netlify.app) /socket.io is proxied to the
 * Render server, but Netlify can't carry WebSockets, so the connection uses
 * Socket.IO's regular-request mode only. Elsewhere it may upgrade to WebSocket.
 */
export function connectRealtime(options: Partial<ManagerOptions & SocketOptions> = {}) {
  const host = typeof window !== "undefined" ? window.location.hostname : "";
  const viaNetlify = /\.netlify\.app$/i.test(host);
  return io({
    withCredentials: true,
    ...options,
    ...(viaNetlify ? { transports: ["polling"], upgrade: false } : {}),
  });
}
