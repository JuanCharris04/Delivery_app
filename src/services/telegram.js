/**
 * src/services/telegram.js
 *
 * Utilidades para enviar mensajes al bot de Telegram.
 * Usa la API HTTP de Telegram (sin librerías externas, solo fetch).
 *
 * Uso:
 *   import { sendStatusAlert } from '../services/telegram';
 *   await sendStatusAlert({ driverName, newStatus, km, minutes, serial });
 */

// ── Constantes ───────────────────────────────────────────────────────────────
const BOT_TOKEN    = process.env.EXPO_PUBLIC_TELEGRAM_BOT_TOKEN;
const ADMIN_CHAT   = process.env.EXPO_PUBLIC_TELEGRAM_ADMIN_CHAT_ID;
const TELEGRAM_API = `https://api.telegram.org/bot${BOT_TOKEN}`;

// ── Emojis y etiquetas por estado ────────────────────────────────────────────
const STATUS_META = {
  inicio_jornada: { emoji: '🟢', label: 'Inicio de Jornada'    },
  llegada_base:   { emoji: '🏠', label: 'Llegada a Base'       },
  inicio_viaje:   { emoji: '🚛', label: 'Inicio de Viaje'      },
  descargando:    { emoji: '📦', label: 'Descargando'          },
  retornando:     { emoji: '↩️',  label: 'Retornando a Base'   },
  fin_jornada:    { emoji: '🔴', label: 'Fin de Jornada'       },
};

// ── Función base: envía cualquier texto a un chat ────────────────────────────
/**
 * @param {string} chatId  - ID del chat destinatario
 * @param {string} text    - Texto en formato Markdown (Telegram MarkdownV2)
 * @returns {Promise<{ok: boolean, message_id?: number, error?: string}>}
 */
export async function sendTelegramMessage(chatId, text) {
  if (!BOT_TOKEN) {
    console.warn('⚠️  EXPO_PUBLIC_TELEGRAM_BOT_TOKEN no configurado');
    return { ok: false, error: 'Token no configurado' };
  }

  try {
    const response = await fetch(`${TELEGRAM_API}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id:    chatId,
        text:       text,
        parse_mode: 'HTML',   // HTML es más permisivo que MarkdownV2 para escaping
      }),
    });

    const data = await response.json();

    if (!data.ok) {
      console.error('❌ Telegram API error:', data.description);
      return { ok: false, error: data.description };
    }

    return { ok: true, message_id: data.result.message_id };

  } catch (err) {
    console.error('❌ Error de red al enviar a Telegram:', err.message);
    return { ok: false, error: err.message };
  }
}

// ── Función principal: alerta automática de cambio de estado ─────────────────
/**
 * Construye y envía el mensaje de alerta al canal admin.
 *
 * @param {object} params
 * @param {string}  params.driverName     - Nombre del conductor
 * @param {string}  params.vehiclePlate   - Placa del motocarro
 * @param {string}  params.newStatus      - Nuevo estado (clave de STATUS_META)
 * @param {string}  [params.prevStatus]   - Estado anterior
 * @param {number}  [params.km]           - Km desde el último estado
 * @param {number}  [params.minutes]      - Minutos desde el último estado
 * @param {string}  [params.serial]       - Serial de despacho (solo inicio_viaje)
 * @param {string}  [params.locationLabel]- Dirección legible del evento
 * @param {string}  [params.driverChatId] - Chat ID personal del conductor (copia)
 * @returns {Promise<{ok: boolean, message_id?: number}>}
 */
export async function sendStatusAlert({
  driverName,
  vehiclePlate,
  newStatus,
  prevStatus,
  km         = 0,
  minutes    = 0,
  serial     = null,
  locationLabel = null,
  driverChatId  = null,
}) {
  const meta     = STATUS_META[newStatus] ?? { emoji: '📍', label: newStatus };
  const prevMeta = prevStatus ? STATUS_META[prevStatus] : null;
  const now      = new Date().toLocaleTimeString('es-CO', {
    hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota',
  });

  // ── Construir el cuerpo del mensaje ────────────────────────────────────────
  const lines = [
    `${meta.emoji} <b>${meta.label}</b>`,
    `─────────────────────`,
    `👤 <b>Conductor:</b> ${driverName}`,
    `🏍️  <b>Placa:</b>     ${vehiclePlate}`,
    `🕐 <b>Hora:</b>      ${now}`,
  ];

  // Mostrar transición de estado solo si hay estado previo
  if (prevMeta) {
    lines.push(`🔄 <b>Desde:</b>     ${prevMeta.emoji} ${prevMeta.label}`);
  }

  // Métricas de distancia y tiempo (solo si son relevantes)
  if (km > 0) {
    lines.push(`📏 <b>Distancia:</b> ${km.toFixed(2)} km`);
  }
  if (minutes > 0) {
    lines.push(`⏱️  <b>Duración:</b>  ${formatMinutes(minutes)}`);
  }

  // Serial de despacho (solo en inicio_viaje)
  if (serial) {
    lines.push(`─────────────────────`);
    lines.push(`📋 <b>Despacho #</b>${serial}`);
  }

  // Ubicación si está disponible
  if (locationLabel) {
    lines.push(`📍 <b>Ubicación:</b> ${locationLabel}`);
  }

  const message = lines.join('\n');

  // ── Enviar al canal admin ──────────────────────────────────────────────────
  const adminResult = await sendTelegramMessage(ADMIN_CHAT, message);

  // ── Enviar copia al conductor (si tiene chat ID registrado) ───────────────
  if (driverChatId) {
    // Versión más corta para el conductor
    const driverMsg = [
      `${meta.emoji} <b>${meta.label}</b> registrado`,
      serial ? `📋 Tu despacho: <b>#${serial}</b>` : '',
      `🕐 ${now}`,
    ].filter(Boolean).join('\n');

    await sendTelegramMessage(driverChatId, driverMsg);
  }

  return adminResult;
}

// ── Función de prueba: verifica que el bot funciona ──────────────────────────
/**
 * Envía un mensaje de ping al canal admin para verificar la configuración.
 * Llamar desde la pantalla de ajustes o al iniciar la app por primera vez.
 */
export async function testTelegramConnection() {
  const result = await sendTelegramMessage(
    ADMIN_CHAT,
    '✅ <b>Bot de Motocarro conectado correctamente.</b>\nSistema de rastreo activo.'
  );

  if (result.ok) {
    console.log('✅ Telegram OK — message_id:', result.message_id);
  } else {
    console.error('❌ Telegram FAIL:', result.error);
  }

  return result;
}

// ── Helper interno: formatea minutos en "Xh Ym" ──────────────────────────────
function formatMinutes(totalMinutes) {
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}
