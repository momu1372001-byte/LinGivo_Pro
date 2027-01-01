import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { appConfig } from '@/app/configuration/appConfig';

let client: SupabaseClient<Database> | null = null;

export function getSupabaseClient(): SupabaseClient<Database> | null {
  if (!appConfig.supabase.isConfigured) return null;
  if (!client) {
    client = createClient<Database>(appConfig.supabase.url, appConfig.supabase.anonKey);
  }
  return client;
}
