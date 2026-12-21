import 'react-native-url-polyfill/auto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const SECURE_STORAGE_CHUNK_SIZE = 1500;
const SECURE_STORAGE_MAX_CHUNKS = 64;

type SupabaseConfig = {
  url: string;
  publishableKey: string;
};

function getSupabaseConfig(): SupabaseConfig {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey =
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !publishableKey) {
    throw new Error(
      'Mobile Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in the mobile app environment.',
    );
  }

  return { url: url.replace(/\/+$/, ''), publishableKey };
}

export function getSupabaseConfigurationError(): string | null {
  try {
    getSupabaseConfig();
    return null;
  } catch (caught) {
    return caught instanceof Error ? caught.message : 'Supabase is not configured for this mobile app.';
  }
}

function getWebStorage() {
  if (typeof localStorage === 'undefined') {
    throw new Error('Browser storage is not available for Supabase sign-in.');
  }
  return localStorage;
}

const authStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') return getWebStorage().getItem(key);

    const countValue = await SecureStore.getItemAsync(`${key}.count`);
    if (countValue === null) return null;
    const count = Number(countValue);
    if (!Number.isInteger(count) || count < 1 || count > SECURE_STORAGE_MAX_CHUNKS) {
      throw new Error('The saved sign-in session is invalid. Sign in again.');
    }

    const chunks: string[] = [];
    for (let index = 0; index < count; index += 1) {
      const chunk = await SecureStore.getItemAsync(`${key}.chunk.${index}`);
      if (chunk === null) throw new Error('The saved sign-in session is incomplete. Sign in again.');
      chunks.push(chunk);
    }
    return decodeURIComponent(chunks.join(''));
  },

  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      getWebStorage().setItem(key, value);
      return;
    }

    const encoded = encodeURIComponent(value);
    const chunks = encoded.match(new RegExp(`.{1,${SECURE_STORAGE_CHUNK_SIZE}}`, 'g')) ?? [''];
    if (chunks.length > SECURE_STORAGE_MAX_CHUNKS) {
      throw new Error('The sign-in session is too large to store securely on this device.');
    }

    const previousCount = Number((await SecureStore.getItemAsync(`${key}.count`)) ?? 0);
    for (let index = 0; index < chunks.length; index += 1) {
      await SecureStore.setItemAsync(`${key}.chunk.${index}`, chunks[index]);
    }
    await SecureStore.setItemAsync(`${key}.count`, String(chunks.length));
    for (let index = chunks.length; index < previousCount; index += 1) {
      await SecureStore.deleteItemAsync(`${key}.chunk.${index}`);
    }
  },

  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      getWebStorage().removeItem(key);
      return;
    }

    const count = Number((await SecureStore.getItemAsync(`${key}.count`)) ?? 0);
    if (Number.isInteger(count) && count > 0 && count <= SECURE_STORAGE_MAX_CHUNKS) {
      for (let index = 0; index < count; index += 1) {
        await SecureStore.deleteItemAsync(`${key}.chunk.${index}`);
      }
    }
    await SecureStore.deleteItemAsync(`${key}.count`);
  },
};

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!client) {
    const config = getSupabaseConfig();
    client = createClient(config.url, config.publishableKey, {
      auth: {
        storage: authStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}

