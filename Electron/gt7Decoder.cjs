
const { Salsa20 } = require('salsa20');

/**
 * GT7 Race Engineer — Telemetry Decoder
 *
 * Dit bestand ontsleutelt de UDP-pakketten
 * die Gran Turismo 7 naar Electron verstuurt.
 *
 * We gebruiken Salsa20 om de versleutelde
 * gegevens om te zetten naar leesbare waarden.
 */

// GT7 gebruikt de eerste 32 bytes als sleutel.
const GT7_KEY = Buffer.from(
  'Simulator Interface Packet GT7 ver 0.0',
  'ascii'
).subarray(0, 32);

// Herkenningswaarde van een geldig GT7-pakket.
const GT7_MAGIC = 0x47375330;

// Mogelijke XOR-waarden voor GT7-pakketvarianten.
const GT7_IV_MASKS = [
  0xDEADBEAF,
  0xDEADBEEF,
  0x55FABB4F,
];

/**
 * Ontsleutel één GT7-pakket.
 *
 * @param {Buffer} packet - Ontvangen UDP-pakket.
 * @returns {Buffer|null} Ontsleutelde gegevens.
 */
function decryptGT7Packet(packet) {
  // Controleer of het pakket voldoende bytes bevat.
  if (!Buffer.isBuffer(packet) || packet.length < 0x94) {
    return null;
  }

  // Lees de nonce-seed uit het originele pakket.
  const iv1 = packet.readUInt32LE(0x40);

  // Probeer de bekende GT7-pakketvarianten.
  for (const mask of GT7_IV_MASKS) {
    const iv2 = (iv1 ^ mask) >>> 0;

    // De nonce bestaat uit twee 32-bit waarden.
    const nonce = Buffer.alloc(8);

    nonce.writeUInt32LE(iv2, 0);
    nonce.writeUInt32LE(iv1, 4);

    // Maak een nieuwe Salsa20-instantie per pakket.
    const cipher = new Salsa20(GT7_KEY, nonce);

    // Genereer evenveel keystreambytes als pakketbytes.
    const keyStream = cipher.getBytes(packet.length);

    const decrypted = Buffer.alloc(packet.length);

    // Salsa20 gebruikt XOR voor encryptie en decryptie.
    for (let i = 0; i < packet.length; i++) {
      decrypted[i] = packet[i] ^ keyStream[i];
    }

    // Controleer of de ontsleutelde header klopt.
    if (decrypted.readUInt32LE(0) === GT7_MAGIC) {
      return decrypted;
    }
  }

  // Geen geldige GT7-header gevonden.
  return null;
}

/**
 * Zet een waarde tussen 0 en 255 om
 * naar een percentage tussen 0 en 100.
 */
function toPercentage(value) {
  return Math.round((value / 255) * 100);
}

/**
 * Lees de telemetrie uit een ontsleuteld pakket.
 *
 * Alle getallen worden als little-endian gelezen.
 */
function parseGT7Telemetry(data) {
  if (!Buffer.isBuffer(data) || data.length < 0x94) {
    return null;
  }

  // Snelheid wordt door GT7 in m/s verstuurd.
  const speedMs = data.readFloatLE(0x4C);

  // Motortoerental.
  const rpm = data.readFloatLE(0x3C);

  // Brandstofgegevens in liters.
  const fuel = data.readFloatLE(0x44);
  const fuelCapacity = data.readFloatLE(0x48);

  // De onderste vier bits bevatten de huidige versnelling.
  const gearByte = data.readUInt8(0x90);
  const gearNumber = gearByte & 0x0F;

  // Gaspedaal en rempedaal.
  const throttle = data.readUInt8(0x91);
  const brake = data.readUInt8(0x92);

  // Rondengegevens.
  const currentLap = data.readInt16LE(0x74);
  const totalLaps = data.readInt16LE(0x76);

  // Pakketnummer.
  const packetId = data.readInt32LE(0x70);

  // Controleer of de belangrijkste waarden geldig zijn.
  if (
    !Number.isFinite(speedMs) ||
    !Number.isFinite(rpm) ||
    !Number.isFinite(fuel) ||
    !Number.isFinite(fuelCapacity)
  ) {
    return null;
  }

  return {
    packetId,

    // Snelheid omzetten naar km/h.
    speed: Math.round(speedMs * 3.6),

    // Motortoerental afronden.
    rpm: Math.round(rpm),

    // Versnelling: 0 is neutraal, 15 is achteruit.
    gear:
      gearNumber === 0
        ? 'N'
        : gearNumber === 15
          ? 'R'
          : gearNumber,

    fuel: Number(fuel.toFixed(2)),
    fuelCapacity: Number(fuelCapacity.toFixed(2)),

    throttle: toPercentage(throttle),
    brake: toPercentage(brake),

    bestLapMs: data.readInt32LE(0x78),
    lastLapMs: data.readInt32LE(0x7c),
    currentLap,
    totalLaps,
  };
}

/**
 * Hoofdfunctie van de decoder.
 *
 * Ontvangt een versleuteld UDP-pakket
 * en geeft leesbare telemetrie terug.
 */
function decodeGT7Packet(packet) {
  const decrypted = decryptGT7Packet(packet);

  if (!decrypted) {
    return null;
  }

  return parseGT7Telemetry(decrypted);
}

// Maak de functies beschikbaar voor main.cjs.
module.exports = {
  decryptGT7Packet,
  parseGT7Telemetry,
  decodeGT7Packet,
};
