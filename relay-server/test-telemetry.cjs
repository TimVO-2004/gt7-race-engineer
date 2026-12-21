
const WebSocket = require("ws");

// Lokale WebSocket-server en tijdelijke testcode.
const SERVER_URL = "ws://127.0.0.1:8765/telemetry";
const { DRIVER_CODE, ENGINEER_CODE } = process.env;
if (!DRIVER_CODE || !ENGINEER_CODE) throw new Error("Stel beide lokale relaycodes in.");

// Maak twee afzonderlijke verbindingen.
// Deze simuleren jouw laptop en de laptop van je vriend.
const driver = new WebSocket(SERVER_URL);
const engineer = new WebSocket(SERVER_URL);

let driverReady = false;
let engineerReady = false;
let testSent = false;

// Fictieve GT7-telemetrie voor onze test.
const telemetry = {
  speed: 245,
  rpm: 7500,
  gear: 5,
  fuel: 42.5,
  throttle: 100,
  brake: 0,
  currentLap: 3,
  totalLaps: 10,
};

// Verstuur een bericht als de verbinding open is.
function send(socket, message) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

// Verstuur de testgegevens zodra beide clients
// succesvol bij de sessie zijn aangemeld.
function startTest() {
  if (!driverReady || !engineerReady || testSent) {
    return;
  }

  testSent = true;

  console.log("\n[Driver] Verstuur GT7-telemetrie...");

  send(driver, {
    type: "telemetry",
    data: telemetry,
  });
}

// Meld de Driver aan.
driver.on("open", () => {
  send(driver, {
    type: "join",
    role: "driver",
    code: DRIVER_CODE,
  });
});

// Verwerk berichten voor de Driver.
driver.on("message", (data) => {
  const message = JSON.parse(data.toString());

  if (message.type === "joined") {
    driverReady = true;
    console.log("[Driver] Verbonden.");
    startTest();
  } else if (message.type === "error") {
    console.error("[Driver] Fout:", message.message);
  }
});

// Meld de Engineer aan.
engineer.on("open", () => {
  send(engineer, {
    type: "join",
    role: "engineer",
    code: ENGINEER_CODE,
  });
});

// Verwerk berichten voor de Engineer.
engineer.on("message", (data) => {
  const message = JSON.parse(data.toString());

  if (message.type === "joined") {
    engineerReady = true;
    console.log("[Engineer] Verbonden.");
    startTest();
  }

  if (message.type === "telemetry") {
    console.log("\n[Engineer] Telemetrie ontvangen:");
    console.log(message.data);

    // Test afgerond: sluit beide verbindingen.
    driver.close();
    engineer.close();
  }

  if (message.type === "error") {
    console.error("[Engineer] Fout:", message.message);
  }
});

// Toon verbindingsfouten.
driver.on("error", (error) => {
  console.error("[Driver] Verbindingsfout:", error.message);
});

engineer.on("error", (error) => {
  console.error("[Engineer] Verbindingsfout:", error.message);
});

// Voorkom dat de test onbeperkt blijft draaien.
const timeout = setTimeout(() => {
  console.error("\n[Test] Timeout: geen telemetrie ontvangen.");
  driver.terminate();
  engineer.terminate();
  process.exitCode = 1;
}, 10000);

engineer.on("close", () => {
  if (testSent) {
    clearTimeout(timeout);
  }
});
