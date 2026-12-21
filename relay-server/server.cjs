
const http = require("node:http");
const crypto = require("node:crypto");
const WebSocket = require("ws");

/**
 * GT7 Race Engineer — Secure Relay Server
 *
 * Stap 23.7.1
 *
 * Verbindt één Driver met maximaal vier Engineers.
 *
 * De relayserver blijft lokaal bereikbaar.
 * Een toekomstige Cloudflare Tunnel kan zorgen
 * voor een beveiligde externe WSS-verbinding.
 */

const HOST = "127.0.0.1";
const PORT = 8765;
const PATH = "/telemetry";

const MAX_ENGINEERS = 4;
const MAX_CONNECTIONS = 8;

const AUTH_TIMEOUT_MS = 5000;
const MAX_MESSAGES_PER_SECOND = 15;
const MAX_INVALID_MESSAGES = 3;
const MAX_BUFFERED_BYTES = 64 * 1024;
const HEARTBEAT_INTERVAL_MS = 30000;

const MAX_PAYLOAD_BYTES = 16 * 1024;

/**
 * AUTHENTICATION
 *
 * Iedere serverstart genereert twee nieuwe codes.
 *
 * Driver Code:
 *   Mag telemetrie versturen.
 *
 * Engineer Code:
 *   Mag uitsluitend telemetrie ontvangen.
 */

const DRIVER_CODE = crypto.randomBytes(24).toString("hex");
const ENGINEER_CODE = crypto.randomBytes(24).toString("hex");

/**
 * CONNECTED CLIENTS
 */

let driver = null;

const engineers = new Set();
const clients = new Set();

/**
 * SOCKET UTILITIES
 */

// Controleer of een WebSocket nog bruikbaar is.
function isOpen(socket) {
  return socket.readyState === WebSocket.OPEN;
}

// Verstuur een bericht zonder de server te laten crashen.
function safeSend(socket, payload) {
  if (!isOpen(socket)) return false;

  if (socket.bufferedAmount > MAX_BUFFERED_BYTES) {
    return false;
  }

  try {
    socket.send(JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Sluit een verbinding die het protocol overtreedt.
 *
 * Zodra een verbinding wordt geweigerd, worden
 * verdere berichten van deze socket genegeerd.
 */
function deny(socket, message) {
  if (socket.rejected) return;

  socket.rejected = true;

  safeSend(socket, {
    type: "error",
    message,
  });

  if (socket.readyState === WebSocket.OPEN) {
    socket.close(1008, "Request rejected");
  } else if (socket.readyState !== WebSocket.CLOSED) {
    socket.terminate();
  }
}

/**
 * Vergelijk toegangscodes met timingSafeEqual.
 */
function equalCodes(expected, supplied) {
  if (
    typeof supplied !== "string" ||
    supplied.length !== expected.length
  ) {
    return false;
  }

  return crypto.timingSafeEqual(
    Buffer.from(expected),
    Buffer.from(supplied)
  );
}

/**
 * TELEMETRY VALIDATION
 *
 * Alleen ondersteunde en geldige GT7-velden
 * worden naar Engineers doorgestuurd.
 */
function validateTelemetry(input) {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input)
  ) {
    return null;
  }

  const required = [
    "speed",
    "rpm",
    "fuel",
    "throttle",
    "brake",
  ];

  const result = {};

  for (const field of required) {
    const value = input[field];

    if (
      typeof value !== "number" ||
      !Number.isFinite(value)
    ) {
      return null;
    }

    result[field] = value;
  }

  if (
    result.speed < 0 ||
    result.speed > 1000 ||
    result.rpm < 0 ||
    result.rpm > 30000 ||
    result.fuel < 0 ||
    result.fuel > 1000 ||
    result.throttle < 0 ||
    result.throttle > 100 ||
    result.brake < 0 ||
    result.brake > 100
  ) {
    return null;
  }

  const gear = input.gear;

  if (
    typeof gear === "number" &&
    Number.isInteger(gear) &&
    gear >= -1 &&
    gear <= 20
  ) {
    result.gear = gear;
  } else if (
    typeof gear === "string" &&
    gear.length > 0 &&
    gear.length <= 2
  ) {
    result.gear = gear;
  } else {
    return null;
  }

  for (const field of ["currentLap", "totalLaps"]) {
    if (input[field] === undefined) continue;

    if (
      !Number.isInteger(input[field]) ||
      input[field] < 0 ||
      input[field] > 10000
    ) {
      return null;
    }

    result[field] = input[field];
  }

  return result;
}

/**
 * HTTP SERVER
 *
 * Alleen /health is beschikbaar.
 * Er worden geen toegangscodes via HTTP gedeeld.
 */

const server = http.createServer((request, response) => {
  if (
    request.method !== "GET" ||
    request.url !== "/health"
  ) {
    response.writeHead(404, {
      "Content-Type": "text/plain; charset=utf-8",
    });

    response.end("Not found");
    return;
  }

  response.writeHead(200, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });

  response.end(
    JSON.stringify({
      service: "GT7 Relay",
      status: "online",
    })
  );
});

