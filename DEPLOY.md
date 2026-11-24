# Deploying SettleMate

SettleMate is two apps that deploy separately:

| Part | Folder | Host | Why |
|---|---|---|---|
| Frontend (Next.js 16) | `frontend/` | **Vercel** | Built for Next.js |
| Backend (FastAPI) + database + documents | `backend/` | **Railway** (or Render with a paid disk) | Needs an always-on server and a persistent disk |

**Why the backend is not on Vercel:** Vercel runs Python as short-lived serverless functions with no
persistent disk. The backend stores its SQLite database and private verification documents on disk,
so on Vercel they would be lost between requests and deploys. Moving to Vercel would require a hosted
Postgres database and object storage, which means code changes.

The database is **not** a separate service: it's a SQLite file on a volume (persistent disk) attached
to the backend.

> Cost note: persistent disks aren't free on any of these hosts. Railway gives trial credit, then the
> Hobby plan (~$5/month). Render needs a paid instance + disk (~$7/month + disk).

---

## 0. Before you start

1. **Put the project on GitHub.** The `.gitignore` already excludes secrets (`backend/.env`,
   `frontend/.env.local`), databases (`*.db`) and private documents (`backend/private_uploads/`).
   Check before pushing that `git status` shows none of them.
   ```bash
   git init
   git add .
   git status            # make sure no .env, .db or private_uploads files are listed
   git commit -m "SettleMate"
   # create an empty repo on github.com, then:
   git remote add origin https://github.com/<you>/settle-mate.git
   git push -u origin main
   ```
2. Generate a secret key (keep it private):
   ```bash
   python -c "import secrets; print(secrets.token_urlsafe(48))"
   ```

---

## 1. Backend on Railway (deploy this first)

1. railway.app → **New Project → Deploy from GitHub repo** → choose your repo.
2. Service → **Settings**
   - **Root Directory:** `backend`
   - **Start command:** comes from `backend/Procfile`
     (`uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}`). Leave it empty or paste that.
   - **Healthcheck path:** `/api/v1/health`
   - Python version comes from `backend/.python-version` (3.12).
3. Service → **Volumes → Add volume**, mount path: **`/data`**
4. Service → **Variables**:

   | Variable | Value |
   |---|---|
   | `SETTLEMATE_ENV` | `production` |
   | `SECRET_KEY` | the value from step 0.2 (32+ characters, or the server refuses to start) |
   | `DATABASE_URL` | `sqlite:////data/settlemate.db` (4 slashes = absolute path) |
   | `PRIVATE_UPLOAD_DIR` | `/data/private_uploads` |
   | `CORS_ORIGINS` | `https://placeholder.vercel.app` for now (fix it in step 3) |
   | `AUTO_SEED` | `true` (loads the demo accounts and listings on the first start only) |
   | `SEED_ADMIN_EMAIL` | the email you'll use as admin |
   | `SEED_ADMIN_PASSWORD` | a strong password, **10+ characters** |

5. **Settings → Networking → Generate Domain.** You get something like
   `https://settlemate-backend.up.railway.app`.
6. Check it: open `https://<backend-domain>/api/v1/health` and you should see `{"status":"healthy"}`.

Notes:
- In production the demo admin password `password123` does **not** work. The admin uses
  `SEED_ADMIN_PASSWORD`. Change it later from Railway's shell with `python create_admin.py <email>`.
- `/docs` is turned off in production.
- The demo relocator/owner/broker accounts still use `password123`. That's fine for a demo, but
  they're publicly guessable.

---

## 2. Frontend on Vercel

1. vercel.com → **Add New → Project** → import the same repo.
2. **Root Directory:** `frontend` (framework is detected as Next.js; build command `next build`).
3. **Environment Variables** (Production):

   | Variable | Value |
   |---|---|
   | `NEXT_PUBLIC_USE_API` | `true` |
   | `NEXT_PUBLIC_API_URL` | `https://<backend-domain>/api/v1` (note the `/api/v1`) |

4. **Deploy.** You get a URL like `https://settle-mate.vercel.app`.

`NEXT_PUBLIC_*` values are baked in at build time. If you change them, **redeploy** on Vercel.

---

## 3. Connect them (CORS)

Back on Railway → Variables:

- `CORS_ORIGINS` = your exact Vercel URL, e.g. `https://settle-mate.vercel.app` (no trailing slash).
  For several, separate them with commas.
- Optional, to also allow Vercel preview deployments:
  `CORS_ORIGIN_REGEX` = `https://settle-mate(-[a-z0-9-]+)?\.vercel\.app`

Railway restarts the backend automatically when variables change.

---

## 4. Smoke test the live site

- [ ] Open the Vercel URL. The landing page and footer links load.
- [ ] Log in as a demo relocator (`jhakajal2004@gmail.com` / `password123`). Dashboard, Places and Messages load.
- [ ] Sign up a new owner, add a listing, and check it appears on Places for the relocator.
- [ ] Relocator → Verify ID → upload a JPG/PDF → submit.
- [ ] Log in as your admin (`SEED_ADMIN_EMAIL`) → `/admin` → review and approve the request.
- [ ] Browser DevTools → Console shows no CORS errors.

If the browser shows **"Cannot reach the SettleMate server"**: check `NEXT_PUBLIC_API_URL` (redeploy
after changing it), check that `CORS_ORIGINS` matches the Vercel URL exactly, and open the backend
`/api/v1/health` URL directly.

---

## Optional: bring your local data instead of demo data

`AUTO_SEED` starts the live site with the demo accounts. Accounts you created locally (and their
chats/listings) live in your local `settlemate.db` and are **not** uploaded. That file contains real
names, emails and phone numbers, so keep it out of GitHub. To move it, use the Railway CLI
(`railway link`, then `railway ssh`) and copy the file to `/data/settlemate.db` while the service is
stopped. For a demo, a fresh seed plus re-creating a few accounts is simpler.

## Local development (unchanged)

```bash
# terminal 1 — backend (run without --reload on Windows; restart after backend changes)
python -m uvicorn --app-dir backend app.main:app --port 8000
# terminal 2 — frontend
cd frontend && npm run dev
```
