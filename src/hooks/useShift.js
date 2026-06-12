/**
 * src/hooks/useShift.js
 *
 * Hook central de la aplicación — FASE 4 actualizado.
 *
 * Novedades respecto a FASE 3:
 *   - requestLocationPermission(): pide permisos de ubicación al abrir
 *   - getCurrentCoords(): obtiene lat/lng real con precisión alta
 *   - lastCoordsRef: recuerda las coordenadas del evento anterior
 *   - haversineKm(): calcula km entre evento anterior y evento actual
 *   - accumKmRef: acumula km totales de la jornada para closeShift()
 *   - gpsGranted: flag booleano expuesto a la UI para mostrar "GPS Activo"
 */

import { useState, useCallback, useRef } from 'react';
import { Alert, Platform }   from 'react-native';
import * as Location         from 'expo-location';
import { supabase }          from '../config/supabase';
import { sendStatusAlert }   from '../services/telegram';
import { generateDispatchSerial } from '../utils/serial';
import { minutesBetween, haversineKm } from '../utils/formatters';

// ── Máquina de estados (sin cambios) ─────────────────────────────────────────
export const STATES = {
  IDLE:            'idle',
  INICIO_JORNADA:  'inicio_jornada',
  LLEGADA_BASE:    'llegada_base',
  INICIO_VIAJE:    'inicio_viaje',
  DESCARGANDO:     'descargando',
  RETORNANDO:      'retornando',
  FIN_JORNADA:     'fin_jornada',
};

// Precisión GPS para captura de eventos de estado.
// HIGH_ACCURACY usa el chip GPS nativo (más lento pero exacto).
// BALANCED es suficiente para la mayoría de casos urbanos.
const GPS_ACCURACY = Location.Accuracy.High;

// Timeout máximo esperando fix GPS antes de lanzar error (ms)
const GPS_TIMEOUT_MS = 15000;

