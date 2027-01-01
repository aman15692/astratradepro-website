# Build 73 website update

AI request validation, bounded payload, telemetry allowlist, best-effort per-isolate throttling and generic fallback errors. No change to existing Cloudflare/Supabase bindings or license endpoints. Run `node --test tests/ai-explain.test.js` (3 tests passed against mocked binding). No production deployment or AI quota verification. See deployment guide supplied separately.
