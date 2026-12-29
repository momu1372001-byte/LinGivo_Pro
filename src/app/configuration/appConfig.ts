const env = import.meta.env;

export const appConfig = {
  appName: 'Lingivo',
  appVersion: '2.0.0',
  defaultLanguage: 'ar' as const,
  rtlLanguages: ['ar'] as const,
  content: {
    // Optional public URL for a remote manifest.json. Leave empty to use
    // bundled JSON only. This is a content endpoint, not a secret.
    remoteBaseUrl: env.VITE_CONTENT_BASE_URL ?? '',
  },
  supabase: {
    url: env.VITE_SUPABASE_URL ?? '',
    anonKey: env.VITE_SUPABASE_ANON_KEY ?? '',
    get isConfigured() {
      return Boolean(this.url && this.anonKey);
    },
  },
  features: {
    aiEnabled: false,
    premiumPaymentsReal: false,
  },
} as const;

export type AppConfig = typeof appConfig;
