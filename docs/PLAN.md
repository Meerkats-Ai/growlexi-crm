# GrowLexi CRM: architecture and plan

A CRM for GrowLexi (outbound agency): organizations, contacts, deals, meetings and
tasks. Fathom notes and calendar meetings land on the right customer
automatically, matched by **attendee email**.

It is forked from meerkats-crm, which follows the pharma (Madequa) repo's pattern. It is a standalone app (Next.js on
Render, its own Neon Postgres) and uses **Meerkats (Otter)** for everything
platform-shaped: OAuth and connectors (Fathom, Google Calendar),
automations, reminders, chat analytics and events.

## 1. Who owns what

| Concern | Owner | Why |
|---|---|---|
| Organizations, contacts, deals, meetings, tasks, activities | **CRM** (Neon) | CRM entities never live in Otter |
| Fathom / Google OAuth, tokens, connector sync | **Meerkats** | One OAuth layer for all apps; tokens stay encrypted in `dltts.connection` |
| Schedules, reminders, follow-up drafting, approvals | **Meerkats automations** | Flows call the CRM's external API with a `crm_live_` key |
| CRM change events (deal stage changed, meeting ingested …) | CRM outbox → **Meerkats webhook** | Bound automations fire on them |
| Login | Neon Auth + `crm_session` JWT | Same as pharma |

Single-tenant: one pinned Otter project (`OTTER_PROJECT_ID`). There is no
territory scoping. Every user sees every record, and roles (rep, manager,
admin) gate admin actions and deletes.

## 2. Data model (migrations/)

- `organizations`: name, unique `domain` (drives auto-matching), industry, size, stage (prospect, engaged, customer, churned, partner), owner, tags
- `contacts`: unique lowercased `email`, plus `other_emails[]` (aliases learned when you link an attendee), org, status, `last_met_at` / `next_meeting_at` (kept fresh by ingest)
- `deals`: org, primary contact, stage (discovery → won/lost), amount, probability (null = stage default), expected close, lost reason
- `meetings`: `source` (fathom, google_calendar, manual) + `external_id` (unique together), `calendar_event_id`, times, join/recording URLs, `summary_md`, `transcript`, `action_items`, `reminder_sent_at`, raw payload
- `meeting_attendees`: (meeting, email) → contact or user, `is_external`
- `activities` (notes, calls, emails) and `tasks` (manual, fathom or automation; optional meeting link)
- Platform tables copied from pharma: users, api_keys, events_outbox, event_definitions, app_settings, audit_log

node-pg-migrate owns DDL (every `up` has a `down`). Drizzle is the type layer
only, and `npm run db:check` catches drift.

## 3. Meeting ingest: the core seam

Meerkats pushes meetings into the CRM in **Fathom's own Meeting shape**, so a
flow can pass connector rows through untouched:

```
POST /api/v1/external/meetings          (one meeting)
POST /api/v1/external/meetings/batch    ({ items: [...] }, ≤100)
Authorization: Bearer crm_live_…        (Admin → API keys, "write" scope)
```

Body: Fathom fields (`recording_id`, `title`, `url`, `share_url`,
`scheduled_*`/`recording_*` times, `recorded_by`, `calendar_invitees[]`,
`default_summary.markdown_formatted`, `transcript[]`, `action_items[]`), plus
`provider` (`fathom` by default, or `google_calendar` with `calendar_event_id`, `status`,
`meeting_url`, `organizer_email`).

What ingest does, in one transaction:

1. **Splits attendees.** Internal means a CRM user, a domain in Admin → *Internal email domains*, or `is_external: false`.
2. **Matches external attendees to contacts by email.** It checks the primary email first, then `other_emails`.
3. **Handles unknown attendees on a company domain.** When the setting is on, it creates the contact, and creates the organization from the domain if needed. Personal addresses (gmail, outlook …) are never auto-created: they're flagged under *Meetings → Needs review*. Linking one there stores it as an alias, so future meetings match.
4. **Picks the organization.** It is the most common one among the matched contacts. If that org has exactly one open deal, the meeting links to it.
5. **Is idempotent and de-duplicating.** The key is `(source, external_id)`. A Fathom recording upgrades the calendar row for the same call: same `calendar_event_id`, or start time within 10 minutes plus a shared external attendee. A calendar re-sync never overwrites Fathom data.
6. **Turns Fathom action items into tasks.** Each task is assigned to the teammate Fathom names, otherwise to the host. They're de-duplicated by title, so a re-push is safe.
7. **Refreshes contact dates and emits events.** It updates `last_met_at` / `next_meeting_at` and emits `crm.meeting.ingested`, `crm.meeting.scheduled` and `crm.meeting.unmatched_attendees`.

