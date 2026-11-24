# SettleMate — Property Verification & Admin Portal: Implementation Plan

Status: **proposal, awaiting approval. No code has been written for this feature.**

---

## 1. Existing architecture assessment

| Area | Current state | Relevance |
|---|---|---|
| Backend | FastAPI 0.165, SQLAlchemy 2.0, SQLite (`settlemate.db` at project root), JWT (PyJWT, HS256, 7-day expiry), bcrypt | Reuse as-is |
| Auth | `get_current_user` loads the user from the DB on every request (not just trusting the token) | Good: role/suspension changes take effect immediately |
| Roles | `users.role` = `relocator` / `owner` / `broker`; signup only accepts those three (validated `Literal`) | Add `admin` without allowing self-signup |
| Migrations | No Alembic. `app/core/migrations.py` adds columns idempotently at startup | Extend the same mechanism |
| Properties | `properties` table with owner/broker CRUD (`/properties`, `/properties/mine`), `status` = Active/Occupied (availability) | Verification state must be separate from availability |
| Connections | Accepted connection ⇒ chat opens; enquiries carry `property_id` | Reports and suspensions must respect these |
| Provider profile | `users.provider_profile` JSON (agency, RERA, corridors) | Business details for brokers come from here |
| Frontend | Next.js 16 App Router; route groups `(tenant)`, `(owner)`, `(broker)`; `useAuthGuard(roles)` hook; shared provider components in `components/provider/` | Add an `(admin)` route group using the same patterns |
| File uploads | **None exist.** `python-multipart` is **not installed**, so FastAPI `UploadFile` cannot work today | Decision needed (see §9) |
| Tests | `backend/test_backend.py` uses FastAPI `TestClient` (httpx present); pytest is **not** installed | Use TestClient scripts against a throw-away DB copy |

Gaps this feature must fill: no admin role, no account suspension, no audit trail, no document storage, no reports, no verification state, and nothing currently distinguishes "listed" from "verified".

---

## 2. Admin access-control design

- **Role:** add `admin` to `users.role`. No separate admin table (avoids duplicating users).
- **Creation:** admins can't sign up. `SignupRequest.role` stays `relocator | owner | broker`. Admins are created with a CLI script, `backend/create_admin.py <email>`, which prompts for a password (never on the command line).
- **Backend enforcement (the real security boundary):**
  - New dependency `require_admin` → loads the user from the DB, requires `role == "admin"` and `status == "active"`, otherwise **403**.
  - Every `/api/v1/admin/*` router is mounted with `dependencies=[Depends(require_admin)]` at router level, so no endpoint can forget it.
  - Admin responses use dedicated schemas that **never include `password_hash`**.
- **Account suspension:** add `users.status` (`active` / `suspended`). `get_current_user` rejects suspended users with 403, and login refuses them, so suspension applies on the next request, not at token expiry. Admins can't suspend themselves or other admins via the UI.
- **Frontend:** `app/(admin)/admin/layout.tsx` uses `useAuthGuard(["admin"])` as UX only. `getDashboardUrl("admin")` → `/admin/dashboard`. Admin pages are useless without the backend permission anyway.

---

## 3. Database schema changes

Added columns (via the existing startup migration):

- `users`: `status` (active/suspended), `suspended_reason`, `suspended_at`, `identity_checked_at`, `identity_checked_by`
- `properties`: `verification_status` (default `draft`), `moderation_status` (`visible` / `suspended`), `moderation_reason`

`properties.status` (Active/Occupied) is unchanged and still means availability only.

New tables:

```
property_verification_requests
  id, property_id → properties, provider_id → users, provider_role (owner|broker)
  status (the 10 workflow states), round (1, 2, … per resubmission)
  declared_owner_name, declared_address, relationship_to_property (owner | authorised_agent | property_manager)
  provider_statement, submitted_at, decided_at, decided_by → users
  decision_reason (mandatory when rejected), info_requested (what more is needed)
  created_at, updated_at

property_verification_documents
  id, request_id → requests, uploaded_by → users
  doc_type (sale_deed | conveyance_deed | allotment_letter | possession_letter |
            property_tax_record | municipal_record | owner_authorisation |
            power_of_attorney | management_agreement | identity_proof | other)
  original_filename, stored_name (random UUID), mime_type, size_bytes, sha256
  review_status (pending | accepted | rejected), reviewer_note, round
  uploaded_at, deleted_at (soft delete + file removal under retention rules)

property_verification_checks           -- one row per check per request
  id, request_id → requests
  check_type (identity | ownership_documents | listing_authority | physical_inspection)
  result (not_started | passed | failed | not_applicable)
  notes, reviewed_by → users, reviewed_at
  UNIQUE(request_id, check_type)

admin_audit_logs                       -- append-only
  id, actor_id → users, action (e.g. verification.approve, user.suspend)
  target_type (property | user | verification_request | document | report), target_id
  before_json, after_json, reason, created_at

reports                                -- one table for property AND user reports
  id, reporter_id → users, target_type (property | user), target_id
  category (fake_listing | wrong_details | scam_or_fraud | harassment | other)
  details, status (open | reviewing | resolved | dismissed)
  resolved_by → users, resolution_note, created_at, resolved_at
```

