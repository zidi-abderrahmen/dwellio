import 'react-native-url-polyfill/auto';

import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

import {
  getDefaultSessionStorageKey,
  migrateLegacySession,
} from './sessionMigration';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase URL or anon key. Check your environment variables.',
  );
}

// Must match the default key used by supabase-js, which is also the key the
// pre-remediation app used with AsyncStorage.
const storageKey = getDefaultSessionStorageKey(supabaseUrl);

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

// Resolves once the legacy session has been moved. Auth operations await it
// before touching storage so the first read already sees the migrated session.
const sessionMigration = migrateLegacySession({
  secureStorage,
  asyncStorage: AsyncStorage,
  destinationKey: storageKey,
});

const gatedStorage = {
  getItem: async (key: string) => {
    await sessionMigration;
    return await secureStorage.getItem(key);
  },
  setItem: async (key: string, value: string) => {
    await sessionMigration;
    await secureStorage.setItem(key, value);
  },
  removeItem: async (key: string) => {
    await sessionMigration;
    await secureStorage.removeItem(key);
  },
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: gatedStorage,
    storageKey,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
