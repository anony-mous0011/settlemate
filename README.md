# SettleMate — Full-Stack Application

SettleMate is a high-trust flatmate and direct-owner discovery platform built with a Python FastAPI backend and a Next.js (TypeScript) frontend.

---

## Architecture & Stack

### Backend
- **Framework**: Python FastAPI
- **ORM & Database**: SQLAlchemy 2.x with SQLite (`settlemate.db`) by default. Compatible with PostgreSQL via the `DATABASE_URL` environment variable.
- **Validation**: Pydantic v2 schemas
- **Authentication**: JWT auth (`pyjwt`), password hashing with `bcrypt`
- **Security & Privacy**:
  - `password_hash` is never returned in any response.
  - Phone numbers are never returned unless an accepted connection exists between the two users.
  - Connection response modification (`PATCH /connections/{id}`) is restricted strictly to the recipient.
  - Direct messaging (`/messages`) is restricted strictly to mutually accepted connections.
- **CORS**: Configured for `http://localhost:3000` (Next.js development origin).

### Frontend
- **Framework**: Next.js 16 with App Router, TypeScript, Turbopack.
- **Dual-Mode Integration**:
  - `NEXT_PUBLIC_USE_API=true`: Automatically connects to the FastAPI backend at `http://localhost:8000/api/v1`.
  - `NEXT_PUBLIC_USE_API=false`: Falls back seamlessly to browser `localStorage` mock data.
- **Messaging**: Polling every 3.5 seconds for new direct messages between accepted flatmates.
- **Styling**: Tailored navy and ivory palette, serif headings, strict zero-shadow / zero-gradient minimalist aesthetic.

---

> **Deploying?** See [DEPLOY.md](DEPLOY.md): frontend on Vercel, backend + database on Railway.

## Quickstart

### 1. Start the Backend Server

```bash
# Navigate to the backend directory
cd backend

# (Optional) Create & activate a virtual environment
python -m venv venv
# Windows:
.\venv\Scripts\activate
# macOS/Linux:
# source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Run database seed (creates demo users Kajal Jha, Kartik Sharma, Sakshi Jha)
python seed.py

# Start FastAPI server on port 8000
python -m uvicorn app.main:app --port 8000
```

> **Windows note:** `--reload` can hang on Windows (the old process keeps serving stale code while
> the browser polls). Run without it and restart the server (Ctrl+C, then the same command) after
> backend code changes.

The API will be available at `http://localhost:8000`. You can explore the interactive OpenAPI documentation at `http://localhost:8000/docs`.

### 2. Start the Frontend Server

In a second terminal window:

```bash
# Navigate to the frontend directory
cd frontend

# Install npm dependencies
npm install

# Start Next.js development server
npm run dev
```

Open your browser at `http://localhost:3000`.

---

## Demo: Testing Across Two Browsers

To demo real-time send / accept / direct message between two matching relocators:

1. **Browser 1 (e.g., Chrome normal window)**:
   - Navigate to `http://localhost:3000/login`.
   - Log in as **Kajal Jha**:
     - Email: `jhakajal2004@gmail.com`
     - Password: `password123`
   - You arrive at the **Dashboard** (`/dashboard`).
   - Kajal sees **Kartik Sharma** under *"People heading to your corridor"* with a **92% match** (both moving to Old Rajinder Nagar in Dec 2026, budget ₹12k–18k / mo).
   - Notice Kartik's phone number is **hidden** because you have not connected yet.
   - Click **Connect** or view Kartik's profile (`/people?id=usr-kartik`) and click **Send Connection Request**.

2. **Browser 2 (e.g., Chrome Incognito window or Firefox)**:
   - Navigate to `http://localhost:3000/login`.
   - Log in as **Kartik Sharma**:
     - Email: `kartik2004@gmail.com`
     - Password: `password123`
   - Kartik sees a notification banner on his Dashboard: *"Kajal Jha sent you a connection request!"*
   - Click **Review Profile** or visit **Connections** (`/connections`).
   - Click **Accept** on Kajal's request.
   - Notice Kajal's phone number is now **disclosed** to Kartik.

3. **Direct Messaging Across Both Browsers**:
   - In Browser 2 (Kartik), navigate to **Messages** (`/messages`).
   - Kajal Jha is now listed under Direct Messages. Type a message: *"Hi Kajal! I accepted your request. Have you found any 2BHKs in Old Rajinder Nagar?"* and click **Send**.
   - In Browser 1 (Kajal), navigate to **Messages** (`/messages`). Within 3.5 seconds (via automated polling), Kartik's message appears on Kajal's screen!
   - Kajal can reply directly in real time.