The brief suggested separate `property_reports` and `user_reports` tables. I propose one `reports` table with `target_type`, since the two would otherwise be identical.

ER diagram:

```
                 ┌──────────────┐ 1      * ┌───────────────┐
                 │    users     │──────────│  properties   │
                 │ role, status │  owns    │ verification_ │
                 └──────┬───────┘          │ status,       │
           provider 1 │ │ 1 reviewer       │ moderation_   │
                      │ │                  └──────┬────────┘
                      │ │                         │ 1
                      │ │                         │ *
                      │ │          ┌──────────────┴──────────────┐
                      │ └─────────▶│ property_verification_      │
                      └───────────▶│ requests (status, round)    │
                                   └───────┬──────────────┬──────┘
                                         1 │            1 │
                                         * │            * │
                     ┌─────────────────────┴───┐   ┌──────┴────────────────────┐
                     │ property_verification_  │   │ property_verification_    │
                     │ documents (private file)│   │ checks (4 independent)    │
                     └─────────────────────────┘   └───────────────────────────┘

   users 1 ──* admin_audit_logs (actor)          users 1 ──* reports (reporter)
   reports.target → properties | users (polymorphic: target_type + target_id)
```

Audit immutability: there are no update or delete endpoints, plus SQLite triggers (`BEFORE UPDATE/DELETE ON admin_audit_logs → RAISE(ABORT)`), so even application code can't edit audit rows.

---

## 4. Verification workflow

```
  ┌───────┐ provider submits  ┌───────────┐ admin opens  ┌────────────────┐
  │ Draft │──────────────────▶│ Submitted │─────────────▶│ Pending Review │
  └───────┘ (≥1 doc + decl.)  └───────────┘              └───────┬────────┘
      ▲                                                          │ admin records checks
      │ provider edits & resubmits (round + 1)                   ▼
  ┌───┴────────────────────────┐            ┌──────────────────────────────────────┐
  │ More Information Required  │◀───────────│ Identity Checked                     │
  │ (admin lists what's needed)│  request   │ → Ownership Reviewed (owners)        │
  └───┬────────────────────────┘  more info │ → Authority Reviewed (brokers)       │
      │ resubmit                            └──────┬──────────────────┬────────────┘
      └──────────▶ Submitted                       │ approve          │ reject
                                                   ▼ (rules below)    ▼ (reason required)
                                             ┌──────────┐        ┌──────────┐
                                             │ Approved │        │ Rejected │──▶ provider may
                                             └────┬─────┘        └──────────┘    resubmit (new round)
                          admin suspends (reason) │  ▲ admin restores (reason)
                                                  ▼  │
                                             ┌───────────┐
                                             │ Suspended │
                                             └───────────┘
```

Rules:

- The intermediate stages (Identity Checked / Ownership Reviewed / Authority Reviewed) **are derived from the check rows**, not set by hand, so the status can't drift from the evidence.
- **Approval requires, enforced on the backend:**
  - Owner: `identity = passed` **and** `ownership_documents = passed`.
  - Broker/manager: `identity = passed` **and** `listing_authority = passed`. The authority check reviews the owner's authorisation, POA or management agreement for **this property**. The broker is never treated as the owner.
  - `physical_inspection` is optional and never required. It can only be marked `passed` by an admin who records the inspection date and notes.
- Uploading documents never changes a check by itself; only an admin action does.
- **Material edits after approval** (location/address changed) send the listing back to `Submitted` and log it. Price or photo edits don't.
- The identity result is stored on the user (`identity_checked_at`), so a provider's later listings can reuse it. The admin still confirms this on each request.

Relocator-facing labels, shown **only** for checks with `result = passed`:

