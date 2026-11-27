# SettleMate — Rental Experience & Trust System: Implementation Plan

Status: **proposal, awaiting approval. No code has been written or changed for this feature.**
Prepared after inspecting the current codebase (backend models/APIs, frontend portals, admin portal,
verification system, deployment config).

---

## 1. Understanding of the feature

SettleMate today covers **finding** (flatmate matching, Places, enquiries, connections, chat) and
**trust before renting** (identity + listing verification, admin moderation, reports). This feature
extends it across the rest of the rental journey:

```
Find a place ─▶ Prepare paperwork ─▶ Move in ─▶ Live there ─▶ Move out ─▶ Review
(exists)        (Copilot, Phase 2)   (Tenancy record, Phase 1/3)          (Reviews, Phase 1/3)
```

Three new capabilities, all tied together by one new concept, the **Tenancy**:

1. **Tenancy record.** A tenant (or flatmate group) and the listing's owner/broker both confirm "this
   person rents this SettleMate property from month X". This is the only thing that unlocks reviews.
2. **Reviews** of the property, the locality, the owner and the broker. They are separate, anonymous
   by default, contestable, moderated, and never turned into a permanent personal score.
3. **Paperwork Copilot.** Role-specific guidance, checklists and cited Q&A grounded **only** in an
   admin-approved knowledge base of official sources, with jurisdiction and last-verified dates. It
   never claims an agreement is legally valid.

---

## 2. How it fits the existing architecture

| Existing piece | How it's reused |
|---|---|
| FastAPI routers in `backend/app/api/v1/*` + `app/services/*` | New routers `tenancies.py`, `reviews.py`, `localities.py`, `paperwork.py`; workflow rules in `services/` like `services/verification.py` |
| `core/migrations.py` (idempotent ALTER/CREATE at startup) | New tables and columns added the same way |
| `core/security.py` → `get_current_user`, `require_admin` (DB-checked, suspension-aware) | All new endpoints; admin router-level `require_admin` |
| `core/audit.py` + `admin_audit_logs` (append-only, DB triggers) | **All moderation decisions.** This *is* the "ModerationAction" entity, so no new table |
| `reports` table (property / user reports) | Extended with `review` and `review_response` targets plus a `dispute` category. No second report table |
| `core/storage.py` (magic-byte validation, EXIF strip, private folder, auth-only streaming) | Review photos (separate folder, published only after moderation) and uploaded agreements (Phase 4) |
| `connections` (accepted connection = chat open) | A tenancy can only be proposed between people with an accepted connection about that property |
| `users.identity_status` (admin-verified ID) | Shown on reviews ("reviewer's ID checked"); required for the "verified tenancy" indicator |
| Admin portal `app/(admin)/admin/*`, `components/admin/ui.tsx` (`StatusPill`, `ReasonDialog`, `DocumentViewer`) | New "Rental Trust" section with the same tables, dialogs and mandatory reasons |
| Portal layouts + `useAuthGuard` (server-verified role) | New pages live inside the existing tenant/owner/broker portals |
| `components/verification/VerifiedBadge`, `ListingTrust` | Review cards, rating summaries and the Report option follow the same patterns |
| `lib/localities.ts` (`DELHI_CORRIDORS`, `LOCALITY_DATA`) and the `/localities` page | Becomes the frontend view of a real `localities` table; locality reviews show on `/localities` |
| `(tenant)/my-move` (9-step checklist, **localStorage only**) | Becomes "My Rental Journey": the checklist moves to the backend and its paperwork steps link to the Copilot |

---

## 3. Existing files & components to reuse

- **Backend:**
  - `app/core/{security,audit,storage,migrations}.py`
  - `app/models/verification.py` (pattern for `Report`, `AdminAuditLog`)
  - `app/services/verification.py` (pattern for derived status + rules)
  - `app/api/v1/admin.py` (moderation endpoint style: `ReasonIn`, audit in same transaction)
  - `app/api/v1/reports.py` (one-open-report-per-user rule)
  - `tests/test_verification_admin.py` (throwaway-DB test harness)
