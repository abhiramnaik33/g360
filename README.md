# G-PANDAL 360

**Know every Pandal. Know its location. Know its permission. Know its risk. Know every complaint. Know who is responding.**

A working MVP for smart Ganapathi festival management, built around one
architectural decision: **the Pandal is the central entity**. Every location,
permission, approval, inspection, complaint, risk score, QR code, traffic plan
and immersion record hangs off a pandal, and the Pandal 360 screen shows all of
it in one place.

```
Apply → Verify → Approve → Activate → Operate → Inspect → Respond → Immerse → Close
```

> **Repository note.** The `src/`, `prisma/` and `app/` directories at the root
> are the earlier Next.js + Prisma build this application was ported from. The
> running application is `server/` (Express + MongoDB) and `client/` (React).

## The V1 journey

Four surfaces, each with one job:

| Who | Where | What they do |
|---|---|---|
| **Visitor** | `/` | Pick a city, see the pandals to visit, get directions |
| **Host** | `/host` | One public form — Sangha name, Adhyaksha name and the rest. It creates their login, their organisation and their request together, and returns an Application ID |
| **Police** | `/approvals` → open a request | See everything in one place, then **Approve**, **Deny**, or **message the host** to settle a query without denying |
| **Visitor again** | QR → `/pandal/<id>` | Verify the permission is real, then **leave feedback** (a rating) or **report an issue** (which puts an officer on an SLA clock) |

Approving issues the Pandal ID and QR immediately. Where a department has not yet
recorded its own clearance, approving records it **on the deciding officer's
authority** — written into both the clearance and the audit trail, so the record never
implies a department signed something it did not. The five-department workflow is still
there underneath for departments that want to decide for themselves.

---

## Running it

G-PANDAL 360 is a **MERN** application: MongoDB, Express, React and Node. The
API and the client are separate processes, so each needs its own terminal.

You need MongoDB running locally (or a connection string to an Atlas cluster).

```bash
# ---- 1. the API ----------------------------------------------------------
cd server
cp .env.example .env          # set MONGODB_URI and a 32-character JWT_SECRET
npm install
npm run seed                  # loads the demo dataset into MongoDB
npm run dev                   # http://localhost:4000

# ---- 2. the client -------------------------------------------------------
cd ../client
npm install
npm run dev                   # http://localhost:5173
```

Open **http://localhost:5173**. The Vite dev server proxies `/api` and
`/uploads` to the Express app, so the browser talks to a single origin and the
session cookie travels with every request.

**[DEMO.md](DEMO.md)** carries the full run-through: every demo account, what
to click in each surface, how to reset the data, and what to check when
something will not start.

Every demo account uses the password **`Pandal@360`**:

| Role | Email | Sees |
|---|---|---|
| Command Centre | `control@gpandal.gov.in` | Everything, district-wide |
| Police Station Officer | `psi.doddapet@gpandal.gov.in` | Their station's pandals, approvals, complaints |
| Beat Officer | `beat.ramesh@gpandal.gov.in` | Field app: nearby pandals, assigned complaints, inspections |
| Traffic Officer | `traffic.kiran@gpandal.gov.in` | Traffic controls, immersion slots and routes |
| Fire Department | `fire.mahesh@gpandal.gov.in` | Fire clearances only |
| Organiser | `organiser.gandhibazaar@gmail.com` | Their own pandal, application and immersion |

Citizens need no account — the QR page, reporting form and tracking page are
public.

---

## Stack

| Layer | Choice |
|---|---|
| Stack | **MERN** — MongoDB, Express 5, React 19, Node |
| Client | React 19 + Vite 7 + React Router 7, single-page |
| API | Express 5, one router per domain area |
| Language | TypeScript, strict, on both sides |
| Styling | Tailwind CSS v4, hand-built UI primitives |
| Database | MongoDB with Mongoose 9 |
| Auth | JWT session in an httpOnly cookie, bcrypt password hashing |
| Validation | Zod at every API boundary |
| Maps | MapLibre GL + OpenStreetMap raster tiles (no API key) |
| Charts | Recharts |
| QR | `qrcode`, generated on the server as data URLs |

### About the data model

Mongo has no joins, so the model is deliberate about what is embedded and what
is referenced:

