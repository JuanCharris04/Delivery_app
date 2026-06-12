/**
 * src/screens/DriverScreen.js
 *
 * Pantalla principal del conductor — FASE 4 actualizada.
 *
 * Novedades:
 *   - useEffect solicita permisos GPS al montar la pantalla
 *   - Header muestra "📍 GPS Activo" / "📍 Sin GPS" según gpsGranted
 *   - statsRow muestra los km acumulados reales de la jornada
 */

import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  Alert,
} from 'react-native';
import StatusButton  from '../components/StatusButton';
import { useShift, STATES } from '../hooks/useShift';
import { parseDispatchSerial } from '../utils/serial';
import { formatKm } from '../utils/formatters';

// ── Datos del conductor ───────────────────────────────────────────────────────
// Reemplazar id con el UUID real devuelto por Supabase.
const DRIVER = {
  id:               'c145788a-25f5-4f87-b647-9a546b4faa06',  // <-- UUID real del driver
  full_name:        'Conductor1',
  vehicle_plate:    'QEP956',
  telegram_chat_id: null,
};

// ── Configuración visual por estado (sin cambios) ─────────────────────────────
const STATE_CONFIG = {
  [STATES.IDLE]: {
    badge:       '⚫ Sin Jornada',
    badgeColor:  '#475569',
    description: 'Presiona el botón para iniciar tu turno de hoy.',
    action: { label: '🟢  Iniciar Jornada', color: '#16a34a' },
  },
  [STATES.INICIO_JORNADA]: {
    badge:       '🟡 En Camino a Base',
    badgeColor:  '#d97706',
    description: 'Jornada iniciada. Dirígete a la base para cargar.',
    action: { label: '🏠  Llegué a Base', color: '#0891b2' },
  },
  [STATES.LLEGADA_BASE]: {
    badge:       '🔵 En Base',
    badgeColor:  '#0891b2',
    description: 'Estás en base y disponible para un nuevo despacho.',
    action:          { label: '🚛  Iniciar Viaje',    color: '#7c3aed' },
    secondaryAction: { label: '🔴  Terminar Jornada', color: '#dc2626' },
  },
  [STATES.INICIO_VIAJE]: {
    badge:       '🟣 En Viaje',
    badgeColor:  '#7c3aed',
    description: 'En ruta al destino de entrega.',
    action: { label: '📦  Llegué — Descargando', color: '#ea580c' },
  },
  [STATES.DESCARGANDO]: {
    badge:       '🟠 Descargando',
    badgeColor:  '#ea580c',
    description: 'Realizando la descarga en el destino.',
    action: { label: '↩️  Retornar a Base', color: '#0891b2' },
  },
  [STATES.RETORNANDO]: {
    badge:       '🔵 Retornando',
    badgeColor:  '#2563eb',
    description: 'Descarga completa. De regreso a la base.',
    action: { label: '🏠  Llegué a Base', color: '#0891b2' },
  },
  [STATES.FIN_JORNADA]: {
    badge:       '🔴 Fuera de Línea',
    badgeColor:  '#dc2626',
    description: 'Jornada finalizada. ¡Buen trabajo hoy!',
    action: null,
  },
};

// ── Componente principal ──────────────────────────────────────────────────────
export default function DriverScreen() {
  const {
    currentState,
    activeSerial,
    isLoading,
    gpsGranted,
    tripCount,
    accumKm,
    requestLocationPermission,
    advanceState,
    resetShift,
  } = useShift(DRIVER);

  // Solicitar permisos GPS al montar la pantalla (antes de cualquier acción)
  useEffect(() => {
    requestLocationPermission();
  }, []);  // eslint-disable-line react-hooks/exhaustive-deps

  const config = STATE_CONFIG[currentState] ?? STATE_CONFIG[STATES.IDLE];

  const handleTerminarJornada = () => {
    Alert.alert(
      '¿Terminar Jornada?',
      'Se registrará el fin de tu turno y el resumen de kilómetros se enviará a los administradores.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Sí, terminar', style: 'destructive', onPress: () => advanceState(true) },
      ]
    );
  };

  const isActive = currentState !== STATES.IDLE && currentState !== STATES.FIN_JORNADA;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >

        {/* ── Header con indicador GPS ────────────────────────────────── */}
        <View style={styles.header}>
          <Text style={styles.appTitle}>🏍️ Motocarro</Text>
          <Text style={styles.driverName}>{DRIVER.full_name}</Text>

          {/* Placa + badge GPS en la misma fila */}
          <View style={styles.headerMeta}>
            <Text style={styles.plate}>{DRIVER.vehicle_plate}</Text>
            <View style={[
              styles.gpsBadge,
              gpsGranted ? styles.gpsBadgeOn : styles.gpsBadgeOff,
            ]}>
              <Text style={[
                styles.gpsBadgeText,
                gpsGranted ? styles.gpsBadgeTextOn : styles.gpsBadgeTextOff,
              ]}>
                {gpsGranted ? '📍 GPS Activo' : '📍 Sin GPS'}
              </Text>
            </View>
          </View>
        </View>

        {/* ── Badge de estado ─────────────────────────────────────────── */}
        <View style={[styles.badge, { backgroundColor: config.badgeColor + '22' }]}>
          <Text style={[styles.badgeText, { color: config.badgeColor }]}>
            {config.badge}
          </Text>
        </View>

        {/* ── Descripción contextual ──────────────────────────────────── */}
        <Text style={styles.description}>{config.description}</Text>

        {/* ── Card de despacho activo ─────────────────────────────────── */}
        {activeSerial && (
          <View style={styles.serialCard}>
            <Text style={styles.serialLabel}>📋 Despacho Activo</Text>
            <Text style={styles.serialNumber}>#{activeSerial}</Text>
            <Text style={styles.serialSub}>
              {parseDispatchSerial(activeSerial)}
            </Text>
          </View>
        )}

        {/* ── Stats: viajes + km acumulados ───────────────────────────── */}
        {isActive && (
          <View style={styles.statsRow}>
            <StatChip label="Viajes hoy"   value={String(tripCount)} />
            <StatChip label="Km recorridos" value={formatKm(accumKm)} small />
          </View>
        )}

        {/* ── Botones de acción ───────────────────────────────────────── */}
        <View style={styles.actionsContainer}>

          {currentState === STATES.FIN_JORNADA && (
            <StatusButton
              label="🟢  Nueva Jornada"
              color="#16a34a"
              onPress={resetShift}
            />
          )}

          {config.action && currentState !== STATES.FIN_JORNADA && (
            <StatusButton
              label={config.action.label}
              color={config.action.color}
              onPress={() => advanceState(false)}
              isLoading={isLoading}
            />
          )}

          {config.secondaryAction && currentState === STATES.LLEGADA_BASE && (
            <StatusButton
              label={config.secondaryAction.label}
              color={config.secondaryAction.color}
              onPress={handleTerminarJornada}
              isLoading={isLoading}
              disabled={isLoading}
            />
          )}
        </View>

        {/* ── Aviso modo demo ─────────────────────────────────────────── */}
        {!DRIVER.id && (
          <View style={styles.demoNote}>
            <Text style={styles.demoText}>
              ⚠️ Modo demo: driver ID es null.{'\n'}
              Supabase no guardará registros hasta configurar un driver real.
            </Text>
          </View>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}

// ── StatChip ──────────────────────────────────────────────────────────────────
function StatChip({ label, value, small }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipValue}>{value}</Text>
      <Text style={[styles.chipLabel, small && { fontSize: 10 }]}>{label}</Text>
    </View>
  );
}