- **Frontend:**
  - `components/admin/ui.tsx`, `components/admin/admin.css`
  - `components/provider/provider-portal.css` (cards, forms, modals)
  - `components/verification/*` (badges, upload UI with `fileToBase64`, `fetchPrivateDocument`)
  - `lib/api.ts` (`apiRequest`, `adminGet/Post/Put`)
  - `lib/providerInbox.ts` (polling hook pattern)
  - `components/layout/site.css` (`content-*` classes for public review pages)

---

## 4. Proposed database schema

Design choices:
- **One shared `reviews` table**, not four. The four review types share 90% of their fields; the
  category keys differ per `subject_type` and are validated in code.
- **Moderation actions live in the existing append-only audit log.**
- **Reports reuse the existing `reports` table.**

### New tables

```
localities                         -- canonical areas (today location is free text)
  id PK, slug UNIQUE, name, city, state_code (e.g. DL, HR, UP, MH), is_active, created_at
  INDEX(state_code, is_active)

tenancies                          -- the eligibility anchor for every review
  id PK
  property_id → properties (ON DELETE RESTRICT once reviews exist — see §10)
  property_snapshot JSON           -- title + locality at confirmation time (no street address)
  locality_id → localities
  provider_id → users              -- the owner or broker who listed the property
  provider_role (owner|broker)
  owner_user_id → users NULL       -- set only if the owner is a SettleMate user (broker listings)
  move_in_month (YYYY-MM), move_out_month NULL
  status: proposed | confirmed | active | ended | disputed | cancelled
  verification: none | mutual | admin_verified
  proposed_by → users, provider_confirmed_at, admin_verified_by, admin_verified_at
  source_connection_id → connections NULL
  created_at, updated_at
  INDEX(property_id), INDEX(provider_id), INDEX(status)

tenancy_tenants                    -- supports flatmate groups (core SettleMate use case)
  tenancy_id → tenancies, user_id → users, confirmed_at NULL, left_month NULL
  PK(tenancy_id, user_id)
  UNIQUE partial: a user can't hold two overlapping active tenancies of the same property

reviews                            -- property | locality | owner | broker
  id PK
  tenancy_id → tenancies NOT NULL
  author_id → users NOT NULL
  subject_type: property | locality | owner | broker
  subject_id                        -- property id / locality id / user id
  overall_rating 1..5 NOT NULL
  category_ratings JSON             -- validated keys per subject_type (below), each 1..5 or null
  body TEXT (30..3000 chars), move_in_note, move_out_note (property only)
  display_name_mode: anonymous | first_name   (default anonymous)
  status: pending | published | hidden | removed
  verified_tenancy BOOL             -- computed at publish time from rules in §6, never user-set
  edit_deadline (created + 14 days), edited_at, published_at, created_at
  UNIQUE(tenancy_id, author_id, subject_type)        -- no duplicates per tenancy
  INDEX(subject_type, subject_id, status, published_at)

review_photos
  id PK, review_id → reviews, stored_name, mime, size, sha256,
  status: pending | approved | rejected, created_at
  -- stored in a separate folder; streamed publicly ONLY after approval; EXIF stripped

review_responses                   -- owner/broker public reply (one per review)
  id PK, review_id → reviews UNIQUE, responder_id → users, body (≤1500),
  status: published | hidden, created_at, edited_at

knowledge_sources                  -- Paperwork Copilot (Phase 2)
  id PK, title, jurisdiction_code (IN = national, DL, MH, KA, …), department,
  source_type: act | rules | notification | official_portal | official_faq | guidance
  is_official BOOL                 -- false = general guidance, labelled differently in answers
  topics JSON (e.g. ["security_deposit","registration","police_verification"])
  source_url, effective_date NULL, last_verified_at, verified_by → users
  status: draft | pending_review | approved | rejected | outdated
  review_notes, created_by, created_at, updated_at
  INDEX(jurisdiction_code, status)

knowledge_chunks                   -- extracted text, versioned
  id PK, source_id → knowledge_sources, version, chunk_index, section_ref, page_number,
  content TEXT, content_hash, created_at
  + SQLite FTS5 virtual table knowledge_chunks_fts(content) for BM25 retrieval
    (built into SQLite: confirmed working locally, no new package)

checklist_templates                -- admin-approved, source-linked checklist items
  id PK, jurisdiction_code, role (tenant|owner|broker), version, status (draft|approved|retired),
  items JSON [{key, label, source_id, official: bool}], approved_by, approved_at

rental_checklists                  -- a person's / a tenancy's live checklist
  id PK, template_id, tenancy_id NULL, owner_user_id → users,
  items_state JSON [{key, done, done_by, done_at, note}], shared_with_tenancy BOOL, created_at

agreement_documents                -- Phase 4 only
  id PK, uploader_id, tenancy_id NULL, stored_name, mime, size, sha256,
  consent_version, consented_at, ai_processing_consented_at NULL,
  delete_after (default 7 days), deleted_at
```

