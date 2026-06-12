/**
 * src/components/StatusButton.js
 *
 * Botón principal de acción del conductor.
 * Grande, claro y con feedback visual de carga.
 *
 * Props:
 *   label      {string}   - Texto del botón
 *   onPress    {function} - Callback al presionar
 *   color      {string}   - Color de fondo (hex)
 *   disabled   {boolean}  - Deshabilitar mientras carga
 *   isLoading  {boolean}  - Muestra spinner si true
 */

import React from 'react';
import {
  TouchableOpacity,
  Text,
  ActivityIndicator,
  StyleSheet,
  View,
} from 'react-native';

export default function StatusButton({
  label,
  onPress,
  color     = '#3b82f6',
  disabled  = false,
  isLoading = false,
}) {
  const isDisabled = disabled || isLoading;

  return (
    <TouchableOpacity
      style={[
        styles.button,
        { backgroundColor: color },
        isDisabled && styles.disabled,
      ]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.75}
    >
      {isLoading ? (
        <View style={styles.row}>
          <ActivityIndicator color="#ffffff" size="small" />
          <Text style={[styles.label, { marginLeft: 10 }]}>Registrando...</Text>
        </View>
      ) : (
        <Text style={styles.label}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    width:         '100%',
    paddingVertical: 22,
    borderRadius:  16,
    alignItems:    'center',
    justifyContent:'center',
    // Sombra iOS
    shadowColor:   '#000',
    shadowOffset:  { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius:  6,
    // Sombra Android
    elevation:     6,
  },
  disabled: {
    opacity: 0.45,
  },
  label: {
    fontSize:   20,
    fontWeight: '700',
    color:      '#ffffff',
    letterSpacing: 0.3,
  },
  row: {
    flexDirection:  'row',
    alignItems:     'center',
    justifyContent: 'center',
  },
});
