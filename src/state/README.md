# Application state

This directory will contain domain state and persistence coordination when those systems are implemented.

Keep transient interface state local to the relevant component or feature. Place durable learning state, account preferences, and synchronization concerns here only when they have clear domain ownership.

Persistence adapters must be separated from state consumers so local storage, remote database, and offline synchronization can evolve without rewriting feature screens. Do not introduce a single global store for unrelated concerns.