### Changes to existing tables
- `properties.locality_id → localities` (nullable). Admins map existing free-text locations.
- `properties.archived_at`: a listing with reviews is **archived instead of hard-deleted**, so
  reviews can't be erased by deleting the property.
- `reports.target_type` gains `review`, `review_response`. `reports.category` gains `dispute`, used
  by the reviewed owner/broker to contest a review.

### Category keys (validated server-side)

| subject_type | keys |
|---|---|
| property | condition, cleanliness, water, electricity, ventilation_light, maintenance, internet, deposit_refund, owner_responsiveness, listing_accuracy |
| locality | safety, transport, groceries, healthcare, noise, internet, roads, water, daily_convenience |
| owner | communication, maintenance_responsiveness, transparency, deposit_settlement, agreement_clarity, privacy_respect |
| broker | communication, rent_deposit_transparency, listing_accuracy, hidden_charges, professionalism, process_assistance |

### Relationships

```
users ─1:N─ tenancy_tenants ─N:1─ tenancies ─N:1─ properties ─N:1─ localities
                                     │
                                     └─1:N─ reviews ─1:1─ review_responses
                                               ├─1:N─ review_photos
                                               └─ reports(target_type=review) ─▶ admin_audit_logs
knowledge_sources ─1:N─ knowledge_chunks        checklist_templates ─1:N─ rental_checklists
```

---

## 5. Proposed API endpoints

**Localities (public read):**
`GET /localities`, `GET /localities/{slug}` (summary + published locality reviews)

**Tenancies (participants only):**
```
POST /tenancies                         tenant proposes (needs accepted connection with the provider
                                        about that property), or provider proposes to connected relocator(s)
GET  /tenancies/mine
GET  /tenancies/{id}                    participants + admin only (404 for others)
POST /tenancies/{id}/confirm            the other side confirms → status confirmed/active
POST /tenancies/{id}/end                either side records move-out month → ended
POST /tenancies/{id}/dispute            "this tenancy isn't real / dates wrong" → admin queue
```

**Reviews:**
```
GET  /reviews/eligibility               which subjects the current user may review, per tenancy
POST /reviews                           create (eligibility enforced server-side)
PUT  /reviews/{id}                      author edit, only before edit_deadline
DELETE /reviews/{id}                    author may withdraw their own review
POST /reviews/{id}/photos               base64 upload → pending moderation
GET  /properties/{id}/reviews           public, published only, anonymised
GET  /localities/{slug}/reviews         public
GET  /users/{id}/reviews?as=owner|broker  public list (no aggregate score for people)
POST /reviews/{id}/response             subject owner/broker only, one response
PUT  /reviews/{id}/response             edit own response
POST /reports                           existing endpoint, now accepts target_type=review|review_response
```