---

## Seed Accounts

| Name | Role | Email | Password | Corridor / Portfolio | Move Month / Type |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Kajal Jha** | Relocator | `jhakajal2004@gmail.com` | `password123` | Old Rajinder Nagar | Dec 2026 |
| **Kartik Sharma** | Relocator | `kartik.sharma@example.com` | `password123` | Old Rajinder Nagar | Dec 2026 |
| **Sakshi Jha** | Relocator | `sakshi.jha@example.com` | `password123` | Old Rajinder Nagar | Dec 2026 |
| **Rajesh Sharma** | Property Owner | `rajesh.k@example.com` | `password123` | Old Rajinder Nagar & Karol Bagh | 2 Properties Listed |
| **Vikram Mehta** | Broker / Agent | `vikram.m@settlemate.in` | `password123` | Gurugram & South Delhi | Managed Inventory |
| **SettleMate Admin** | Administrator | `admin@settlemate.in` | `password123` | Admin portal at `/admin/dashboard` | Demo only — change before real use |

Accounts you create through **Sign up** log in with exactly the password you chose (emails are case-insensitive).
Forgot one? Reset it from the `backend` folder:

```bash
python reset_password.py --list                      # list all accounts + roles
python reset_password.py someone@gmail.com newpass123
```

> The backend always uses `<project root>/settlemate.db`, whichever folder you start uvicorn from.
> The backend **must be running** (port 8000) for login/signup to work when `NEXT_PUBLIC_USE_API=true`.

---

## Dual-Mode Operation (`NEXT_PUBLIC_USE_API`)

SettleMate supports seamless dual-mode execution controlled by `frontend/.env.local`:

- **Real FastAPI Backend Mode** (`NEXT_PUBLIC_USE_API=true`):
  Frontend communicates directly with the Python FastAPI backend running at `http://localhost:8000/api/v1`. Authentication tokens, move preferences, profile details, match scoring, connection requests, and polling chat messages are persisted into `settlemate.db`. If the backend is unreachable, the UI surfaces clear connection errors rather than silently falling back to mock data.

- **Offline / LocalStorage Fallback Mode** (`NEXT_PUBLIC_USE_API=false`):
  Runs purely in the browser using `localStorage`. Useful for testing UI workflows, CSS changes, and offline demonstrations when Python/FastAPI is not running.

---

## API Endpoints Reference (`/api/v1`)

| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/signup` | Register a new user & return JWT | No |
| `POST` | `/auth/login` | Authenticate with email/password & return JWT | No |
| `GET` | `/auth/me` | Fetch currently authenticated user session | Yes |
| `GET` | `/me/move-preferences` | Fetch authenticated user's move preferences | Yes |
| `PUT` | `/me/move-preferences` | Update move preferences (corridor, budget, timeline, habits) | Yes |
| `GET` | `/me/profile` | Fetch authenticated user's detailed profile | Yes |
| `PUT` | `/me/profile` | Update detailed profile (habits, roommate & home preferences) | Yes |
| `GET` | `/matches` | Matches filtered by corridor & budget, ranked by habit overlap | Yes |
| `POST` | `/connections` | Send connection request to another relocator | Yes |
| `GET` | `/connections` | Retrieve incoming and outgoing connection requests | Yes |
| `PATCH` | `/connections/{id}` | Accept or decline request (only allowed for recipient) | Yes |
| `GET` | `/messages/{user_id}` | Retrieve chat history with an accepted connection | Yes |
| `POST` | `/messages` | Send message (strictly permitted only between accepted connections) | Yes |

---

## Known Limitations & Out-of-Scope Items

1. **WebSockets**: Real-time chat uses HTTP polling (every 3.5 seconds) instead of a bidirectional WebSocket connection.
2. **Owner Listings & Enquiries**: Property listings and broker enquiries remain static/demo; backend persistence for owner inventory is scheduled for future milestones.
3. **Password Reset & Email Verification**: Email verification and "Forgot Password" token resets are not yet wired to an SMTP gateway.
4. **Database Migrations (Alembic)**: Tables are created via SQLAlchemy `Base.metadata.create_all()` at startup. Alembic migrations will be introduced once schema revisions stabilize.
5. **Session Cookies**: For local development convenience, JWT is held in memory and persisted via `localStorage`. For production, `httpOnly` secure cookies are planned.


---

## Property & Identity Verification + Admin Portal

Design and rationale: [docs/VERIFICATION_ADMIN_PLAN.md](docs/VERIFICATION_ADMIN_PLAN.md).

**Who verifies what**
- **Everyone** (relocators, owners, brokers) can verify their **identity** from *Verify ID* / *Verification* in their portal.
- **Owners** verify each listing with **ownership documents** (sale deed, allotment/possession letter, property tax record…).
- **Brokers** verify each listing with the **owner's authorisation**, power of attorney or management agreement. A broker is never treated as the owner.

**How review works**
- Admins review in `/admin/verifications`: view each document in a secure viewer, compare declared names/addresses, and record each check (identity, ownership documents, listing authority, physical inspection) separately with a mandatory note.
- Approval is blocked on the backend until the required checks have passed. Rejections and "request more info" need a reason.
- Relocators see **only the checks that actually passed** (e.g. "Identity Checked", "Listing Authority Reviewed"). There is no blanket "Verified" badge. Anyone can **Report listing**.
- Admins can also suspend or restore listings and accounts, review reports, and read the **audit log**. Audit entries can't be edited or deleted; the database blocks it.

**Security**
- Every `/api/v1/admin/*` endpoint requires the `admin` role on the server. Admins can't sign up through the site.
- Documents are stored in `backend/private_uploads/` (git-ignored, never served as static files) and are only streamed to their owner or an admin.
- Uploads accept only PDF/JPG/PNG up to 5 MB, checked from the file content. Image metadata (EXIF/GPS) is stripped.
- Documents are reviewed manually; there is no government-database integration.

**Create your own admin** (asks for the password interactively):
```bash
cd backend
python create_admin.py you@example.com "Your Name"
```

**Tests** (run on a throwaway copy of the database; your data is untouched):
```bash
cd backend
python tests/test_verification_admin.py
```

---

## Rental Trust — Phase 1 (tenancies & reviews)

Plan and rules: [docs/RENTAL_TRUST_PLAN.md](docs/RENTAL_TRUST_PLAN.md).

- **Record a tenancy:** owner/broker → Listings → *Mark as rented…* (choose connected relocators), or relocator → Places → *I rent this flat*. The other side confirms under **Rentals** (owner/broker) or **My Rental** (relocator). Once confirmed, the listing becomes Occupied.
- **Reviews:** after move-out, or 3 months into the tenancy, a confirmed tenant can review the flat, the area, and the owner or broker (one review each per tenancy, anonymous by default, editable for 14 days).
- **Responses & disputes:** owners/brokers reply publicly or dispute under **Rentals → Feedback**. They can't delete reviews.
- **Moderation:** reviews with phone numbers/emails or from accounts under 7 days old wait for an admin in **Admin → Rental Trust**. Every decision needs a reason and is audit-logged.
- No score is ever shown for a person (owner/broker), only for flats and areas.
- **Review photos:** up to 3 JPG/PNG photos per review (5 MB each, location data stripped). They're stored privately and appear publicly only after an admin approves them under **Admin → Rental Trust → Photos to check**.
- **Phone menu:** below 1240px wide, the relocator top menu collapses into a ☰ button.

Tests (throwaway database copy):
```bash
cd backend
python tests/test_rental_trust.py
```

## Paperwork guide — Phase 2 (no AI)

A guide to rental paperwork (agreements, deposits, registration, police verification) for tenants, owners and brokers: **Paperwork** in each portal's menu.

- **No AI, no API key, nothing made up.** Answers come only from the admin-curated library: approved answers that cite an approved source, and passages quoted word for word from approved official sources (SQLite FTS5 search, which is built into SQLite). If nothing matches, the user sees "We couldn't verify this" instead of a guess.
- **Every answer shows its source:** title, link, section, department, region, and the date the team last checked it. Every page carries a not-legal-advice notice. Questions aren't stored.
- **Admin → Paperwork library:**
  - Add an official source (https link required) and paste its text. Lines like `## Section 11 - Security deposit` become citable sections.
  - Send each source for review, then approve it. Changing an approved source's text sends it back to draft.
  - Write plain-language answers that cite a source. Any quote must appear word for word in that source.
  - Build per-state checklists for tenants, owners and brokers.
  - Marking a source outdated hides everything that rests on it. Every step needs a reason and is audit-logged.
- **Checklists:** users start a personal copy, or one shared with everyone on a tenancy (tenant, owner or broker). Shared checklists show who ticked what.
- **The library starts empty on purpose.** The team must add and check the official sources before the guide answers anything.

Tests (throwaway database copy):
```bash
cd backend
python tests/test_paperwork_photos.py
```
