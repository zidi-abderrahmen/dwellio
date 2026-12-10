import 'react-native-url-polyfill/auto';

import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase URL or anon key. Check your environment variables.',
  );
}

const storageKey = 'supabase.auth.token';

const secureStorage = {
  getItem: async (key: string) => {
    return await SecureStore.getItemAsync(key);
  },
  setItem: async (key: string, value: string) => {
    await SecureStore.setItemAsync(key, value);
  },
  removeItem: async (key: string) => {
    await SecureStore.deleteItemAsync(key);
  },
};

// One-time migration from AsyncStorage
async function migrateSession() {
  try {
    const legacy = await AsyncStorage.getItem(storageKey);
    if (legacy) {
      await SecureStore.setItemAsync(storageKey, legacy);
      await AsyncStorage.removeItem(storageKey);
    }
  } catch {
    // best-effort
  }
}
void migrateSession();

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: secureStorage as any,
    storageKey,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
