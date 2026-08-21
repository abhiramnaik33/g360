# Running the demo

Everything you need to start G-PANDAL 360 and walk through it. For the
architecture and design decisions, see [README.md](README.md).

---

## Start it

Three processes: MongoDB, the Express API, and the React client. The API and the
client each need their own terminal.

### 0. MongoDB

The API expects MongoDB on `mongodb://127.0.0.1:27017/g360`. If you have it
installed as a Windows service it is already running; otherwise start `mongod`,
or point `MONGODB_URI` at an Atlas cluster instead.

Check it is listening:

```bash
# Windows PowerShell
Test-NetConnection 127.0.0.1 -Port 27017
```

### 1. The API — port 4000

```bash
cd server
cp .env.example .env      # first time only, then edit it (see below)
npm install               # first time only
npm run seed              # first time only — loads the demo dataset
npm run dev
```

`server/.env` needs two values:

```ini
MONGODB_URI="mongodb://127.0.0.1:27017/g360"
JWT_SECRET="at-least-32-characters-of-random-text"
PORT=4000
CLIENT_ORIGIN="http://localhost:5173"
PUBLIC_APP_URL="http://localhost:5173"
```

The server refuses to start if `JWT_SECRET` is shorter than 32 characters — that
is deliberate, not a bug.

You should see:

```
[db] connected to mongodb://127.0.0.1:27017/g360
[api] G-PANDAL 360 listening on http://localhost:4000
```

### 2. The client — port 5173

```bash
cd client
npm install               # first time only
npm run dev
```

### 3. Open it

**http://localhost:5173**

The Vite dev server proxies `/api` and `/uploads` through to the Express app, so
the browser talks to a single origin and the session cookie travels with every
request. You never open port 4000 directly.

---

## Sign in

Every demo account uses the password **`Pandal@360`**.

| Role | Email | Lands on |
|---|---|---|
| Command Centre | `control@gpandal.gov.in` | Full district console |
| Police Station Officer | `psi.doddapet@gpandal.gov.in` | Their station only |
| Beat Officer | `beat.ramesh@gpandal.gov.in` | Mobile field app |
| Traffic Officer | `traffic.kiran@gpandal.gov.in` | Traffic and immersion |
| Fire Department | `fire.mahesh@gpandal.gov.in` | Fire clearances only |
| Organiser | `organiser.gandhibazaar@gmail.com` | Their own pandal |

The sign-in screen lists all six as one-click buttons, so there is nothing to
type.

---

## What to walk through

### The citizen surface — no account needed

| Where | What it shows |
|---|---|
| `/` | Landing page. Switch between Shivamogga (13), Bengaluru (3) and Mysuru (2) — only approved and active pandals are shown to citizens, so these are fewer than the 25 seeded |
| `/pandal/PND-SHM-2026-0008` | **The QR page.** Green `PERMISSION VALID` banner, permitted sound hours, nearest help points |
| `/report/PND-SHM-2026-0008` | Citizen complaint form — this is what starts an SLA clock |
| `/feedback/PND-SHM-2026-0008` | Visitor rating; a poor rating alerts police but never opens a complaint |
| `/track` | Paste a complaint ID to follow it stage by stage |
| `/host` | The public front door — one form creates an account, an organisation, a pandal and five pending clearances |

To see the banner change, suspend a pandal from the console and reload its QR
page: it flips to a red `PERMISSION REVOKED`.

### Command Centre — `control@gpandal.gov.in`

1. **Dashboard** — six KPI groups and the live GIS map with every layer.
2. **Pandals → click any row** — the Pandal 360 screen. One page carrying
   permission, all five department clearances, safety, live complaints,
   inspections, risk factors, the QR identity and the complete audit timeline.
3. **Approvals** — open a host request, then approve, deny, or message the host.
4. **Complaints** — filter by status, priority or overdue. Open one to
   acknowledge, assign an officer, upload evidence and resolve it.
5. **Analytics** — charts derived live from the operational records.
6. **Risk Register** — every live pandal ranked, with the factors driving each
   score shown inline.
7. **Audit Log** — every significant action, filterable and paginated.

**Try `Run SLA Sweep`** on the Complaints screen. It detects breaches and
escalates them, and the numbers on the dashboard move as a result.

### Field app — `beat.ramesh@gpandal.gov.in`

Best seen at phone width: narrow the window or use the browser's device toolbar.
A bottom tab bar with four destinations.

- **Nearby** — pandals sorted by real distance
- **Tasks** — complaints assigned to this officer
- **Inspect → Start Inspection** — the 16-point checklist with GPS
  verification. Mark a fire item `NO` and the inspection scores itself, flags a
  critical issue, and the pandal's risk score moves.

Allow the location permission when the browser asks; distances then recompute
from where you actually are, rather than from the police station.

### Organiser portal — `organiser.gandhibazaar@gmail.com`

Their own pandal, its clearance state, their printable QR code, the message
thread with the police, and immersion registration.

---

## Resetting

Re-seed at any point. It clears every collection first, so it is safe to repeat:

```bash
cd server
npm run seed
```

The festival window is generated relative to today, so the console always looks
live no matter when you run it.

---

## Two known rough edges

**Evidence photographs render broken.** The seed points them at
`/uploads/demo/*.jpg`, and those placeholder files were never shipped. Real
uploads through the app work correctly and are served from `server/uploads/`.

**The browser asks for location on the field screens.** Denying it is fine — the
app falls back to the officer's police station as the origin for distances.

---

## If something will not start

| Symptom | Cause |
|---|---|
| `JWT_SECRET is missing or shorter than 32 characters` | Set a longer value in `server/.env` |
| API exits with a connection timeout | MongoDB is not running on 27017 |
| Client loads but every screen says "Authentication required" | The API is not running; the proxy has nothing to reach |
| `EADDRINUSE` on 4000 or 5173 | Something else holds the port — stop it, or change `PORT` in `server/.env` |
| Sign-in succeeds then bounces back to login | `CLIENT_ORIGIN` in `server/.env` does not match the URL you opened |

Verify the API independently of the client at any time:

```bash
curl http://localhost:4000/api/health
```
