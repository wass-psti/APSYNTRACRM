# CP-CHATROOM-01F.2B.6 — inactive private binding adapter

The current production configuration is deliberately unchanged. This source
is not a deployment, a billable Container, a new authorization policy or a
public native conversion endpoint.

The candidate uses the direct Durable Object Container API. The existing
same-origin signed Storage transport obtains the private stub only after an
authorized original read. The stub forwards only bytes and the four legacy
format paths. A shared readiness check starts the pinned named image with
Internet access disabled; one request cancellation does not cancel another
request's startup. Inactivity timeout is 60 seconds. The existing 45-second
transport and 50-second client deadlines remain unchanged. The initial 8-second
readiness budget must be tested against actual provider cold startup. The
binding never retries a document conversion.

Before activation, independently verify the account plan and expenditure
authorization, compatibility of the pinned Wrangler version and runtime flags
(including request-signal propagation), exact asset routing and rollback
behavior. The deployment must provide trusted SUPABASE_URL and
SUPABASE_PUBLISHABLE_KEY (never a service-role key), CHATROOM_OFFICE namespace
and explicitly approved CHATROOM_OFFICE_INSTANCE. Configure only the exact
preview route as worker-first; all other assets retain existing behavior.
Register the private Container/SQLite Durable Object and named image using
a reviewed deployment configuration after approval. Use an actual image built
from the qualified AMD64 Dockerfile and verified binary; do not assume a
different instance allocation matches the qualified 2 CPU/2 GiB environment.

The direct durable_object scheduling policy is beta. Verify availability and
schema support rather than migrating the entire existing application or
upgrading unrelated infrastructure. Confirm genuine request abort reaches the
native process, idle shutdown, cold starts, failure fallbacks, signed
attachment isolation and exact original downloads before operational closure.
No environment or subscription changes are part of this candidate.

Run the dedicated simulated-provider tests:
    node --test frontend/tests/chatroom-office-private-binding.test.mjs
