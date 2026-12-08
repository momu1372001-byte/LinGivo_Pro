import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { appConfig } from '@/app/configuration/appConfig';

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!appConfig.supabase.isConfigured) return null;
  if (!client) {
    client = createClient(appConfig.supabase.url, appConfig.supabase.anonKey);
  }
  return client;
}
