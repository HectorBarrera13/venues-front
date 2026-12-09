# Active MVP context

## Requirements and session decisions

The supplied product requirements are preserved here:

- [MVP 01 — Venue and Event Registration](mvp-01-venue-and-event-registration.md)
- [MVP 02 — Event Search and Purchase](mvp-02-event-search-and-purchase.md)
- [MVP 03 — Partner Access contract reference](mvp-03-partner-access.md)

Both source documents are marked Draft, version 1.0. Their contents are product requirements; implementation status is recorded below. They narrow the broader long-term scope in `context/CONTEXT.md` and `context/architechture/arch.md`.

**Current user decisions:** Events and Venues share this frontend. Backstage uses
Ninjava for partner registration and login. The demo remains available in Vite
development mode. When the access token expires, Backstage returns to login.

**Current implementation scope:** Events supports create, read, and update (CRU);
deletion is excluded. Organizers land in Events and venue owners land on the
existing Venue screen. Registration signs in through Ninjava after creating the
account. Token renewal and backend service changes are outside this work.

**T-098:** `/login` now provides fixed mock accounts and persistent sessions,
role-based landing destinations, and sign-out.
**T-098 compatibility follow-up:** The original `VITE_DEV_TOKEN` JWT source is
restored. Venue calls use a supplied JWT independently of the Events mock token;
mock credentials are not sent to Venue. Owner demo login uses the configured
owner JWT's identity when available. Sign-out suppresses the development fallback
across reloads, and explicit login re-enables it. No JWT is generated in the browser.
**T-094:** Protected Backstage paths require a session; `/login` and `/register` are public. Direct links and
history navigation redirect without mounting protected views. Invalid/expired
sessions return to login, and API rejection clears the credential before redirecting
to avoid a login loop. Active JWT expiry notifies the UI automatically; mock
sessions do not expire.
**T-092:** Organizer sessions can access the Events namespace; venue-owner
sessions can access the Venue namespace. Wrong-role direct links show access denied,
and unknown pages no longer fall back to Venue views. Venue create/edit/delete UI
actions are guarded, including handler checks and ownership for existing local
edit/delete actions. Event create/update permissions are defined for the upcoming
integration; no Event delete permission exists. Views reset when identity changes,
and responses from the previous session are discarded. Backend authorization
remains the owning service's responsibility.
**T-095:** `/register` now has username, password/confirmation and invitation code,
with a role-free request and frontend mock registration. Login accepts usernames.
Demo registrations map to existing backend fixture identities and last only until
page reload; production Auth communication is deferred. The current Ninjava
minimum is eight characters, with no documented character-class requirement.
**T-096:** Role-free registration is verified at the UI, payload, and mock adapter
boundaries. Explicit and inherited role/identity fields are excluded from the
payload. Direct mock calls ignore spoofed roles in both directions, and subsequent
login retains the invitation role. No real Auth backend enforcement is claimed;
production authorization remains with Ninjava.
**T-097:** Registration now provides live password/confirmation feedback after
interaction, rechecks confirmation when either value changes, and focuses the
first invalid field on submission. The form and mock adapter share the documented
eight-character minimum. Password values are preserved exactly; no character-class
requirements are added. Invalid registrations do not consume demo invitations.

**T-091:** Organizer event registration now lives at `/events/register`, with
refreshed Venue catalogue loading, required-field/calendar/future-time/UUID
validation, separate Events client configuration, and POST confirmation. Dates
are entered with an explicit time in the displayed browser timezone and sent as
UTC timestamps to match the existing backend. The frontend does not filter the
catalogue by owner. Venue backend catalogue visibility and credential acceptance
remain unverified. Events details/update integration remains pending.

**T-147:** `/events` now lists the current organizer's events with pagination,
metadata/status/date display, independently loaded venue names, and loading/empty/
retry states. Requests are cancelled on navigation/session changes, with old data
hidden while the new request is pending.
**T-148 & T-150:** `/events/{id}` renders event detail metadata, scheduled dates,
and resolved Venue name/location with edit link gated to the owning organizer;
`/events/{id}/edit` prefills persisted data, shows the browser timezone, converts
dates without timezone shifts, prevents concurrent submissions, preserves inputs on
error, and persists via `PATCH /api/v1/events/{id}`.
**T-149 & T-151:** `dsaster-event-management` implements ownership-protected
`PATCH /api/v1/events/{id}` with atomic transactions and explicit schedule
targeting, and `HttpVenueClient` aligns with live `venue-service` (`GET /venues/{id}`
with HS256 bearer JWT via `VENUE_SERVICE_TOKEN`). Live integration verification
against running MongoDB/PostgreSQL services is documented in
`docs/integration-verification.md`.

## MVP 01 — Partner registration

- Owners register a venue with mandatory name, description and free-text location.
- Organizers register an event with mandatory name, artist, valid calendar date and an existing venue selected from the complete venue catalogue.
- Records are attributable to the creating partner. Mock identity should come from the agreed session/provider, not an identity input in a form.
- Success persists the record and displays confirmation. Missing/invalid fields and nonexistent venues must be rejected.
- Role and session behavior uses the agreed mock for now.

## MVP 02 — Public search and purchase

- Unauthenticated visitors search by case-insensitive event-name substring only.
- Results show event name, artist, date and venue name; no matches is a normal empty state.
- Newly registered events become searchable within one minute.
- Details also show venue location and offer purchase.
- A mandatory full-name/email form issues exactly one persisted ticket per successful purchase.
- Repeated submission while processing must not issue duplicate tickets. Separate purchases by the same person remain valid and get different, globally unique codes.
- Confirmation displays event information, holder name and code immediately.

Search is owned by Error200; Booking by Sap-atitos. Their repositories/contracts have not been inspected. Shared partner views do not imply that the public fan journey is implemented here.

## Current implementation and gaps

Reviewed Events backend: `dsaster-event-management` `v0.2.0` (`10ef54c`) and live Venue backend: `HectorBarrera13/venues`.

- Backstage is updated to the `dsaster-event-management` `v0.2.0` C1–C6 contract:
  - Draft creation (`POST /api/v1/events` with `Idempotency-Key` UUID header and show details).
  - Organizer event listing (`GET /api/v1/events/mine` with `status` filter and pagination).
  - Full `EventDto` detail view (`/events/{id}`) with zone USD pricing (thousandths), sales window, publication/lock badges, and C4 scheduling checklist.
  - Multi-section edit workspace (`/events/{id}/edit`) supporting `PATCH /api/v1/events/{id}`, `PUT /api/v1/events/{id}/venue` (loading live seat-map zones via `VenueApiClient.getMap`), `PUT /api/v1/events/{id}/sales-window`, and `POST /api/v1/events/{id}/schedule`, plus `409 Conflict` lock handling once sales open.
- Live Backstage sessions use the Ninjava HS256 JWT for Venues and Events; Event Service `v0.2.0` accepts only verified HS256 tokens (mock tokens were removed on the backend). The previous `VITE_DEV_TOKEN` compatibility path remains available in frontend demo mode.

## Explicitly excluded

Seat maps, sections, rows, seats, capacity, categories, prices, on-sale scheduling, event deletion, venue editing/deletion, media, analytics, payments, queues, holds/countdowns, email delivery, QR codes, fan accounts and ticket recovery after leaving confirmation are outside this implementation. Event updating is explicitly included by the current user decision.

## Next frontend work

Open and validate repository PRs (Ticket #152) and maintain Search/Booking boundaries without inventing undeclared endpoints.
