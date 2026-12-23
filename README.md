# FlyBeta

**A game-like way for kids aged 10–13 to learn how AI, the Cloud and Data really work.**

<!-- Add a live link and a screenshot or GIF here once deployed, e.g.
**Live demo:** https://flybeta.vercel.app
![FlyBeta lesson screen](docs/screenshot.png) -->

FlyBeta turns three tech topics into 10-level adventures. Each level is a set of
short, step-by-step lessons with things to do (tap the right word, sort items into
buckets, quick checks), a boss quiz that unlocks the next level, and a final
project that **Beta**, an AI robot guide, reviews with "two stars and a wish".

## What it does

- **3 tracks × 10 levels**: AI, Cloud, Data; 118 lessons written for ages 10–13.
- **Interactive lessons**: every lesson is split into steps; the Next button unlocks once the step's activity is solved.
- **Progression**: boss quizzes unlock levels; XP, coins, ranks, daily streaks and an activity heatmap.
- **Guided final project**: on Level 10 the learner picks a project and answers four questions; Gemini reviews it in the background, and a pass earns a shareable certificate.
- **Safe video library**: 25 hand-picked videos, privacy-enhanced player; the AI quiz maker only accepts videos from this library (enforced on the server).
- **AI helpers** (signed-in users, rate-limited): Oracle chat, project planner, code reviewer.

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        R[React 19 + Vite<br/>Tailwind v4]
    end
    subgraph Vercel
        S[Static build]
    end
    subgraph Render
        D[Django 5 + DRF<br/>gunicorn]
        W[Grading worker<br/>thread pool]
    end
    P[(Postgres<br/>Neon / Supabase)]
    O[(Object storage<br/>avatars)]
    G[Google Gemini]

    R -- loads --> S
    R -- JSON API + JWT --> D
    D --> P
    D --> O
    D -- quizzes, chat --> G
    D -- queue capstone --> W
    W -- review --> G
    W --> P
    R -. polls result .-> D
```

| Layer | Choice |
|---|---|
| Frontend | React 19, React Router 7, Vite, Tailwind CSS 4 |
| Backend | Django 5, Django REST Framework, Simple JWT |
| Database | SQLite locally, Postgres in production |
| AI | Google Gemini: `GEMINI_MODEL` for quizzes, labs and reviews; `GEMINI_FAST_MODEL` for chat and as the fallback when the main model is busy |
| Monitoring | Sentry (optional), logs to stdout |

### Design decisions

- **Curriculum as content files, not code.** Lessons live in `backend/content/<track>/level_NN.json` (Markdown plus small custom tags such as `<quickcheck>`). `manage.py load_level_content` syncs them into the database without touching learner progress, and `content/validate_content.py` checks them, so lessons can be edited without a deploy of new code.
- **Server-side rules.** Level unlocking, rewards and certificates are decided by the API inside database transactions with row locks, so double-clicks or a tampered client can't unlock levels or earn rewards twice.
- **AI grading off the request path.** Capstone reviews take 5–30 s. The API saves a `pending` submission, answers `202`, and a small in-process worker grades it; the browser polls for the result. That needs no Redis or extra service on a single small server, and `api/grading.py` is written so a real queue (Celery/RQ) can replace the worker without changing the grading code.
- **Paying for AI safely.** Gemini endpoints require login, have per-user rate limits and input size caps; a lost grading job is marked failed after 5 minutes so the learner can retry.
- **Children's data.** Only a username, email and optional avatar are stored; avatars are verified as real images, shrunk and stripped of hidden data such as GPS location. Emails, phone numbers and home addresses are kept out of AI requests where they can be recognised (`learn/services/safety.py`), and Gemini's content filters are at their strictest. **Google's Gemini API terms do not allow use in apps aimed at under-18s**, so switch to an AI provider that permits it before a public launch. Before a public launch for under-13s, add parental consent (COPPA in the US, similar rules elsewhere).

## Run it locally

Requirements: Python 3.12+, Node 20+.

```bash
# Backend: http://localhost:8000
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # add GEMINI_API_KEY for the AI features
python manage.py migrate
python manage.py load_level_content
python manage.py runserver
```

```bash
# Frontend: http://localhost:5173 (calls the backend through Vite's proxy)
cd frontend
npm install
npm run dev
```

Without email settings, password-reset emails are printed in the backend terminal.

## Tests

```bash
cd backend && python manage.py test                 # API and logic tests
cd backend && python content/validate_content.py    # lesson files are well-formed
cd frontend && npm run lint && npm run build
cd frontend && npm run test:e2e                     # browser test: sign up → finish a lesson → XP saved
```

GitHub Actions runs all of these on every push and pull request (`.github/workflows/ci.yml`).

## Deployment

| Part | Where | Notes |
|---|---|---|
| Frontend | **Vercel** | Root directory `frontend`; set `VITE_API_URL` to the API's address. `frontend/vercel.json` handles client-side routes. |
| API | **Render** | `render.yaml` blueprint: runs `build.sh` (static files, migrations, lesson sync) and gunicorn; health check `/api/v1/health/`. |
| API (alternative) | **Vercel** | Second project with root directory `backend`; `backend/vercel.json` and `vercel_build.sh` do the rest. Use Supabase's transaction pooler (port 6543) in `DATABASE_URL`. Previews never change the database. Capstones are graded and emails sent before the reply, because Vercel stops background work. |
| Database | **Neon** or **Supabase** Postgres | Paste the connection string as `DATABASE_URL`. |
| Avatars | **Supabase Storage** (or any S3-compatible bucket) | Render's disk is wiped on each deploy; create a public bucket and set the `AWS_*` variables. Until then, photo uploads are switched off in production. |
| Email | **Brevo** (free plan) | Render's free plan blocks SMTP, so password-reset emails use Brevo's web API; set `BREVO_API_KEY` and `DEFAULT_FROM_EMAIL`. |

Steps:

1. Create a Postgres database on Neon or Supabase and copy its connection string.
2. On Render: **New → Blueprint**, pick this repo, then fill in the variables it asks for (`DATABASE_URL`, `GEMINI_API_KEY`, `CORS_ALLOWED_ORIGINS`, `FRONTEND_URL`, …). Every variable is explained in `backend/.env.example`.
3. On Vercel: import the repo, set the root directory to `frontend` and `VITE_API_URL=https://<your-api>.onrender.com`.
4. Put the Vercel address in Render's `CORS_ALLOWED_ORIGINS` and `FRONTEND_URL`, then redeploy the API.

Render's free plan sleeps when idle, so the first request after a while takes about 30 seconds; the paid starter plan stays awake.

## Project layout

```
backend/
  accounts/    sign-up, login/logout (JWT), password reset
  learn/       models (tracks, levels, lessons, progress, capstones), content loader, AI evaluator
  api/         REST endpoints, capstone grading worker, Gemini helpers
  content/     curriculum JSON files + validator
frontend/src/
  pages/       one file per screen
  components/  lesson activities, capstone, vision (videos), layout, tour
docs/          PROJECT_STATUS.md (rules, API reference, to-do) and older design notes
```

## License

[MIT](LICENSE)
