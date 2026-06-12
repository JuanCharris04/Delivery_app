/**
 * src/config/supabase.js
 *
 * Inicializa y exporta el cliente de Supabase.
 *
 * Uso:
 *   import { supabase } from '../config/supabase';
 */

// Polyfill requerido por supabase-js en React Native
import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL  = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

// Guard: falla en desarrollo si olvidaste configurar el .env
if (!SUPABASE_URL || !SUPABASE_ANON) {
  throw new Error(
    '❌ Faltan variables de entorno de Supabase.\n' +
    'Revisa EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY en tu .env'
  );
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON, {
  auth: {
    // En apps móviles usamos almacenamiento local, no cookies
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
