@AGENTS.md

# G-PANDAL 360

Geo-tagged Ganesha pandal permission, safety, crowd and citizen-response system
for the Karnataka police, Shivamogga district.

The authority on what this system is meant to do is the 19-section
**G-PANDAL 360 Complete Workflow Framework**. Treat it as the specification:
when it and an opinion disagree, the document wins. It is **not committed to
this repo yet** — if you have it, put it in `docs/` so future sessions can read
it rather than working from the summary below.

Its sections, in order: 1 end-to-end workflow, 2 organiser and pandal
application, 3 geo-tagging and jurisdiction, 4 multi-department approval,
5 digital permission and dynamic QR, 6 citizen QR workflow, 7 police and beat
officer workflow, 8 digital safety inspection, 9 dynamic risk score, 10 GIS
police command centre, 11 complaint SLA and escalation, 12 crowd and traffic
management, 13 missing person and public assistance, 14 immersion management,
15 festival closure and analytics, 16 recommended user roles, 17 security and
governance, 18 advanced phase-2 features, 19 strategic model.

Its core principle, worth keeping in mind when designing anything new: one
pandal, one geotag, one permission, one QR, one risk score, one police record,
one complaint history, one inspection history, one immersion record.

## There are two apps in this repo. Only one is live.

- **`client/` + `server/` — this is the product.** A Vite React SPA and an
  Express + MongoDB API. In production the API also serves the built client, so
  the browser talks to one origin and the session cookie stays same-site.
- **`src/` — a superseded Next.js app.** Kept for reference. `client/vite.config.ts`
  even has to neutralise its `postcss.config.mjs` to stop Vite finding it.
  Changes made only in `src/` do not reach users.

If you change a citizen-facing page, change it in `client/`.

## Running it

```
cd server && npm install && npm run dev     # needs MONGODB_URI
cd client && npm install && npm run dev     # proxies /api to localhost:4000
cd server && npx tsx src/seed.ts            # demo data, password Pandal@360
```

Both must typecheck before anything is committed:

```
cd client && npm run build     # tsc -b && vite build
cd server && npm run build     # tsc
```

## Deployment

Render, from `Dockerfile`, auto-deploying on push. Both `main` and
`deploy/render` are kept at the same commit — push to both.

Live at **https://g-pandal-360.onrender.com**. The free tier sleeps after about
15 minutes idle, so the first request after a quiet spell takes 30 to 50
seconds. That is not a fault.

MongoDB is external (Atlas). Environment variables live in the Render
dashboard, never in git:

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | Atlas connection string |
| `JWT_SECRET` | Session signing |
| `PUBLIC_APP_URL` | Baked into generated QR codes |
| `GROQ_API_KEY` | Assistant, AI triage, risk analytics, speech |
| `ITMS_API_KEY` | Optional. Unset means ITMS ingest refuses everything |

## Roles

Six, and all six are required by section 16 of the framework:
`SUPER_ADMIN` (command centre), `POLICE_OFFICER`, `BEAT_OFFICER`,
`TRAFFIC_OFFICER`, `DEPARTMENT_OFFICER`, `ORGANISER`. Citizens use the site
with no account at all.

There was a request during development to cut this to four by deleting
`TRAFFIC_OFFICER` and `DEPARTMENT_OFFICER`. It was cancelled once the framework
document surfaced, because sections 4 and 16 require both. Do not delete them
without checking the document again.

Authorisation is capability-based, never role checks at the call site. The
matrix is mirrored in `server/src/middleware/auth.ts` and
`client/src/lib/rbac.ts` and **the two must stay identical** — the server is the
authority, the client copy only decides what to render.

## AI features

Groq. Three models, each doing the job it is built for:

- `openai/gpt-oss-120b` — assistant replies, risk narratives
- `openai/gpt-oss-20b` — complaint classification, where output is small JSON
- `meta-llama/llama-prompt-guard-2-86m` — **a classifier, not a chat model.**
  It returns a prompt-injection probability as a bare number. It cannot answer
  a question; asking it one returns something like `0.00035`.
- `whisper-large-v3-turbo` — Kannada and English speech

Two rules learned the hard way, both in `server/src/services/ai.ts`:

1. **Kannada is token-hungry.** Several tokens per character. A `maxTokens` cap
   tuned on English silently failed *every* Kannada complaint, because the JSON
   never closed. Set caps by the expensive language, not the cheap one.
2. **Everything AI is advisory and must degrade to null.** A citizen standing
   in a street must never lose a complaint because a model was rate limited.
   Classification is deliberately not awaited in the write path.

The free tier allows 8000 tokens per minute for the whole site. That ceiling is
why prompts are tight, replies are capped, and only two turns of history are
replayed.

## Things that will bite you

- **`select: false` fields must be asked for by name.** `passToken` on
  `ImmersionPlan` and `passwordHash` on `User`. Forgetting this reads
  `undefined` and the comparison fails silently rather than erroring.
- **Express 5 types `req.params.x` as `string | string[]`.** Wrap in `String()`.
- **Never overwrite a citizen's own complaint category** with the model's
  suggestion. Both are stored; an officer decides.
- Missing-person details are restricted by section 13 and must not appear in
  any public or tracking response.

## Current state

All 19 framework sections are implemented. Recent work added the citizen
assistant with voice, a Google Translate bar, the Karnataka State Police crest
and favicon, a `/report` entry point that does not require a QR scan, Find
Help, missing-person intake, video evidence, crowd bands, the immersion vehicle
pass, AI triage, duplicate detection, risk analytics, and the CCTV/ITMS
integration surface.

Not built, by decision rather than oversight: OTP on complaint submission and
staff MFA, both of which need an SMS or authenticator provider that has not
been chosen.

The CCTV work is an integration surface, not a video platform. The portal holds
the camera registry and hands stream URLs to the operator's browser; frames are
never proxied through this server. No ITMS is currently pushing to the ingest
endpoint — it is real and works, but nothing is pointed at it yet.

## Style

Match the surrounding code. Comments explain *why*, not what. No emoji anywhere
in code, UI or commit messages.
