# API Reference

This document outlines the API Venue contracts consumed by `venues-front` and Events contracts available for frontend integration.

## Overview

The shared frontend integrates with `venue-service` and `dsaster-event-management`, directly or through the platform gateway. Event registration and organizer listing are connected. `VITE_API_BASE_URL` configures Venue; `VITE_EVENTS_API_BASE_URL` configures the Events origin, with `/api/v1/events` appended by the client.

- OpenAPI Specification: Maintained in the `venue-service` repository and published as `openapi.yml` with backend releases.

- Events Specification: `openapi.yml` and `docs/event-propagation/contract-event-service.md` in [dsaster-event-management](https://github.com/hjanssena/dsaster-event-management) (`v0.2.0`, `10ef54c`), generated with `cargo run --bin generate_openapi`.
- Backstage uses the Ninjava access token by default. Demo auth is available on the Vite development server with `VITE_AUTH_MODE=mock` (note: Event Service `v0.2.0` accepts only verified HS256 JWTs and no longer accepts mock tokens).

---

## Endpoints

### Partner access (Ninjava)

The user-supplied Ninjava document specifies `POST /auth/register` with
`{ username, password, invitationCode }`, returning `{ id, username, role }` on
`201`. Role derives from the invitation; duplicate usernames return `409`, and
invalid/used invitation codes return `400`. Passwords require at least eight
characters. `POST /auth/login` takes `{ username, password }` and returns
`{ accessToken, tokenType, expiresIn }`. Backstage calls login after successful
registration and saves the access token. When it expires, the browser returns to
`/login` for a new sign-in.
See [the contract reference](../context/product/mvp-03-partner-access.md).

### 1. List & Search Venues

Retrieves a paginated page of registered venues that have at least one saved seat map (`latestMapVersion >= 1`), optionally filtered by radius (`lat`, `lng`, `radius_km`), `country`, `city`, or `name`.

- Method: `GET`
- Path: `/venues` (supports `?page=1&limit=20&lat=...&lng=...&radius_km=...&country=MX&city=...&name=...`)
- Headers:
  - `Accept: application/json`
  - `Authorization: Bearer <token>`

#### Response

- Status: `200 OK`
- Body: `{ data, pagination }`

```json
{
  "data": [
    {
      "id": "11111111-1111-4111-8111-111111111111",
      "name": "Auditorio Nacional",
      "description": "Main indoor arena for concerts and sports.",
      "address": "Paseo de la Reforma 50",
      "city": "Ciudad de Mexico",
      "country": "MX",
      "location": { "lat": 19.4245, "lng": -99.1951 },
      "externalId": "123456",
      "externalSource": "nominatim",
      "osmRef": "way:123456",
      "latestMapVersion": 1,
      "ownerId": "venue-owner-1",
      "createdAt": "2026-03-15T12:00:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1
  }
}
```

When `lat`, `lng`, and `radius_km` are provided, items are sorted ascending by distance and include `distance_km`.

---

### 2. Register Venue

Registers a new physical venue under the authenticated partner (`latestMapVersion: 0`).

- Method: `POST`
- Path: `/venues`
- Headers:
  - `Content-Type: application/json`
  - `Accept: application/json`
  - `Authorization: Bearer <token>`

#### Request Body

```json
{
  "name": "Teatro Metropolitan",
  "description": "Historic theater with tiered seating.",
  "address": "Calle Independencia 90",
  "city": "Ciudad de Mexico",
  "country": "MX",
  "location": { "lat": 19.4332, "lng": -99.1469 },
  "externalId": "987654",
  "externalSource": "nominatim",
  "osmRef": "way:987654"
}
```

> [!NOTE]
> The frontend does not submit `ownerId` or roles in the payload. It sends the
> supplied Venue JWT via `getVenueToken()` and never sends an Events mock token.
> Without a supplied JWT it omits Authorization.

#### Responses

- `201 Created`: Returns the persisted venue entity (`latestMapVersion: 0`).
- `400 Bad Request`: Validation error with `{ error, field, message, errors[] }`.
- `401 Unauthorized`: Missing, expired, or invalid authentication token.
- `403 Forbidden`: Authenticated user does not have the `VENUE_OWNER` role.
- `409 Conflict`: Venue already registered (`{ error, existingVenueId }`).

---

### 2b. Venue Detail & Seat Maps

- `GET /venues/{id}` → `200` with full venue metadata (`latestMapVersion`, `ownerId`, no map geometry) or `404`.
- `GET /venues/{id}/map[?version=N]` → `200` with immutable `{ venueId, version, createdAt, stage, zones, seats }`, `400` on invalid `version`, `404` when unmapped or unknown version.
- `POST /venues/{id}/map` → `201` storing immutable version `latestMapVersion + 1`, `403` for non-owners, `422` with `{ error, errors[] }` (`SEAT_WITHOUT_ZONE`, `EMPTY_ZONE`, `OVERLAP`, `UNNAMED_ZONE`, `DUPLICATE_LABEL`, `NO_STAGE`).

---

### 3. Create Event Draft (C1)

- Method: `POST`
- Path: `/api/v1/events`
- Headers: `Content-Type: application/json`, `Accept: application/json`, `Authorization: Bearer <accessToken>`, `Idempotency-Key: <uuid>` (required).

#### Request Body

```json
{
  "name": "Muse World Tour",
  "artist": "Muse",
  "tour": "Will of the People",
  "support_acts": ["Royal Blood"],
  "event_starts_at": "2027-12-01T02:00:00Z",
  "doors_open_at": "2027-12-01T00:00:00Z",
  "description": "One night only.",
  "poster_url": "https://cdn.example.com/posters/muse.jpg"
}
```

Only `name` is required (1–200 chars). Optional fields: `artist` (1–200), `tour` (1–200), `support_acts` (up to 20 entries, 1–200 chars each), `event_starts_at` (RFC 3339 with offset), `doors_open_at` (RFC 3339 with offset, `<= event_starts_at`), `description` (1–5000), and `poster_url` (absolute `https://` URL, max 2048). Unknown or server-owned fields return `400`.

#### Responses

- `201 Created`: Returns the full `EventDto` with `status: "Draft"` and `version: 1` (or replays the first response when the same `Idempotency-Key` and body are retried).
- `400 Bad Request`: Missing/invalid `Idempotency-Key`, malformed JSON, or unknown/server-owned field.
- `401 Unauthorized`: Missing, invalid, or expired HS256 JWT.
- `403 Forbidden`: Partner role is not `ORGANIZER`.
- `422 Unprocessable Entity`: Field limit violation, timestamp without offset, `doors_open_at > event_starts_at`, or `Idempotency-Key` reused with a different body.
- `503 Service Unavailable`: Timeout or database unavailable (carries `Retry-After`).

### 4. List Organizer's Own Events

- Method: `GET`
- Path: `/api/v1/events/mine`
- Headers: `Accept: application/json`, `Authorization: Bearer <accessToken>`
- Query: `page` (default 1), `per_page` (default 10, clamped to 1–100), optional `status` (`Draft` or `Scheduled`).
- Response: `200` with `{ "items": [MyEventSummaryDto], "page", "per_page", "total_items", "total_pages" }`, ordered by `updated_at` descending.

Each item contains `id`, `version`, `status`, `name`, nullable `artist`, `event_starts_at`, `venue_id`, `poster_url`, `sales_window`, `published_at`, and `updated_at`. Public `GET /api/v1/events` returns upcoming published events only and is not used by the organizer dashboard.

### 5. Event Details

- Method: `GET`
- Path: `/api/v1/events/{id}`
- Headers: `Accept: application/json`, `Authorization: Bearer <accessToken>`
- Responses: `200` with `EventDto`; `400` malformed UUID; `404` unknown event or unpublished event not owned by caller; `503` temporary unavailability.

`EventDto` includes `id`, `version`, `status`, `organizer_id`, `name`, `artist`, `tour`, `support_acts`, `event_starts_at`, `doors_open_at`, `description`, `poster_url`, `venue_id`, `venue_map_version`, `currency` (`"USD"`), `zones` (`[{ venue_zone_id, name, price }]` where `price` is integer thousandths of USD), `sales_window` (`{ starts_at, ends_at }`), `published_at`, `created_at`, and `updated_at`.

### 6. Update Show Details (C1)

- Method: `PATCH`
- Path: `/api/v1/events/{id}`
- Body: Non-empty subset of `name`, `artist`, `tour`, `support_acts`, `event_starts_at`, `doors_open_at`, `description`, `poster_url`. Omitted fields remain unchanged; `null` clears optional fields.
- Responses: `200 OK` (`EventDto`), `400`, `401`, `403`, `404`, `409 Conflict` (locked once `Scheduled` and `sales_window.starts_at <= now`), `422` (validation failure, clearing `artist`/`event_starts_at` on `Scheduled`, or `event_starts_at < sales_window.ends_at`), `503`.

### 7. Set Venue & Zone Prices (C2)

- Method: `PUT`
- Path: `/api/v1/events/{id}/venue`
- Body: `{ "venue_id": "<uuid>", "zones": [{ "venue_zone_id": "<zone-id>", "price": 65000 }] }` where `price` is a positive integer in thousandths of USD (`65000` = `$65.00`). Zone `name` must never be sent.
- Responses: `200 OK` (`EventDto` snapshotted against the venue's latest seat map), `400`, `401`, `403`, `404`, `409`, `422` (price `<= 0`, unknown venue, venue without seat map, unknown zone, or unpriced zone on `Scheduled` event), `503`.

### 8. Set Sales Window (C3)

- Method: `PUT`
- Path: `/api/v1/events/{id}/sales-window`
- Body: `{ "starts_at": "<rfc3339-with-offset>", "ends_at": "<rfc3339-with-offset>" }`
- Rule: Requires `event_starts_at` set first and `now < starts_at < ends_at <= event_starts_at`.
- Responses: `200 OK` (`EventDto`), `400`, `401`, `403`, `404`, `409`, `422`, `503`.

### 9. Schedule Event (C4)

- Method: `POST`
- Path: `/api/v1/events/{id}/schedule`
- Body: None.
- Transitions `Draft` → `Scheduled` (and publishes immediately when within `EVENT_VISIBILITY_LEAD_DAYS`) once `artist`, `event_starts_at`, `venue_id`, venue zones, prices for every zone, and a future `sales_window` are set.
- Responses: `200 OK` (`EventDto`), `400`, `401`, `403`, `404`, `409` (already scheduled and sales opened), `422` (first missing prerequisite in `error`), `503`.

---

## Error Handling

Client-side requests are managed by `VenueApiClient` (`src/services/VenueApiClient.js`). Server error responses map into typed `ApiClientError` instances containing the HTTP status code and message.