// ── Estilos ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  scroll: {
    flexGrow:          1,
    paddingHorizontal: 24,
    paddingBottom:     40,
    paddingTop:        16,
    gap:               20,
  },

  // Header
  header: {
    alignItems:    'center',
    paddingVertical: 8,
  },
  appTitle: {
    fontSize:      28,
    fontWeight:    '800',
    color:         '#f1f5f9',
    letterSpacing: -0.5,
  },
  driverName: {
    fontSize:   18,
    fontWeight: '600',
    color:      '#94a3b8',
    marginTop:  4,
  },
  headerMeta: {
    flexDirection:  'row',
    alignItems:     'center',
    gap:            10,
    marginTop:      8,
  },
  plate: {
    fontSize:          13,
    color:             '#475569',
    fontVariant:       ['tabular-nums'],
    backgroundColor:   '#1e293b',
    paddingHorizontal: 10,
    paddingVertical:   3,
    borderRadius:      6,
    overflow:          'hidden',
  },

  // Indicador GPS
  gpsBadge: {
    paddingHorizontal: 10,
    paddingVertical:   3,
    borderRadius:      6,
  },
  gpsBadgeOn: {
    backgroundColor: '#14532d',   // verde oscuro
    borderWidth:     1,
    borderColor:     '#16a34a44',
  },
  gpsBadgeOff: {
    backgroundColor: '#1e293b',   // gris neutro
    borderWidth:     1,
    borderColor:     '#47556933',
  },
  gpsBadgeText: {
    fontSize:   12,
    fontWeight: '600',
  },
  gpsBadgeTextOn: {
    color: '#4ade80',   // verde claro
  },
  gpsBadgeTextOff: {
    color: '#64748b',   // gris
  },

  // Badge de estado
  badge: {
    alignSelf:         'center',
    paddingHorizontal: 20,
    paddingVertical:   10,
    borderRadius:      999,
  },
  badgeText: {
    fontSize:   16,
    fontWeight: '700',
  },

  // Descripción
  description: {
    textAlign:  'center',
    fontSize:   15,
    color:      '#94a3b8',
    lineHeight: 22,
  },

  // Serial card
  serialCard: {
    backgroundColor: '#1e293b',
    borderRadius:    12,
    padding:         16,
    alignItems:      'center',
    borderWidth:     1,
    borderColor:     '#7c3aed44',
  },
  serialLabel: {
    color:        '#a78bfa',
    fontSize:     13,
    fontWeight:   '600',
    marginBottom: 4,
  },
  serialNumber: {
    color:       '#f1f5f9',
    fontSize:    28,
    fontWeight:  '800',
    fontVariant: ['tabular-nums'],
  },
  serialSub: {
    color:     '#64748b',
    fontSize:  12,
    marginTop: 4,
  },

  // Stats row
  statsRow: {
    flexDirection:  'row',
    justifyContent: 'center',
    gap:            12,
  },
  chip: {
    backgroundColor:   '#1e293b',
    borderRadius:      10,
    paddingHorizontal: 20,
    paddingVertical:   10,
    alignItems:        'center',
    minWidth:          110,
  },
  chipValue: {
    color:      '#f1f5f9',
    fontSize:   18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  chipLabel: {
    color:         '#64748b',
    fontSize:      12,
    marginTop:     2,
    textTransform: 'capitalize',
  },

  // Botones
  actionsContainer: {
    gap:       14,
    marginTop: 8,
  },

  // Nota demo
  demoNote: {
    backgroundColor: '#451a0322',
    borderRadius:    8,
    padding:         12,
    borderWidth:     1,
    borderColor:     '#92400e44',
  },
  demoText: {
    color:      '#fbbf24',
    fontSize:   12,
    textAlign:  'center',
    lineHeight: 18,
  },
});
