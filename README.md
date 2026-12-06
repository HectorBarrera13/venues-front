<div align="center">

# Ticket D-Saster - Venues & Events Frontend

[![React](https://img.shields.io/badge/React-19.2-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-v22.14.0-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900?style=flat-square&logo=leaflet&logoColor=white)](https://leafletjs.com/)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-FE5196?style=flat-square&logo=conventionalcommits&logoColor=white)](https://conventionalcommits.org)
[![Team](https://img.shields.io/badge/Team-SubAgentes-0052CC?style=flat-square)](https://github.com/HectorBarrera13/venues-front)

Shared Backstage frontend for venue owners and event organizers in the **Ticket D-Saster** platform. It provides an administrative interface within the Backstage portal to register physical spaces, inspect venue catalogs, edit information, and pick geographical coordinates via an interactive map.

The Venues domain is maintained by **Team SubAgentes** and the Events domain by **Team Aura**.

</div>

---

## Features

- **Venue Catalog**: View owned venues with loading skeletons, empty states, and deletion support.
- **Interactive Map Picker**: Leaflet and OpenStreetMap integration for bidirectional geocoding (click-to-pin and debounced search via Nominatim).
- **Registration & Editing**: Form validation for venue details with in-place modal editing.
- **Role-Based Guards**: UI boundaries restricting venue mutations to the `venue_owner` role.
- **Event Registration & Listing**: Organizers register events and browse their paginated event list. Detail and update screens remain pending.
- **Resilient API Handling**: Typed client errors separating validation (400) and authorization (403) failures.

---

Backstage uses Ninjava Auth by default. See [context/product/now.md](context/product/now.md) for requirements and exclusions. Existing venue edit/delete actions affect local state only.

### Partner registration and login

Start Ninjava on port 4000 and run `npm run dev`. Vite proxies `/auth` to
`http://localhost:4000`. In a deployment, route `/auth` to Ninjava on the same origin
or set `VITE_AUTH_API_BASE_URL` to the origin or gateway prefix before `/auth`.
A separate origin must allow Backstage through CORS.

Open `/register` with a staff-issued invitation. Ninjava assigns the role and
creates the account. Backstage then signs in once. If that sign-in fails, the
registration confirmation links to `/login`. On sign-in, Backstage saves only
the access token. Owners land at `/` and organizers at `/events`. The JWT is
sent to both protected APIs. Expiry, sign-out and an API `401` end the session.

Venues and Events must accept the HS256 JWT signed by Ninjava. Keep the signing
secret in the backend environment. Run Events with `MOCK_AUTH=false` for the live flow.

### Mock partner sign-in (T-098)

Set `VITE_AUTH_MODE=mock` in `.env` and restart Vite. This option applies to the
development server and keeps demo sessions separate from Ninjava sessions.
Open `/login`. Use `organizer@example.com` or `owner@example.com`, with password
`Backstage123!` for either account. The account determines the role; there is no
role selector. Organizers land on `/events` (a placeholder until Events integration)
and owners land on the existing Venue screen at `/`.

The session survives reloads. **Cerrar sesión** clears it and returns to login.
No Auth service requests are made. These frontend fixtures produce `mock:<uuid>`
credentials matching the Events backend's development partners. Venue calls use
a supplied JWT instead; mock credentials are never sent to Venue. Existing
persisted JWT sessions remain readable.

### Venue credential compatibility (T-098 follow-up)

The original `VITE_DEV_TOKEN` JWT fallback is restored. Session credentials still
prefer an explicit in-memory token, then `ds-aster.access-token` in localStorage,
then the development token. Venue calls preserve a supplied JWT independently of
an organizer's Events mock session. Venue URLs and request bodies are unchanged.

Set `VITE_DEV_TOKEN` in `.env` to the JWT supplied by the existing Venue/Auth
workflow, then restart Vite. When logging in as the owner demo, a supplied
`VENUE_OWNER` JWT is used as the active session so venue filtering uses its original
`sub`, not the fixed demo UUID. If you were already logged in as the owner demo,
sign out and log in again after configuring the token. Organizer demo login
continues using the Events mock credential, including when a Venue JWT is configured.

Signing out clears stored credentials and suppresses development-token fallback
across reloads. An explicit login re-enables it. Without a supplied JWT, owner demo
screens remain available but Venue calls omit Authorization; no JWT is fabricated.
The frontend only decodes claims for selection and display. Venue is responsible
for checking the supplied token; live backend acceptance remains unverified.

### Demo invitation registration (T-095)

Choose **Registrarme con invitación** on login, or open `/register`. Enter a
username, password (at least eight characters), confirmation, and invitation code.
There is no role selector: the invitation determines the role. The current
Ninjava contract uses usernames, not email addresses; the original email-shaped
demo usernames still work on login.

Demo invitations: `K7PX-3MZQ-9HTA` for an organizer, `V7PX-3MZQ-9HTA` for an owner.
After registration, use the form's **Iniciar sesión** link and sign in with the new
credentials. Each invitation can be used once per page lifetime. Duplicate usernames
and invalid/used codes show errors without consuming valid codes on failure.

This remains frontend-only authentication. Accounts reuse the existing backend
fixture identities; credentials and invitation-use state reset on page reload.
No Auth API is called and new passwords are not persisted. See
[the Ninjava contract reference](context/product/mvp-03-partner-access.md).

T-096 verifies that registration exposes only username, passwords, and invitation
code, with no hidden or selectable role field. The request allowlist excludes role
and identity metadata, including inherited properties. Mock adapter tests bypass
the form and attempt role spoofing for both invitation types; subsequent login
must still have the invitation's role. These are frontend/mock contract checks,
not a substitute for authorization by the real Auth service.

T-097 adds live password and confirmation feedback after typing or leaving a field.
The minimum is eight characters; there are no additional case, number, or symbol
rules. Changing the original password rechecks confirmation immediately. Passwords
are not trimmed or case-normalized. Invalid values block registration, and submitting
an invalid form focuses the first field with an error. The form and mock adapter
share the same length policy.

To check manually at `/register`, enter seven characters and verify the inline
minimum error, then add an eighth. Enter a different confirmation, correct it,
and change the original password again: confirmation should become invalid again.
Use a length-only password such as `abcdefgh` to verify that no extra character
requirements are imposed. Empty fields should not show errors before interaction.

### Unauthenticated redirects (T-094)

Without a valid session, opening any protected Backstage path redirects to `/login` before
protected views mount or issue requests. Malformed credentials, unknown mock IDs,
and expired JWTs are treated as signed out. Active JWT expiry updates the UI;
mock sessions have no expiration. An API `401` clears the rejected credential
before returning to login. Redirects replace browser history and avoid repeating
the same navigation. `/login` and invitation registration at `/register` are public.

To check manually, sign out and open `/events`, `/venues/register`, and `/` directly.
Each should show login at `/login`. Sign in, sign out, and press Back: protected
content must stay unavailable. To test an invalid session, set
`ds-aster.access-token` to `mock:unknown` in browser localStorage, then reload a
protected URL.

### Partner role guards (T-092)

Organizers can open Events views; venue owners can open Venue views. Direct links
to the other role's section display an access-denied panel with a link back to the
partner's panel. Unknown pages display a not-found panel. Denied views do not mount
or start API requests. Venue actions are hidden for other roles; existing local
edit/delete handlers also check ownership. Event create/update permissions are
defined for the upcoming integration, with deletion excluded.

To check manually, sign in as the organizer and open `/` and `/venues/register`.
Both should show access denied. Sign in as the owner and open `/events`; it should
also show access denied. `/unknown` should show page not found for either account.
The organizer header must not show **Registrar recinto**. Switching accounts
resets view state so the previous partner's data cannot remain on screen.

### Event registration (T-091)

Sign in as `organizer@example.com` and choose **Registrar evento**, or open
`/events/register`. The form requests the existing Venue catalogue each time it
opens, without applying the owner filter used by “Mis recintos”. The Venue service
must expose the complete catalogue to the organizer; that backend behavior and
acceptance of the supplied Venue JWT are still unverified. Catalogue errors and
empty results disable submission instead of supplying fake venue records.

Enter a future date/time in the displayed browser timezone. The frontend converts
it to UTC and sends `POST /api/v1/events`, with the session bearer token and no
organizer identity in the body. Venue IDs must be UUIDs. Success displays the
server's `201` confirmation; errors preserve the form and allow retry. Repeated
clicks while a request is pending are blocked. The API has no idempotency key, so
this does not guarantee deduplication after an interrupted response or manual retry.

For local testing, run Events on port 3000 and configure `VITE_API_BASE_URL` for
your Venue service. Leave `VITE_EVENTS_API_BASE_URL` empty to use the separate
`/events-api` development proxy, or set it to the Events service origin.

---

## Tech Stack

| Technology | Purpose |
|---|---|
| **React 19** | Component-driven user interface |
| **Vite 8** | Development server and build bundler |
| **Leaflet & React-Leaflet** | Interactive map and spatial picker |
| **ESLint 10** | Static code analysis and linting |
| **Husky** | Git commit-msg hook validation |

---

## Getting Started

### Prerequisites

- **Node.js**: `v22.14.0` (specified in `.nvmrc`)
- **npm**: `v10+`

```bash
nvm use
```

### Installation

```bash
git clone https://github.com/HectorBarrera13/venues-front.git
cd venues-front
npm install
```

### Environment Configuration

Create a local environment file based on the example:

```bash
cp .env.example .env
```

| Variable | Description | Default |
|---|---|---|
| `VITE_API_BASE_URL` | Base URL for the venue-service API or gateway | `/api` |
| `VITE_EVENTS_API_BASE_URL` | Events service origin (without `/api/v1/events`) | `/events-api` |
| `VITE_AUTH_API_BASE_URL` | Auth origin or gateway prefix before `/auth` | Same origin |
| `VITE_AUTH_MODE` | Set to `mock` to enable demo auth on the Vite development server | Ninjava |
| `VITE_DEV_TOKEN` | Optional Venue JWT used by demo auth | Empty |
| `VITE_USE_MOCK` | `true` serves the venue-service contract from the in-browser mock (VEN-005) | Empty (off) |

`VITE_API_BASE_URL` configures the existing Venue client. Events uses a separate
client and `/events-api` development proxy that preserves `/api/v1/events`.
Production hosting must configure that proxy or supply an Events origin with CORS.

### Venue contract mock (VEN-005)

The Venue API can be served by a deterministic in-browser mock built with
[MSW](https://mswjs.io), so the Backstage runs with no backend at all:

```bash
cp .env.example .env
# in .env:
#   VITE_AUTH_MODE = mock
#   VITE_USE_MOCK = true
#   VITE_DEV_TOKEN = eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiIyMjIyMjIyMi0yMjIyLTIyMjItMjIyMi0yMjIyMjIyMjIyMjIiLCJyb2xlIjoiVkVOVUVfT1dORVIiLCJuYW1lIjoiUHJvcGlldGFyaW8gZGVtbyJ9.mock
npm run dev
```

Sign in as `owner@example.com` / `Backstage123!`. The demo JWT above is unsigned and only the mock
accepts it; its `sub` is the demo owner, who owns the seeded venues.

What the mock serves (contract: `openapi.json` and `docs/map-format.md` in the `venues` repository):

| Request | Mock behaviour |
|---|---|
| `GET /venues` | `{ data, pagination }` with `page`/`limit` and the `country`, `city`, `name`, `lat`+`lng`+`radius_km` filters. A filter with no match returns an empty page. |
| `POST /venues` | Same `400` rules as the backend (the message names the field), `409 { error, existingVenueId }` for a duplicate `osmRef` (seeded: `way:24930346`), `201` otherwise |
| `GET /venues/{id}` | `200` / `404` |
| `POST /venues/{id}/map` | `403` unless the token owns the venue, `400` for malformed payloads, `422` for the shared invalid fixtures, `201` with versions `1`, `2`, … |
| `GET /venues/{id}/map[?version=N]` | Latest or given version; `404` without map or for an unknown version |

Every request needs `Authorization: Bearer <JWT>` (`401` otherwise) with role `VENUE_OWNER` or `ORGANIZER`.
The data lives in memory, so a reload restarts from the same three seeded venues, ids and timestamps.

**Forcing a `422`.** The mock does not run the map rules: it answers `422` when the saved map is exactly
one of the invalid fixtures. To see any `422` while drawing a map, set the scenario in the browser console
and save:

```js
localStorage.setItem('venues-mock:map-scenario', 'multi-error.json') // any file of src/mocks/fixtures/maps
localStorage.removeItem('venues-mock:map-scenario')                  // back to 201
```

**Fixtures.** `src/mocks/fixtures/maps/` is a copy of `tests/fixtures/maps/` from the `venues`
repository at the commit written in `SOURCE`. Never edit it by hand; refresh it with
`scripts/sync-map-fixtures.sh <commit>`.

**Switching to the real backend** only means removing `VITE_USE_MOCK` (and using a real JWT):
the client code, URLs and payloads are the same. The `/api` dev proxy in `vite.config.js` keeps
pointing at `localhost:3000`.

### Organizer event list (T-147)

`/events` now requests `GET /api/v1/events` with the current organizer ID, page,
and page size. It displays name, artist, scheduled times in the browser timezone,
venue name, and status. Page sizes are 10, 25, and 50. Changing the page size starts
at page one; a page that disappears after concurrent changes returns to the last
available page. Loading, empty, and error states include registration/retry actions.

Venue names load independently through the existing Venue client. A catalogue
failure leaves the event list usable and offers a separate retry. Session changes
reset the view and cancel previous requests. The frontend organizer filter is a
management-view restriction, not backend authorization: the existing read API is public.

Event cards link to `/events/{id}` for T-148, which is still pending. Live browser
verification of T-147 requires running the frontend development server; automated
coverage includes request contracts, pagination, response filtering, and rendered UI.

### Running Locally

```bash
# Start development server with HMR
npm run dev

# Build production bundle
npm run build

# Preview production build
npm run preview
```

---

## Available Scripts

| Script | Command | Description |
|---|---|---|
| Development | `npm run dev` | Starts Vite dev server (default: `http://localhost:5173`) |
| Build | `npm run build` | Compiles production assets into `dist/` |
| Preview | `npm run preview` | Serves the production build locally |
| Lint | `npm run lint` | Runs ESLint across all source files |
| Test | `npm test` | Runs the full unit, MSW contract-mock and UI test suite (`node --test tests/*.test.js`; see [`tests/README.md`](tests/README.md)) |

---

## Project Structure

```text
src/
├── assets/          # Static images and svg assets
├── components/      # React UI components (Map picker, forms, cards, modals)
├── hooks/           # Custom React hooks (useCreateVenue, useCurrentUser)
├── services/        # API client and user state service
├── App.css          # Design tokens and global application styles
├── App.jsx          # Root component and view router
└── main.jsx         # Application entry point
```

---

## Documentation & API

- **API Reference & Contracts**: See [docs/api.md](docs/api.md) for Venue and Events endpoints, payloads, and backend OpenAPI details.
- **Platform Architecture**: See [docs/architecture.md](docs/architecture.md) for system context, team domains, and C4 references.
- **Operational Standards**: See [`AGENTS.md`](./AGENTS.md) for repository rules and CI/CD policies.