- **Embedded** — things only ever read *with* their parent: a pandal's location,
  an inspection's checklist items and evidence, a complaint's assignments,
  actions and photographs, an application's documents and message thread.
- **Referenced** — things queried on their own: complaints, department
  approvals, risk scores, audit rows. Those are separate collections, so they
  can be listed, filtered and counted without loading the pandal.

Every human-facing reference number (`PND-…`, `CMP-…`) carries a unique index.
That index, not the code that generates it, is what guarantees two concurrent
submissions cannot share a number.

Row-level scoping cannot be a nested `where` the way it was under a relational
ORM, so `services/scope.ts` resolves an officer's jurisdiction to a concrete
pandal-id list once per request and every scoped query reuses it.

---

## Architecture

```
server/                       Express + MongoDB API (port 4000)
  src/
    index.ts                  App wiring: helmet, CORS, cookies, /api, /uploads
    models/index.ts           The whole Mongoose data model, in one file
    routes/                   One router per area; each declares its own
                              capability, so a missing check is visible here
    services/                 The domain layer — one module per workflow
    middleware/               Session attachment, capability guards, error shape
    lib/                      Auth (JWT + bcrypt), constants, Zod schemas
    seed.ts                   The demo dataset

client/                       React + Vite single-page app (port 5173)
  src/
    App.tsx                   Every route, behind its capability guard
    pages/
      public/                 Citizen surfaces — landing, QR verification,
                              report, feedback, tracking, host registration
      command/                Officer console — dashboard, pandals, approvals,
                              complaints, inspections, map, risk, traffic,
                              immersion, analytics, audit-logs, users
      officer/                Beat officer field app (mobile-first)
      organiser/              Organiser portal — wizard, pandals, immersion
    components/
      layouts.tsx             The three shells
      guards.tsx              Route gates (session + capability)
      ui/                     Design-system primitives
      command/                Status badges, KPI tiles, timeline, risk, charts
      map/                    MapLibre command map
      field/, forms/, public/ Field app, forms and the citizen shell
    lib/
      api.ts                  The single door to the API
      hooks.ts                useApi / useAction / useGeolocation
      session.tsx             Session context (the cookie is httpOnly)
      rbac.ts                 The capability matrix, mirrored from the server
      types.ts                What the API actually returns
```

### Services own the workflows

Every state change goes through exactly one service function, which is
responsible for the status change, the audit entry, the notification and the
risk recomputation *together*. Nothing writes a status directly from a route
handler, so the Pandal 360 view, the public QR page and the command centre can
never disagree about what state a pandal is in.

All of these live in `server/src/services/`.

| Service | Owns |
|---|---|
| `applications.ts` | Draft → submit → department decisions → approval → Pandal ID + QR |
| `pandal-lifecycle.ts` | Activate, suspend, reinstate, archive, QR reissue, permission expiry |
| `complaints.ts` | NEW → ACKNOWLEDGED → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED, escalation, SLA sweep |
| `inspections.ts` | Checklist scoring, GPS verification, evidence, location-mismatch detection |
| `host.ts` | Public host registration, and the city directory the landing page reads |
| `host-decision.ts` | The police portal's single Approve / Deny on a whole request |
| `feedback.ts` | Visitor ratings; a poor rating alerts the police but never opens a complaint |
| `messages.ts` | The police ↔ host conversation on a request |
| `immersion.ts` | Register → slot → route → verify → monitor → close |
| `risk.ts` | The rule-based risk engine |
| `audit.ts` | The single write path for the audit trail |

### The audit log *is* the timeline

There is no parallel event table. The Pandal 360 activity timeline and the
`/audit-logs` screen read the same rows, so the timeline is complete by
construction rather than by remembering to write to two places.

---

## The risk engine

Deliberately **rule-based and fully transparent** — no AI. Every point carries a
human-readable reason, because the score exists to direct an officer's attention,
not to replace their judgement.

```
RISK SCORE: 91  HIGH

+20  Expected crowd            22,000 visitors/day declared
+15  Located on a main road
+14  Last inspection failed    1 critical issue
+12  Insufficient fire extinguishers   2 present, 5 required
+10  Fewer than two emergency exits
 +8  Volunteer shortfall
 …
```

