import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sirv from "sirv";
import { WebSocketServer, type RawData, type WebSocket } from "ws";
import { DEFAULT_PORT, roleFromUrl, type Role } from "../protocol/protocol";
import { createHub, type Client } from "./hub";

const PORT = Number(process.env.PORT ?? DEFAULT_PORT);
// Loopback only: the headset reaches the relay through `adb reverse` (see the README).
const HOST = process.env.HOST ?? "127.0.0.1";
const PAGE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../dist/web");

if (!existsSync(PAGE_DIR)) {
  console.error(`No built page at ${PAGE_DIR}. Run "npm run build" first.`);
  process.exit(1);
}

function toBytes(data: RawData): Uint8Array {
  if (Array.isArray(data)) return Buffer.concat(data);
  return data instanceof ArrayBuffer ? new Uint8Array(data) : data;
}

function asClient(socket: WebSocket): Client {
  return {
    send: (data) => socket.send(data),
    close: () => socket.close(),
    get bufferedAmount() {
      return socket.bufferedAmount;
    },
  };
}

const hub = createHub();
const servePage = sirv(PAGE_DIR, { dev: true });
const server = createServer((request, response) => {
  servePage(request, response, () => {
    response.statusCode = 404;
    response.end("Not found");
  });
});
const sockets = new WebSocketServer({ noServer: true });

function logCounts(event: string) {
  const { source, viewers } = hub.counts();
  console.log(`${event}: source ${source ? "connected" : "absent"}, ${viewers} viewer(s)`);
}

function attach(socket: WebSocket, role: Role) {
  const client = asClient(socket);
  const leave = hub.join(role, client);
  logCounts(`${role} joined`);
  socket.on("message", (data, isBinary) => {
    if (isBinary) hub.binary(role, client, toBytes(data));
    else hub.text(role, client, data.toString());
  });
  socket.on("error", (error) => console.warn(`${role} socket error: ${error.message}`));
  socket.on("close", () => {
    leave();
    logCounts(`${role} left`);
  });
}

server.on("upgrade", (request, socket, head) => {
  const role = roleFromUrl(request.url ?? "");
  if (!role) {
    socket.destroy();
    return;
  }
  sockets.handleUpgrade(request, socket, head, (webSocket) => attach(webSocket, role));
});

server.listen(PORT, HOST, () => {
  console.log(`Butterchurn Dome relay on http://${HOST}:${PORT}`);
});