Response: `{ meetingId, created, matchedContactIds, createdContactIds, unmatchedEmails, organizationId, dealId, tasksCreated }`.

### Other external endpoints (for flows and agents)

| Method | Path | Use |
|---|---|---|
| GET | `/external/meetings/upcoming?withinMinutes=60&unreminded=true` | Meetings starting soon, each with full context (org, deal, open deals, attendees + contacts, last summaries, open tasks, owner email) |
| POST | `/external/meetings/:id/reminded` | Mark reminder sent (drops it from `upcoming`) |
| GET | `/external/meetings/:id/context` | Same context for one meeting (pre-call brief) |
| GET | `/external/records/:type/:id/context` | Context for an organization, contact or deal |
| GET | `/external/contacts?email=` | Lookup by any of a contact's emails |
| POST | `/external/tasks` | Create a task (`source: automation`) |
| POST | `/external/activities` | Log a note, call or email (`authorEmail` → CRM user) |

Keys without the `write` scope get 403 on POSTs. All responses use the `{ success, data | error }` envelope.

## 4. Meerkats flows to set up

These run in the Meerkats project pinned by `OTTER_PROJECT_ID`. Build them in
CRM → *Ask AI* (automation mode) or with the Meerkats MCP tools
(`get_flow_dsl_spec` → `validate_flow` → `automation_create`).

1. **Fathom → CRM (works today).** Connect Fathom under *Connectors* (API-key mode). The flow is: cron every 30 min → `connector_rows` (fathom meetings since the last run) → `http_request` POST `/external/meetings/batch` with the stored `crm_live_` key.
2. **Meeting reminders.** Cron every 10 min → `http_request` GET `/external/meetings/upcoming?withinMinutes=30` → for each meeting, send the host (`ownerEmail`) a brief built from its context (last summary, open deals, open tasks) → POST `/external/meetings/:id/reminded`.
3. **Calendar → CRM.** Needs the Google Calendar connector (below). Cron → `connector_rows` (gcal events, next 14 days) → map to `provider: google_calendar` → POST `/external/meetings/batch`.
4. **Ideas on CRM events.** On `crm.meeting.ingested`, draft a follow-up email for approval. On `crm.meeting.unmatched_attendees`, ping the owner. On `crm.deal.stage_changed` → `won`, kick off onboarding.

## 5. Work needed in the Meerkats (otter) repo

| Item | Notes |
|---|---|
| **`gcal` connector** (Google Calendar OAuth) | Same pattern as the `gmeet` OAuth app (`dltts.oauth_app`), scope `calendar.readonly`. Rows: events with attendees, `hangoutLink`, organizer. Template commit for a new connector: `a7bc853`. |
| **Fathom webhook trigger** | Standard Webhooks verify scheme in `ingestion/src/webhooks/webhook.ts`: HMAC-SHA256 over `id.timestamp.body` with the base64-decoded `whsec_` secret, 5-min tolerance. Gives near-real-time ingest instead of the 30-min cron. |
| **Fathom OAuth mode** (optional) | Token URL `/oauth2/token`, scope `public_api`. OAuth apps can't use `include_summary`/`include_transcript` on `/meetings`, so the connector must fetch `/recordings/{id}/summary` and `/transcript` per recording. |
| `crm_*` agent tools | They target a missing `/internal/crm/agent-action` route. Either add it, or point them at this app's `/external/*` API. |

## 6. Running it

```bash
cp .env.example .env      # set DATABASE_URL (a shell-exported DATABASE_URL wins over .env)
createdb growlexi_crm
npm run db:up && npm run db:seed
npm run dev -- -p 3400    # DEV_AUTH_EMAIL=admin@growlexi.local skips login in dev
```

Deploy: `render.yaml` defines the web service. The outbox drains every 30s
inside the server process (`src/instrumentation.ts`). Point `DATABASE_URL` at
Neon and set `AUTH_SECRET`, `APP_URL` and the `OTTER_*` vars (or set the
Meerkats keys in Admin later).