**Paperwork Copilot (Phase 2):**
```
GET  /paperwork/jurisdictions
GET  /paperwork/checklist?jurisdiction=DL&role=tenant      from approved template
POST /paperwork/checklists                                 create personal / tenancy checklist
PUT  /paperwork/checklists/{id}/items/{key}                tick off (participants only)
POST /paperwork/ask    {question, jurisdiction, role}     → answer + citations [{source title,
                                                            url, jurisdiction, department,
                                                            last_verified_at, official: bool, quote}]
```

**Admin (router-level `require_admin`, every action audited):**
```
Reviews:   GET /admin/reviews?status=&subject_type=   POST /admin/reviews/{id}/publish|hide|restore|remove
           POST /admin/review-photos/{id}/approve|reject
           POST /admin/review-responses/{id}/hide|restore
Disputes:  GET /admin/disputes (reports with category=dispute)   POST /admin/reports/{id}/resolve (existing)
Tenancies: GET /admin/tenancies?status=   POST /admin/tenancies/{id}/verify|unverify|cancel
Localities:GET/POST/PUT /admin/localities   POST /admin/properties/{id}/locality
Knowledge: GET/POST /admin/knowledge-sources   PUT /admin/knowledge-sources/{id}
           POST /admin/knowledge-sources/{id}/content (paste text or upload official PDF)
           POST /admin/knowledge-sources/{id}/submit|approve|reject|mark-outdated
           GET/POST /admin/checklist-templates, POST …/{id}/approve|retire
```

**Validation highlights:**
- Ratings are integers 1–5. Category keys must belong to the subject_type.
- Body 30–3000 chars. URLs and phone numbers are stripped or flagged in review text (privacy + spam).
- 14-day edit window.
- One response per review.

---

## 6. Role & permission matrix

| Action | Relocator / tenant | Owner | Broker | Admin |
|---|---|---|---|---|
| Propose tenancy | ✓ (with accepted connection) | ✓ own listing | ✓ own listing | — |
| Confirm tenancy | ✓ if listed as co-tenant | ✓ own listing | ✓ own listing | verify / cancel |
| Review property / locality | ✓ eligible tenancy only | ✗ | ✗ | moderate |
| Review owner | ✓ if tenancy has an owner user | ✗ | ✗ | moderate |
| Review broker | ✓ if tenancy provider is a broker | ✗ | ✗ | moderate |
| Edit own review | ✓ within 14 days | — | — | — |
| Respond to review | ✗ | ✓ about own property / self | ✓ about own listing / self | hide / restore |
| Delete someone's review | ✗ | ✗ | ✗ | hide/remove **with reason**, audited |
| Report / dispute review | ✓ | ✓ (dispute) | ✓ (dispute) | resolve |
| Copilot ask / checklist | ✓ | ✓ | ✓ | manage KB |
| Coordinate tenancy checklist | ✓ participant | ✓ participant | ✓ participant | read for disputes |
| Approve knowledge sources | ✗ | ✗ | ✗ | ✓ |

**When "Verified tenancy" is shown on a review:** the tenancy is confirmed by both sides, the tenant's
identity is admin-verified, and the provider's identity is admin-verified (or the tenancy itself is
admin-verified). Otherwise the review shows "Tenancy confirmed by both parties" or nothing. This makes
collusion (an owner inventing a "tenant") much harder, because both identities must have been checked
by a human.

**What we never show:** an average score for a *person*, a "bad tenant" list, or any tenant rating.
Owners and brokers see the reviews about them, not a number attached to them.

---

## 7. Security & privacy risks and mitigations