Six factor groups — crowd, location, safety, history, resources, live signals.
Bands are 0–30 LOW, 31–60 MEDIUM, 61–100 HIGH. The score is recomputed on every
event that can change it: approval, inspection, complaint opened, complaint
resolved, location mismatch, suspension.

## SLA and escalation

Configurable per priority in the `SlaPolicy` table, defaulting to Emergency 5 min,
High 15, Medium 30, Low 60. Breaches escalate one rung per SLA period:

```
Beat Officer → PSI → PI → Control Room
```

`POST /api/sla/sweep` (also a button on `/complaints`) runs the sweep. In
production this would be a scheduled job; exposing it makes escalation
demonstrable without a worker process.

## Dynamic QR

The printed code encodes a stable public URL plus an authenticity token. The page
it opens **always re-reads permission status from the database**, so the citizen
sees `PERMISSION VALID`, `PERMISSION EXPIRED` or `PERMISSION REVOKED` the instant
it changes — the code itself carries no status. Reissuing a QR bumps its version,
and an older printed code is reported as `OUTDATED QR CODE`.

The public page exposes only what is safe to show anyone in the street. Organiser
contact details, officer names, internal remarks, risk scores and complaint
history are excluded at the query level in `services/public-pandal.ts`.

---

## Security

- Capability-based RBAC — screens and routes ask for a capability, never a role,
  so the matrix changes in one file (`lib/auth/rbac.ts`). The live matrix is
  visible at `/users`.
- Row-level scoping: a station officer sees their station; an organiser sees only
  their own pandals.
- Department-scoped approval authority — a fire officer cannot record a traffic
  decision, enforced server-side.
- bcrypt password hashing; HS256 JWT in an httpOnly, sameSite, secure cookie.
- Zod validation on every API boundary; typed error envelope that never leaks a
  stack trace.
- Rate limiting on sign-in (10 / 5 min) and citizen reporting (6 / 10 min).
- Uploads: extension derived from a MIME whitelist, never from the client
  filename; 5 MB cap; images only for evidence, PDF additionally for documents.
- Security headers set by helmet; CORS allow-lists the client origin and the
  session cookie travels with `credentials: "include"`.
- Query injection prevented by Mongoose's typed casting — user input is never
  spliced into a query object; React escapes output by default.

---

## AI is Phase 2

No AI ships in this MVP. What ships is the boundary it will sit behind —
`src/lib/ai/interfaces.ts` defines classification, duplicate detection, risk
prediction, photo assistance and operational insights. Three rules hold for any
provider implemented against them:

1. **Human in the loop.** Every method returns a *suggestion* with a confidence
   and a reason. Nothing may write to the database or close a complaint.
2. **Degrade silently.** Absent or failing providers leave the rule-based path —
   which is the system of record — untouched.
3. **Audit the acceptance, not the inference.** The record shows that a human
   accepted a suggestion, with the model and confidence in the metadata.

---

## Demo data

`server/src/seed.ts` builds an internally consistent district: 25 pandals across
10 wards and 4 police stations, 25 organisers, 14 officers across 5 departments,
30 complaints spread over five days, 20 inspections, 15 traffic controls, 36
immersion slots, 18 immersion plans, 18 emergency resources — and a full audit
timeline for every pandal.

Risk scores are **not seeded**; they are computed by the real engine from the
seeded facts, which is why the distribution comes out mixed rather than tidy. The
festival window is generated relative to today, so the console always looks live.

Pandals sit across **three cities** — Shivamogga (20), Bengaluru (3) and Mysuru (2) — so
the landing-page city selector has something real to switch between. Visitor feedback is
seeded too, and correlates with the safety data rather than contradicting it: a pandal the
risk engine dislikes tends to be rated lower.

Re-seed at any time with `npm run seed` inside `server/` (it clears first).

---

## Image credit

The landing-page hero is *“Ganesha Idol during Festival in Maharashtra”* by **DNW.. Photos**,
licensed **CC BY-SA 4.0**, from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Ganesha_Idol_during_Festival_in_Maharashtra.jpg).
The attribution is displayed in the landing-page footer, as the licence requires — keep it
there, or swap the image and update both the footer and `public/images/CREDITS.md`.
