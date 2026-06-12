/**
 * src/utils/serial.js
 *
 * Genera el número de serial único para cada despacho.
 * Formato: YYYYMMDD-NNN  →  ej: "20250603-007"
 *
 * El contador diario se basa en la hora del dispositivo.
 * En FASE 4, este contador se consultará desde Supabase para
 * garantizar unicidad real entre varios conductores.
 */

/**
 * Genera un serial de despacho con fecha + secuencia.
 * @param {number} sequence - Número de secuencia del viaje en la jornada (1, 2, 3…)
 * @returns {string}  Ej: "20250603-003"
 */
export function generateDispatchSerial(sequence = 1) {
  const now    = new Date();
  const year   = now.getFullYear();
  const month  = String(now.getMonth() + 1).padStart(2, '0');
  const day    = String(now.getDate()).padStart(2, '0');
  const seq    = String(sequence).padStart(3, '0');

  return `${year}${month}${day}-${seq}`;
}

/**
 * Extrae la fecha legible de un serial.
 * @param {string} serial  Ej: "20250603-003"
 * @returns {string}       Ej: "03/06/2025 · Despacho #003"
 */
export function parseDispatchSerial(serial) {
  if (!serial) return '';
  const [datePart, seq] = serial.split('-');
  const y = datePart.slice(0, 4);
  const m = datePart.slice(4, 6);
  const d = datePart.slice(6, 8);
  return `${d}/${m}/${y} · Despacho #${seq}`;
}
