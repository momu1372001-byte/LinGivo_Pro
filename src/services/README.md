# Application services

Services encapsulate external systems and platform capabilities behind typed interfaces.

Planned boundaries include Supabase/data access, AI providers, audio playback, speech recognition and synthesis, storage, analytics, and notifications. Add a service module when its implementation begins; do not create speculative empty adapters.

Rules:

- UI components must not call provider SDKs directly.
- Secret API keys must remain server-side and must never be exposed through `VITE_*` variables.
- Every integration must expose clear configured, unavailable, loading, and error behavior.
- Do not report simulated or unconfigured integrations as working.
- Platform-specific implementations should sit behind stable service contracts.