| Risk | Mitigation |
|---|---|
| Fake reviews (owner + friend, broker self-reviews) | Tenancy needs an accepted connection + both-side confirmation; providers can't author reviews; "verified" needs admin-checked IDs on both sides; one review per subject per tenancy; admin spot-checks; reviews from accounts < 7 days old held as `pending` |
| Retaliation / pressure on tenants | Anonymous display by default; reviews can be written only after move-out, or after 3 months of residence; owners can respond but never delete; disputes go to admins with mandatory reasons |
| Owners erasing negative reviews by deleting the listing | Listings with reviews are archived, not deleted; reviews keep a property snapshot |
| Doxxing (addresses, names, phone numbers in reviews) | No street addresses stored on reviews or snapshots; review text auto-flagged for phone/email/address patterns → `pending`; photos moderated before publishing; EXIF/GPS stripped |
| Private documents used as public "evidence" | Verification documents and agreements are never linked to reviews or exposed by public APIs; separate storage folders and endpoints |
| Uploaded agreements (Phase 4) | Explicit consent screen (versioned consent text); separate opt-in for AI processing; files auto-deleted after 7 days (configurable) + "Delete now" control; the uploader only, never public; Aadhaar/PAN numbers masked in extracted text before any AI call |
| AI hallucinating legal requirements | Answers only from approved KB chunks passed as cited documents; no citation → response marked "couldn't verify from official sources"; "official requirement" vs "general guidance" taken from `is_official` on the cited source, not from the model; fixed disclaimer; legal rules are **never** written into prompts |
| Prompt injection via KB text | KB is admin-approved only; chunks are passed as documents (data), not instructions |
| Data sent to the AI provider | Only the question + retrieved public KB text by default. Agreements only with the separate AI consent. Check the Anthropic org's data-retention settings before enabling agreement upload |
| SSRF when admins add source URLs | Server fetches only an allowlisted set of official domains (e.g. `*.gov.in`, `*.nic.in`); otherwise admins paste text or upload the official PDF |
| Moderation abuse | Every hide/remove/verify is in the append-only audit log with a reason; authors are told when their review is hidden and can appeal (a report with category `appeal`) |
| Public API leaking tenancy data | Tenancy endpoints return 404 to non-participants; public review payload: rating, text, month range, locality, verification label, display name (anonymous by default) |

---

## 8. Phase-wise implementation plan

Your phases, with one adjustment: a **minimal tenancy model is required in Phase 1**, because
review eligibility depends on it. Phase 3 then adds the full lifecycle on top.

**Phase 1 — Foundation (reviews + trust)**
1. `localities` table + admin mapping of existing listings; property archive instead of delete.
2. Minimal tenancy: propose → confirm → active → ended, flatmate co-tenants, disputes.
3. Shared `reviews` table + property / locality / owner / broker review forms (tenant portal).
4. Public display: property reviews on Places, locality reviews on `/localities`, people's reviews
   on profiles (no aggregates for people).
5. Owner/broker responses; reporting and disputes via the existing `reports`.
6. Admin "Rental Trust" section: review queue, tenancies, disputes, localities, all audited.
7. Tests on a throwaway DB: eligibility, duplicates, permissions per role, anonymity, edit window,
   no-delete-by-owner, archive behaviour, regression of the existing suites. Plus a browser pass on
   desktop + mobile widths.

**Phase 2 — Paperwork Copilot**
1. KB schema + admin source workflow (draft → review → approve/reject → outdated) and checklist templates.
2. Retrieval with SQLite FTS5 (BM25) filtered by jurisdiction + approved + active.
3. Cited Q&A endpoint (Claude API, document blocks with citations enabled).
4. Role-specific assistant pages + personalised checklists (tenant / owner / broker coordination).
5. Evaluation set of real questions per state, checked by a human before launch.

**Phase 3 — Rental Journey**
1. "My Rental Journey" (replaces the localStorage My Move checklist; existing items migrate).
2. Move-in / move-out steps on the tenancy; review invitations after move-out.
3. Broker coordination view: shared checklist between tenant and owner.

**Phase 4 — Advanced**
1. Agreement upload + explanation (consent, masking, auto-deletion).
2. Smarter spam/abuse signals; locality insights (only from published reviews, minimum sample size
   before showing averages).

---

## 9. Estimated complexity & dependencies

| Phase | Size | New dependencies | Notes |
|---|---|---|---|
| 1 | Large (≈ the verification feature) | none | Pure FastAPI/SQLAlchemy/Next.js; uses existing storage, audit, reports |
| 2 | Large | `anthropic` (Python SDK) + an API key; optionally `pypdf` for admin PDF text extraction (or paste text) | Neither is installed; I'll ask before adding them |
| 3 | Medium | none | |
| 4 | Medium | same as Phase 2 | Highest privacy risk; do last |