| Check passed | Label shown |
|---|---|
| identity | Identity Checked |
| ownership_documents | Ownership Documents Reviewed |
| listing_authority | Listing Authority Reviewed |
| physical_inspection | Property Physically Inspected |

There is no generic "Verified Property" badge. A "Verification details" panel lists each check as *checked / not checked*, plus a standing note: *"Documents were reviewed manually by SettleMate. This is not a legal title search or government record verification."*

---

## 5. Admin portal page structure (`/admin/...`)

| Route | Content |
|---|---|
| `/admin/dashboard` | Metric row from real queries: users by role, listings, pending verifications, approved, rejected, open reports, suspended accounts. Below it: "Needs attention" (oldest pending requests, newest reports). No charts. |
| `/admin/verifications` | Queue table: property, provider, role, submitted, round, status, wait time. Filters: status / role; oldest first by default |
| `/admin/verifications/[id]` | Review screen. Left: property and provider details, declared owner name/address. Centre: document list with a secure viewer. Right: the four check cards (result + required note), comparison checklist (declared owner ↔ document owner ↔ applicant), and actions: Request more info · Approve · Reject (reason required). Timeline of all rounds. |
| `/admin/properties` | All listings: search, filter by verification/moderation status. Row → detail with verification history and reports; Suspend / Restore (reason required) |
| `/admin/users` | Users: filter by role/status, search. Detail: role, status, identity check, listings, connection count, reports against them, recent audit entries. Suspend / Reactivate (reason required). No password fields anywhere. |
| `/admin/reports` | Property and user reports queue → Reviewing / Resolved / Dismissed with a note; links to the target |
| `/admin/audit-log` | Read-only, filterable (actor, action, target, date) |

Design: reuses the existing navy/ivory shell and `provider-portal.css` primitives (tables, pills, forms), restrained teal for positive states, amber for "needs info", red only for rejected/suspended. Status pills always carry text, not colour alone. Tables collapse to stacked rows on mobile.

Provider side, in the owner/broker portal:
- New `/owner/verification` and `/broker/verification` pages, plus a status pill on each listing card.
- Per listing: current status, which checks are done or pending, what's still required, rejection or "more info" reasons, document upload, and Submit / Resubmit.
- Persistent notice: *"Submitting documents does not guarantee approval. A SettleMate reviewer checks every submission manually."*

Relocator side:
- Check labels on Places cards.
- A listing detail view with the "Verification details" panel.
- A "Report listing" button (form with category and details, one open report per user per listing).

---

## 6. Secure document storage

- **Location:** `backend/private_uploads/verification/<request_id>/<uuid>.<ext>`. This is outside `frontend/public`, not mounted as `StaticFiles`, and added to `.gitignore`. Files are never reachable by a URL alone.
- **Access:** streamed only through authenticated endpoints:
  - `GET /api/v1/admin/documents/{id}` (admins)
  - `GET /api/v1/verification/documents/{id}` (the provider who uploaded it)
  - Everyone else gets 404, so the endpoint doesn't reveal that a document exists.
  - Headers: `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Content-Disposition: inline; filename=…`.
- **Viewing in the browser:** the frontend fetches the file with the bearer token and shows it through a temporary `blob:` URL. The real file path never appears in the page.
- **Validation (no new packages):**
  - Allowed: PDF, JPEG, PNG.
  - Checked by **magic bytes** (`%PDF`, `FF D8 FF`, `89 50 4E 47`), not the file extension or client-sent MIME type.
  - Max 5 MB per file, 10 files per request round.
  - Filenames replaced with UUIDs; SHA-256 stored.
  - Images re-encoded with Pillow (already installed) to strip EXIF/GPS metadata.
- **Privacy:** documents and declared owner details never appear in public property responses. The public API exposes only the passed-check labels.
- **Retention:**
  - Files for rejected or withdrawn requests are deleted 90 days after the decision, via `backend/purge_documents.py`. The metadata row stays, so the audit trail survives.
  - Deleting a property deletes its files.
  - Every deletion is audit-logged.
- **Honest limitation:** files aren't encrypted at rest beyond whatever the OS disk provides. That would need a key-management decision, so it's out of scope for this demo and documented as such.

---

## 7. API endpoints