/**
 * WEBSOCKET SERVER
 */

const wss = new WebSocket.Server({
  noServer: true,
  maxPayload: MAX_PAYLOAD_BYTES,
  perMessageDeflate: false,
});

/**
 * WEBSOCKET UPGRADE
 *
 * Alleen het exacte telemetriepad accepteren.
 */
server.on("upgrade", (request, socket, head) => {
  if (request.url !== PATH) {
    socket.write(
      "HTTP/1.1 404 Not Found\r\n" +
      "Connection: close\r\n\r\n"
    );

    socket.destroy();
    return;
  }

  if (clients.size >= MAX_CONNECTIONS) {
    socket.write(
      "HTTP/1.1 503 Service Unavailable\r\n" +
      "Connection: close\r\n\r\n"
    );

    socket.destroy();
    return;
  }

  wss.handleUpgrade(
    request,
    socket,
    head,
    (websocket) => {
      wss.emit("connection", websocket);
    }
  );
});

/**
 * CLIENT CONNECTION
 */

wss.on("connection", (socket) => {
  clients.add(socket);

  let role = null;
  let authenticated = false;
  let invalidMessages = 0;

  let windowStartedAt = Date.now();
  let messagesInWindow = 0;

  socket.isAlive = true;
  socket.rejected = false;

  /**
   * Authenticatie moet binnen vijf seconden
   * na het verbinden plaatsvinden.
   */
  const authTimer = setTimeout(() => {
    if (!authenticated) {
      deny(socket, "Authentication timed out");
    }
  }, AUTH_TIMEOUT_MS);

  /**
   * Heartbeat response.
   */
  socket.on("pong", () => {
    socket.isAlive = true;
  });

  /**
   * MESSAGE HANDLER
   */
  socket.on("message", (raw) => {
    // Negeer berichten van geweigerde verbindingen.
    if (socket.rejected) return;

    const now = Date.now();

    // Vernieuw het venster voor de berichtlimiet.
    if (now - windowStartedAt >= 1000) {
      windowStartedAt = now;
      messagesInWindow = 0;
    }

    messagesInWindow += 1;

    if (messagesInWindow > MAX_MESSAGES_PER_SECOND) {
      deny(socket, "Message rate exceeded");
      return;
    }

    /**
     * JSON VALIDATION
     */
    let message;

    try {
      message = JSON.parse(raw.toString());
    } catch {
      invalidMessages += 1;

      if (invalidMessages >= MAX_INVALID_MESSAGES) {
        deny(socket, "Too many invalid messages");
      } else {
        safeSend(socket, {
          type: "error",
          message: "Invalid JSON",
        });
      }

      return;
    }

    if (
      !message ||
      typeof message !== "object" ||
      Array.isArray(message)
    ) {
      deny(socket, "Invalid message");
      return;
    }

    /**
     * AUTHENTICATION
     */
    if (!authenticated) {
      if (
        message.type !== "join" ||
        !["driver", "engineer"].includes(message.role)
      ) {
        deny(socket, "Authentication required");
        return;
      }

      const expectedCode =
        message.role === "driver"
          ? DRIVER_CODE
          : ENGINEER_CODE;

      if (!equalCodes(expectedCode, message.code)) {
        deny(socket, "Invalid credentials");
        return;
      }

      /**
       * DRIVER AUTHENTICATION
       */
      if (message.role === "driver") {
        if (
          driver &&
          driver.readyState === WebSocket.OPEN
        ) {
          deny(socket, "Driver already connected");
          return;
        }

        driver = socket;
      }

      /**
       * ENGINEER AUTHENTICATION
       */
      else {
        if (engineers.size >= MAX_ENGINEERS) {
          deny(socket, "Engineer limit reached");
          return;
        }

        engineers.add(socket);
      }

      role = message.role;
      authenticated = true;

      clearTimeout(authTimer);

      safeSend(socket, {
        type: "joined",
        role,
        message: "Session joined successfully",
      });

      console.log(`[Relay] ${role} verbonden.`);
      return;
    }

    /**
     * AUTHORIZED TELEMETRY
     *
     * Alleen een geauthenticeerde Driver
     * mag telemetrie versturen.
     */
    if (
      role !== "driver" ||
      message.type !== "telemetry"
    ) {
      deny(
        socket,
        "Message not allowed for this role"
      );

      return;
    }

    const data = validateTelemetry(message.data);

    if (!data) {
      invalidMessages += 1;

      if (invalidMessages >= MAX_INVALID_MESSAGES) {
        deny(socket, "Invalid telemetry");
      }

      return;
    }

    /**
     * TELEMETRY BROADCAST
     *
     * Stuur geldige telemetrie naar
     * alle verbonden Engineers.
     */
    for (const engineer of engineers) {
      safeSend(engineer, {
        type: "telemetry",
        data,
      });
    }
  });

  /**
   * CONNECTION CLEANUP
   */
  socket.on("close", () => {
    clearTimeout(authTimer);

    clients.delete(socket);

    if (driver === socket) {
      driver = null;
    }

    engineers.delete(socket);

    console.log(
      `[Relay] ${role || "Onbekende client"} disconnected.`
    );
  });

  /**
   * SOCKET ERROR HANDLING
   */
  socket.on("error", (error) => {
    console.error(
      "[Relay] WebSocket-fout:",
      error.message
    );
  });
});