**AI model and cost (Phase 2):** one answer ≈ 8 retrieved chunks (~7k input tokens) + ~700 output tokens.

| Model | Approximate cost per question |
|---|---|
| `claude-opus-5-5` (default; best at careful, cited answers) | ~$0.04–0.05 |
| `claude-sonnet-5-5` | ~$0.02 |
| `claude-haiku-5-5` | ~$0.001 |

Your choice: cost vs. answer quality. The system prompt can be cached, but retrieved text varies per
question, so caching saves little here. A per-user daily question limit is recommended.

**Content work you'll need to do:** I won't invent legal content. Candidates for the first admin-reviewed sources are:
- the Model Tenancy Act, 2021 (Ministry of Housing and Urban Affairs);
- the Delhi Rent Control Act, 1958;
- the Registration Act, 1908 (registration of leases);
- state stamp duty / e-stamping rules;
- Delhi Police tenant-verification guidance;
- Maharashtra's leave-and-licence e-registration (IGR Maharashtra).

**I have not verified their current URLs or text.** That verification is exactly what the admin
review step is for, and the Copilot will answer "can't verify" until sources are approved.

**Deployment:** works on the planned Railway + volume setup (SQLite FTS5 is built in). New env vars:
`ANTHROPIC_API_KEY`, `COPILOT_ENABLED`, `COPILOT_MODEL`, `AGREEMENT_RETENTION_DAYS`.

---

## 10. Conflicts with existing functionality (and how they're resolved)

1. **Free-text locations.** `properties.location` values are inconsistent ("sector 51 , gurgaon",
   "Old Rajinder Nagar, Delhi NCR (Near …)"). Locality reviews need a canonical `localities` table.
   Existing listings get mapped by an admin; nothing breaks if a listing is unmapped.
2. **Hard-deleting listings** (current `DELETE /properties/{id}`) would erase reviews. It changes to
   archive-when-reviewed. Listings without reviews can still be deleted.
3. **"My Move" checklist lives only in localStorage** and includes legal-sounding steps ("Submit
   tenant police verification"). In Phase 3 it moves to the backend and those steps link to sourced
   guidance. Existing local progress is imported once.
4. **Navigation is already full** (tenant nav 7 items, owner/broker 7). Instead of 4 new nav items
   per role:
   - **Tenant:** "My Move" becomes "My Rental Journey" (tabs: Journey · Paperwork · Tenancy · Reviews).
   - **Owner/broker:** one new "Rentals" item (tabs: Tenancies · Agreement Assistant · Feedback).
   - **Admin:** one new "Rental Trust" item.
5. **`reports` and `admin_audit_logs`** are extended (new target types / actions), not duplicated.
   Existing report screens keep working.
6. **Broker listings where the owner isn't on SettleMate:** an owner review is only possible when
   the tenancy links a real owner account; otherwise only the broker can be reviewed.
7. **Seeded demo data:** I won't create fake reviews or ratings. Demo reviews come only from walking
   real flows with test accounts, labelled as test data and removable.
8. **Public README demo passwords** (noted earlier) matter more once reviews exist. Change the admin
   password before deploying.

---

## Decisions needed before Phase 1

1. **Review timing:** allow reviews only after move-out, or also after N months of living there
   (proposed: after move-out, **or** after 3 months, to reduce retaliation risk)?
2. **Locality reviews:** require a SettleMate tenancy in that locality (verified, but slow to fill),
   or also allow admin-approved residency claims (more reviews, more moderation)? Proposed: tenancy-only first.
3. **Publishing:** publish immediately with post-moderation (proposed, plus automatic holds for
   flagged text / new accounts), or pre-moderate every review?
4. **Phase 2 AI model:** `claude-opus-5-5` (default), `claude-sonnet-5-5`, or `claude-haiku-5-5`.
   This decision isn't needed until Phase 2.