// ── Hook ─────────────────────────────────────────────────────────────────────
export function useShift(driver) {
  const [currentState, setCurrentState] = useState(STATES.IDLE);
  const [activeSerial, setActiveSerial] = useState(null);
  const [isLoading,    setIsLoading]    = useState(false);

  // FASE 4: flag de permisos GPS expuesto a la UI
  const [gpsGranted, setGpsGranted] = useState(false);

  const shiftIdRef       = useRef(null);
  const lastEventTimeRef = useRef(null);
  const tripCountRef     = useRef(0);

  // FASE 4: coordenadas del ÚLTIMO evento registrado (para Haversine)
  const lastCoordsRef    = useRef(null);   // { lat, lng } | null

  // FASE 4: kilómetros acumulados en la jornada (se suman evento a evento)
  const accumKmRef       = useRef(0);

  // ── Solicitar permisos de ubicación ───────────────────────────────────────
  /**
   * Pide permisos de primer plano (foreground).
   * Debe llamarse al montar DriverScreen o al presionar "Iniciar Jornada".
   * Retorna true si los permisos fueron concedidos.
   */
  const requestLocationPermission = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();

      if (status === 'granted') {
        setGpsGranted(true);
        return true;
      }

      // Permisos denegados: advertir al conductor
      setGpsGranted(false);
      Alert.alert(
        '⚠️  Permiso de Ubicación Requerido',
        'Esta app necesita acceso al GPS para registrar tus rutas y calcular distancias.\n\n' +
        'Por favor, ve a Configuración → Privacidad → Ubicación y activa el permiso para esta app.',
        [
          {
            text: 'Entendido',
            style: 'default',
          },
        ]
      );
      return false;

    } catch (err) {
      console.error('❌ Error al solicitar permisos GPS:', err.message);
      setGpsGranted(false);
      return false;
    }
  }, []);

  // ── Obtener coordenadas actuales ───────────────────────────────────────────
  /**
   * Obtiene la posición actual del dispositivo.
   * Lanza un error si no hay permisos o si el GPS no responde a tiempo.
   * @returns {{ lat: number, lng: number }}
   */
  const getCurrentCoords = useCallback(async () => {
    // Verificar que el permiso siga vigente antes de llamar
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted') {
      throw new Error(
        'Sin permiso de ubicación. Actívalo en Configuración para continuar.'
      );
    }

    const position = await Location.getCurrentPositionAsync({
      accuracy:      GPS_ACCURACY,
      // En Android, mayTimeout lanza error si el GPS no responde
      ...(Platform.OS === 'android' && { mayShowUserSettingsDialog: true }),
      timeInterval:  0,
      distanceInterval: 0,
    });

    return {
      lat: position.coords.latitude,
      lng: position.coords.longitude,
    };
  }, []);

  // ── Función principal: avanza al siguiente estado ─────────────────────────
  const advanceState = useCallback(async (isFinalAction = false) => {
    if (isLoading) return;
    setIsLoading(true);

    try {
      const nextState = (isFinalAction=== true && currentState === STATES.LLEGADA_BASE)
        ? STATES.FIN_JORNADA
        : getNextState(currentState);

      if (!nextState) return;

      // ── 1. Pedir permisos si aún no se tienen ───────────────────────────
      //    (solo en el primer evento de la jornada)
      if (nextState === STATES.INICIO_JORNADA) {
        const granted = await requestLocationPermission();
        if (!granted) return;   // No avanzar sin GPS
      }

      // ── 2. Capturar coordenadas GPS actuales ────────────────────────────
      let currentCoords = null;
      try {
        currentCoords = await getCurrentCoords();
      } catch (gpsErr) {
        // GPS falló: informar pero permitir continuar con coords null
        // (mejor registrar el evento sin coords que bloquear al conductor)
        console.warn('⚠️ GPS no disponible:', gpsErr.message);
        Alert.alert(
          'GPS no disponible',
          'No se pudo obtener tu ubicación. El evento se registrará sin coordenadas.',
          [{ text: 'Continuar de todas formas' }]
        );
      }

      // ── 3. Calcular kilómetros desde el evento anterior (Haversine) ─────
      let kmSinceLast = 0;
      if (currentCoords && lastCoordsRef.current) {
        kmSinceLast = haversineKm(
          lastCoordsRef.current.lat,
          lastCoordsRef.current.lng,
          currentCoords.lat,
          currentCoords.lng,
        );
      }
      // En inicio_jornada siempre es 0 (no hay punto anterior)
      if (nextState === STATES.INICIO_JORNADA) kmSinceLast = 0;

      // Acumular km totales de la jornada
      accumKmRef.current = parseFloat(
        (accumKmRef.current + kmSinceLast).toFixed(4)
      );

      // ── 4. Calcular tiempo transcurrido ─────────────────────────────────
      const minutesElapsed = lastEventTimeRef.current
        ? minutesBetween(lastEventTimeRef.current)
        : 0;

      // ── 5. Construir datos del evento ───────────────────────────────────
      const eventData = {
        previousStatus: currentState === STATES.IDLE ? null : currentState,
        newStatus:      nextState,
        km:             kmSinceLast,
        minutes:        minutesElapsed,
        serial:         null,
        lat:            currentCoords?.lat ?? null,
        lng:            currentCoords?.lng ?? null,
      };

      // ── 6. Lógica especial por estado ────────────────────────────────────
      if (nextState === STATES.INICIO_JORNADA) {
        const shiftId = await createShift(driver, currentCoords);
        shiftIdRef.current   = shiftId;
        tripCountRef.current = 0;
        accumKmRef.current   = 0;

      } else if (nextState === STATES.INICIO_VIAJE) {
        tripCountRef.current += 1;
        const serial = generateDispatchSerial(tripCountRef.current);
        setActiveSerial(serial);
        eventData.serial = serial;

      } else if (nextState === STATES.FIN_JORNADA) {
        await closeShift(shiftIdRef.current, {
          totalKm:      accumKmRef.current,
          totalTrips:   tripCountRef.current,
          totalMinutes: minutesElapsed,
        });

      } else if (nextState === STATES.LLEGADA_BASE && currentState === STATES.RETORNANDO) {
        setActiveSerial(null);
      }

      // ── 7. Persistir en Supabase ─────────────────────────────────────────
      if (shiftIdRef.current) {
        await insertStateEvent({
          shiftId:  shiftIdRef.current,
          driverId: driver.id,
          ...eventData,
        });
      }

      if (shiftIdRef.current && nextState !== STATES.FIN_JORNADA) {
        await updateShiftStatus(shiftIdRef.current, nextState);
      }

      // ── 8. Notificar por Telegram ────────────────────────────────────────
      await sendStatusAlert({
        driverName:   driver.full_name,
        vehiclePlate: driver.vehicle_plate,
        newStatus:    nextState,
        prevStatus:   eventData.previousStatus,
        km:           kmSinceLast,
        minutes:      minutesElapsed,
        serial:       eventData.serial,
        driverChatId: driver.telegram_chat_id,
      });

      // ── 9. Actualizar refs y estado local ────────────────────────────────
      lastEventTimeRef.current = new Date();
      // Guardar coords actuales como "anterior" para el próximo evento
      if (currentCoords) {
        lastCoordsRef.current = currentCoords;
      }
      setCurrentState(nextState);

    } catch (err) {
      console.error('❌ Error en advanceState:', err.message);
      Alert.alert(
        'Error al registrar estado',
        `No se pudo guardar el cambio.\n\n${err.message}`,
        [{ text: 'OK' }]
      );
    } finally {
      setIsLoading(false);
    }
  }, [currentState, isLoading, driver, requestLocationPermission, getCurrentCoords]);

  // ── Reset completo después de Fin de Jornada ─────────────────────────────
  const resetShift = useCallback(() => {
    setCurrentState(STATES.IDLE);
    setActiveSerial(null);
    setGpsGranted(false);
    shiftIdRef.current       = null;
    lastEventTimeRef.current = null;
    lastCoordsRef.current    = null;
    tripCountRef.current     = 0;
    accumKmRef.current       = 0;
  }, []);

  return {
    currentState,
    activeSerial,
    isLoading,
    gpsGranted,                        // ← NUEVO: para el indicador en UI
    tripCount:  tripCountRef.current,
    accumKm:    accumKmRef.current,    // ← NUEVO: km acumulados en jornada
    requestLocationPermission,         // ← NUEVO: llamar al montar pantalla
    advanceState,
    resetShift,
  };
}

