# Architecture & Domain Design

This document details the architectural principles, container boundaries, and source code organization of `venues-front`.

---

## 1. Domain Overview

The `venues-front` application is the partner-facing client for the **Venues and Events Domains** within the Ticket D-Saster platform:
- Serves as the web frontend for Venue Owners and Organizers integrated into the partner administration portal (`Backstage`).
- Enables Venue Owners to register physical spaces, maintain metadata, edit venue profiles, and select geographical coordinates on an interactive map.
- Consumes the venue catalogue and registration endpoints exposed by `venue-service` (Team SubAgentes).

- Consumes event drafting, listing (`/api/v1/events/mine`), detail, show-detail editing, venue/zone pricing, sales window configuration, and scheduling from `dsaster-event-management` (Team Aura, `v0.2.0`).
- Uses Ninjava for partner registration and login, with a separate demo mode for local development. See [active requirements](../context/product/now.md).

### Layer Responsibilities

- **Presentation Layer (`src/components/`, `src/App.jsx`)**:
  Contains functional React components, modal dialogs, and visual cards. Responsible exclusively for rendering views, handling user interactions, accessibility, and client-side routing via native `popstate` events. Includes role-based guard wrappers (`VenueOwnerOnly`) and interactive map pickers (`LocationMapPicker` with Leaflet). Venue backend calls go through the API client; the map picker calls Nominatim directly.

- **Application Logic & State Layer (`src/hooks/`)**:
  Encapsulates use case workflows and asynchronous UI state machines. Custom hooks like `useCreateVenue` coordinate API execution, manage reactive state flags (`isLoading`, `isSuccess`, `isError`), and guard against race conditions using sequential request IDs (`requestIdRef`). `useCurrentUser` provides seamless subscription to session identity.

- **Infrastructure & API Services (`src/services/`)**:
  Encapsulates network communication and external HTTP endpoints (`VenueApiClient`). Maps REST responses and status codes into typed domain errors (`ApiClientError` differentiating 400 validation vs 403 authorization). Manages client-side session state via reactive in-memory stores (`CurrentUserService` using the Observer pattern).

## 2. Events Integration

Event registration uses `EventsApiClient` under `src/services/` and
`useEventRegistration` under `src/hooks/`, with a presentational form and page wrapper.

Backstage uses `src/auth/access.js` for route and action permissions. Organizer
sessions can enter the Events namespace, and venue-owner sessions can enter the
Venue namespace. The root route checks access before mounting a view; denied and
unknown paths have dedicated states. View state is keyed to the current credential
and discarded on session changes. These checks control the interface; owning
services continue authorizing every HTTP request.

In live mode, Ninjava issues a single access token for both service clients.
Backstage decodes its role and subject for routing and display. Each backend
validates the token. In demo mode, Events uses the organizer fixture credential,
and Venue uses the supplied development JWT when available. The two modes use
separate session storage keys.

- Draft registration (`/events/register`) submits `POST /api/v1/events` with an `Idempotency-Key` UUID header and show details (`name` required; `artist`, `tour`, `support_acts`, `event_starts_at`, `doors_open_at`, `description`, `poster_url` optional), then links directly to `/events/{id}/edit`.
- Organizer listing (`/events`) calls `GET /api/v1/events/mine` with pagination and optional `status` filter (`Draft` | `Scheduled`), resolving venue names independently from `VenueApiClient.getVenues()`.
- Event detail (`/events/{id}`) renders `EventDto` (`event_starts_at`, `doors_open_at`, `zones` with USD thousandths pricing, `sales_window`, `published_at`, lock status) and exposes `POST /api/v1/events/{id}/schedule` with a live C4 readiness checklist for drafts.
- Event edit workspace (`/events/{id}/edit`) separates show details (`PATCH /api/v1/events/{id}`), venue & seat-map zone pricing (`PUT /api/v1/events/{id}/venue`, loading map zones via `VenueApiClient.getMap(venueId)`), sales window (`PUT /api/v1/events/{id}/sales-window`), and scheduling (`POST /api/v1/events/{id}/schedule`), enforcing read-only mode once sales open (`409 Conflict`).
- The Events backend derives organizer identity strictly from the verified HS256 bearer token. Identity is absent from all form inputs and request bodies.

Event deletion and public fan search/ticket purchasing remain outside this partner portal; Search and Booking own those surfaces.
