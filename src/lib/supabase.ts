import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Replaced at build time by Vite (see vite.config.ts). Undefined when tests run in Node.
declare const __SUPABASE_URL__: string;
declare const __SUPABASE_ANON_KEY__: string;

const DB_CONFIG_STORAGE_KEY = 'ayesh_supabase_connection';

export interface SavedDatabaseConfig {
  url: string;
  anonKey: string;
  lastConnectedAt?: string;
}

const envUrl = typeof __SUPABASE_URL__ !== 'undefined' ? __SUPABASE_URL__ : '';
const envAnonKey = typeof __SUPABASE_ANON_KEY__ !== 'undefined' ? __SUPABASE_ANON_KEY__ : '';

export function getSavedDatabaseConfig(): SavedDatabaseConfig {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(DB_CONFIG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.url && parsed?.anonKey) {
          return {
            url: String(parsed.url).trim(),
            anonKey: String(parsed.anonKey).trim(),
            lastConnectedAt: parsed.lastConnectedAt,
          };
        }
      }
    }
  } catch {}
  return {
    url: envUrl.trim(),
    anonKey: envAnonKey.trim(),
  };
}

function isValidSupabaseConfig(url: string, anonKey: string): boolean {
  return Boolean(
    url &&
    anonKey &&
    !url.includes('your-project') &&
    url.startsWith('https://')
  );
}

const initialConfig = getSavedDatabaseConfig();

export let isLiveSupabaseConfigured = isValidSupabaseConfig(
  initialConfig.url,
  initialConfig.anonKey
);

export let supabase: SupabaseClient | null = isLiveSupabaseConfigured
  ? createClient(initialConfig.url, initialConfig.anonKey)
  : null;

export function saveDatabaseConfig(config: SavedDatabaseConfig): boolean {
  const clean: SavedDatabaseConfig = {
    url: config.url.trim().replace(/\/+$/, ''),
    anonKey: config.anonKey.trim(),
    lastConnectedAt: config.lastConnectedAt,
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DB_CONFIG_STORAGE_KEY, JSON.stringify(clean));
    }
  } catch (e) {
    console.error('Failed to persist database config', e);
  }
  isLiveSupabaseConfigured = isValidSupabaseConfig(clean.url, clean.anonKey);
  supabase = isLiveSupabaseConfigured ? createClient(clean.url, clean.anonKey) : null;
  return isLiveSupabaseConfigured;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value?: string | null): boolean {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function toUuidOrNull(value?: string | null): string | null {
  return isValidUuid(value) ? value!.trim() : null;
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function testDatabaseConnection(
  url: string,
  anonKey: string
): Promise<{ ok: boolean; message: string; testedAt: string }> {
  const testedAt = new Date().toISOString();
  const cleanUrl = url.trim().replace(/\/+$/, '');
  const cleanKey = anonKey.trim();

  if (!isValidSupabaseConfig(cleanUrl, cleanKey)) {
    return {
      ok: false,
      message: 'Please enter a valid https:// Supabase Project URL and Publishable API Key.',
      testedAt,
    };
  }

  try {
    const res = await fetch(`${cleanUrl}/auth/v1/settings`, {
      headers: { apikey: cleanKey },
    });
    if (!res.ok) {
      return {
        ok: false,
        message: `Supabase rejected the connection (HTTP ${res.status}). Check your URL and Publishable Key.`,
        testedAt,
      };
    }

    const tempClient = createClient(cleanUrl, cleanKey);
    const { error: rpcError } = await tempClient.rpc('get_inventory_items');
    if (rpcError) {
      return {
        ok: true,
        message: 'Connected to Supabase project (Auth endpoint verified).',
        testedAt,
      };
    }

    return {
      ok: true,
      message: 'Connected to Supabase database successfully!',
      testedAt,
    };
  } catch (err: any) {
    return {
      ok: false,
      message: err?.message || 'Network error while connecting to Supabase.',
      testedAt,
    };
  }
}