// ── Helpers de Supabase ───────────────────────────────────────────────────────

async function createShift(driver, coords) {
  const { data, error } = await supabase
    .from('shifts')
    .insert({
      driver_id:      driver.id,
      current_status: STATES.INICIO_JORNADA,
      started_at:     new Date().toISOString(),
      // Guardar coordenadas del punto de inicio de jornada
      start_lat:      coords?.lat ?? null,
      start_lng:      coords?.lng ?? null,
    })
    .select('id')
    .single();

  if (error) throw new Error(`createShift: ${error.message}`);
  return data.id;
}

async function closeShift(shiftId, { totalKm, totalTrips, totalMinutes }) {
  if (!shiftId) return;
  const { error } = await supabase
    .from('shifts')
    .update({
      ended_at:               new Date().toISOString(),
      current_status:         STATES.FIN_JORNADA,
      total_km:               totalKm,
      total_trips:            totalTrips,
      total_duration_minutes: totalMinutes,
    })
    .eq('id', shiftId);

  if (error) throw new Error(`closeShift: ${error.message}`);
}

async function updateShiftStatus(shiftId, newStatus) {
  if (!shiftId) return;
  const { error } = await supabase
    .from('shifts')
    .update({ current_status: newStatus })
    .eq('id', shiftId);

  if (error) throw new Error(`updateShiftStatus: ${error.message}`);
}

async function insertStateEvent({
  shiftId, driverId, previousStatus, newStatus,
  km, minutes, serial, lat, lng,
}) {
  const { error } = await supabase
    .from('state_events')
    .insert({
      shift_id:           shiftId,
      driver_id:          driverId,
      previous_status:    previousStatus,
      new_status:         newStatus,
      event_at:           new Date().toISOString(),
      km_since_last:      km,
      minutes_since_last: minutes,
      dispatch_serial:    serial,
      lat,
      lng,
    });

  if (error) throw new Error(`insertStateEvent: ${error.message}`);
}

// ── Transiciones (sin cambios) ────────────────────────────────────────────────
function getNextState(current) {
  const transitions = {
    [STATES.IDLE]:           STATES.INICIO_JORNADA,
    [STATES.INICIO_JORNADA]: STATES.LLEGADA_BASE,
    [STATES.LLEGADA_BASE]:   STATES.INICIO_VIAJE,
    [STATES.INICIO_VIAJE]:   STATES.DESCARGANDO,
    [STATES.DESCARGANDO]:    STATES.RETORNANDO,
    [STATES.RETORNANDO]:     STATES.LLEGADA_BASE,
    [STATES.FIN_JORNADA]:    null,
  };
  return transitions[current] ?? null;
}