/**
 * HEARTBEAT
 *
 * Controleer periodiek of clients
 * nog bereikbaar zijn.
 */
const heartbeat = setInterval(() => {
  for (const socket of clients) {
    if (!socket.isAlive) {
      socket.terminate();
      continue;
    }

    socket.isAlive = false;

    if (socket.readyState === WebSocket.OPEN) {
      try {
        socket.ping();
      } catch {
        socket.terminate();
      }
    }
  }
}, HEARTBEAT_INTERVAL_MS);

/**
 * SERVER ERROR HANDLING
 */
server.on("error", (error) => {
  console.error(
    "[Relay] Serverfout:",
    error.message
  );

  process.exitCode = 1;
});

/**
 * START SERVER
 */
server.listen(PORT, HOST, () => {
  console.log(
    "GT7 Relay Server gestart (alleen lokaal)"
  );

  console.log(
    `HTTP: http://${HOST}:${PORT}/health`
  );

  console.log(
    `WebSocket: ws://${HOST}:${PORT}${PATH}`
  );

  console.log("DRIVER_CODE:", DRIVER_CODE);
  console.log("ENGINEER_CODE:", ENGINEER_CODE);

  console.log(
    "Bewaar deze codes privé. " +
    "Ze veranderen bij iedere serverstart."
  );
});

/**
 * GRACEFUL SHUTDOWN
 */
function shutdown() {
  clearInterval(heartbeat);

  for (const socket of clients) {
    socket.terminate();
  }

  wss.close();
  server.close();
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