Provider (owner/broker, own listings only):
```
GET    /api/v1/verification/properties/{property_id}      current request, checks (results only), requirements
POST   /api/v1/verification/properties/{property_id}      create/update draft (declarations)
POST   /api/v1/verification/requests/{id}/documents       upload document
DELETE /api/v1/verification/requests/{id}/documents/{doc} remove (draft / more-info only)
GET    /api/v1/verification/documents/{doc}               view own document
POST   /api/v1/verification/requests/{id}/submit          Draft/More-info/Rejected → Submitted
```
Public / relocator:
```
GET    /api/v1/properties                                 + verification_labels[] (passed checks only)
GET    /api/v1/properties/{id}                            detail + verification summary
POST   /api/v1/reports                                    report a property or user
```
Admin (router-level `require_admin`):
```
GET    /api/v1/admin/metrics
GET    /api/v1/admin/verifications?status=&role=
GET    /api/v1/admin/verifications/{id}
POST   /api/v1/admin/verifications/{id}/start-review
PUT    /api/v1/admin/verifications/{id}/checks/{check_type}   result + notes (notes required)
PUT    /api/v1/admin/verifications/{id}/documents/{doc}        accept/reject a document + note
POST   /api/v1/admin/verifications/{id}/request-info           required message
POST   /api/v1/admin/verifications/{id}/approve                enforces check rules
POST   /api/v1/admin/verifications/{id}/reject                 reason required
GET    /api/v1/admin/documents/{doc}
GET    /api/v1/admin/properties?q=&verification=&moderation=
GET    /api/v1/admin/properties/{id}                           + history + reports
POST   /api/v1/admin/properties/{id}/suspend | /restore        reason required
GET    /api/v1/admin/users?role=&status=&q=
GET    /api/v1/admin/users/{id}
POST   /api/v1/admin/users/{id}/suspend | /reactivate          reason required
GET    /api/v1/admin/reports?status=&target_type=
POST   /api/v1/admin/reports/{id}/resolve                      status + note
GET    /api/v1/admin/audit-logs?actor=&action=&target_type=
```
Every state-changing admin endpoint writes an audit row in the **same DB transaction** as the change.

---

## 8. Testing strategy

1. **Backend API tests** (`backend/tests/test_verification_admin.py`, FastAPI `TestClient`):
   - Run against a **temporary copy** of the database (set via `DATABASE_URL`), so the real demo data is never touched.
   - Runnable with plain `python`; no pytest needed.
2. **Security tests:**
   - A relocator, owner or broker calling any `/admin/*` endpoint gets 403.
   - A suspended admin gets 403.
   - A provider fetching another provider's document gets 404.
   - Documents aren't reachable via `/` or any static path.
   - A `.exe` renamed to `.pdf` is rejected.
   - A 6 MB file is rejected.
   - No admin response contains `password_hash`.
   - Audit rows can't be updated or deleted.
   - Suspended users can't log in, and their existing token stops working.
3. **Workflow tests:**
   - Approval is refused while required checks aren't `passed`.
   - Broker approval needs `listing_authority`, not `ownership_documents`.
   - Reject without a reason is refused.
   - Resubmission increments `round`.
   - The public API shows labels only for passed checks.
   - A suspended listing disappears from Places and can't receive new enquiries.
4. **Regression tests:** re-run the existing 26 connection/messaging/listing checks after each phase.
5. **Browser end-to-end:** provider submits → admin requests more info → provider resubmits → admin passes checks and approves → relocator sees the correct labels → relocator reports → admin suspends → listing disappears.
6. `npx tsc --noEmit` after every frontend change.

---

## 9. Delivery phases (each leaves the demo working)

1. **Foundation:**
   - `admin` role, `create_admin.py`, `require_admin`, account suspension.
   - Audit log with triggers.
   - Admin shell plus `/admin/dashboard` metrics and `/admin/users`.
2. **Provider submission:**
   - Verification tables, upload/storage/validation.
   - Owner/broker verification pages.
   - Listing status pills.
3. **Admin review:**
   - Queue, review screen, checks, request-info/approve/reject, secure viewer.
4. **Relocator trust layer:**
   - Labels on Places, verification details panel.
   - Report listing; admin reports queue.
   - Property suspend/restore.
5. **Hardening:**
   - Audit-log page, retention purge script.
   - Full test suite, responsive/accessibility pass.

## Decisions needed before coding

1. **File uploads:** install `python-multipart` (~50 KB, the standard FastAPI dependency for `UploadFile`) — **recommended**. Alternative without a new package: send files as base64 in JSON. That's ~33% larger requests and less standard, but works.
2. **Unverified listings:** keep showing them to relocators with a "Not yet reviewed" note — **recommended**, since it keeps the current demo intact — or hide everything until Approved?
3. **First admin account:** which email should `create_admin.py` promote or create? You'll type its password yourself.
