/**
 * src/utils/formatters.js
 *
 * Helpers de formateo + cálculos geográficos.
 * FASE 4: añadida la fórmula de Haversine.
 */

// ─────────────────────────────────────────────────────────────────────────────
// FORMATEO
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Formatea minutos totales a "Xh Ym" o "Y min".
 */
export function formatMinutes(totalMinutes) {
  if (!totalMinutes || totalMinutes <= 0) return '0 min';
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

/**
 * Formatea kilómetros con 2 decimales.
 */
export function formatKm(km) {
  if (!km || km <= 0) return '0.00 km';
  return `${Number(km).toFixed(2)} km`;
}

/**
 * Hora actual en formato HH:MM (zona Colombia).
 */
export function nowTimeString() {
  return new Date().toLocaleTimeString('es-CO', {
    hour:     '2-digit',
    minute:   '2-digit',
    timeZone: 'America/Bogota',
  });
}

/**
 * Calcula los minutos transcurridos entre dos fechas.
 * @param {Date|string} from
 * @param {Date|string} [to=new Date()]
 * @returns {number}
 */
export function minutesBetween(from, to = new Date()) {
  const diff = new Date(to) - new Date(from);
  return Math.round(diff / 60000);
}

// ─────────────────────────────────────────────────────────────────────────────
// GEOLOCALIZACIÓN — FÓRMULA DE HAVERSINE
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcula la distancia en kilómetros entre dos puntos geográficos
 * usando la fórmula de Haversine.
 *
 * La fórmula Haversine es exacta para distancias cortas y medianas
 * (hasta ~500 km) con un margen de error < 0.5%, ideal para rutas urbanas.
 *
 * Derivación matemática:
 *   a = sin²(Δlat/2) + cos(lat1) · cos(lat2) · sin²(Δlng/2)
 *   c = 2 · atan2(√a, √(1−a))
 *   d = R · c          donde R = 6371 km (radio medio de la Tierra)
 *
 * @param {number} lat1  Latitud del punto A en grados decimales
 * @param {number} lng1  Longitud del punto A en grados decimales
 * @param {number} lat2  Latitud del punto B en grados decimales
 * @param {number} lng2  Longitud del punto B en grados decimales
 * @returns {number}     Distancia en kilómetros, redondeada a 4 decimales.
 *                       Retorna 0 si algún parámetro es nulo/indefinido.
 *
 * @example
 *   // Medellín centro → Aeropuerto Olaya Herrera ≈ 5.4 km
 *   haversineKm(6.2442, -75.5812, 6.2205, -75.5906) // → ~2.7
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  // Guard: si falta cualquier coordenada, no hay distancia que calcular
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return 0;

  const R  = 6371;                          // Radio medio terrestre en km

  // Convertir grados → radianes
  const toRad = (deg) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
    Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) *
    Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const d = R * c;

  // Redondear a 4 decimales (~10 metros de precisión)
  return Math.round(d * 10000) / 10000;
}
