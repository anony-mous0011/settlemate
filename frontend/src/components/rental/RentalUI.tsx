"use client";

import React, { useEffect, useState } from "react";
import { apiCreateReport, fetchPrivateDocument, fileToBase64 } from "@/lib/api";
import {
  CATEGORY_LABELS,
  SUBJECT_LABELS,
  PublicReview,
  ReviewSummary,
  SubjectType,
  TenancyData,
  MAX_REVIEW_PHOTOS,
  apiCreateReview,
  apiUploadReviewPhoto,
  reviewPhotoUrl,
  apiDisputeTenancy,
  apiEndTenancy,
  apiProposeTenancy,
  apiReviews,
  apiTenancyAction,
  currentMonth,
  monthLabel,
} from "@/lib/rental";
import "./rental.css";

// ---------- small pieces ----------
export function Stars({ value, label }: { value: number; label?: string }) {
  const full = Math.round(value);
  return (
    <span className="rt-stars" role="img" aria-label={label || `${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={i <= full ? "" : "off"} aria-hidden="true">★</span>
      ))}
    </span>
  );
}

export function StarInput({ value, onChange, label }: { value: number | null; onChange: (v: number | null) => void; label: string }) {
  return (
    <span className="rt-star-input" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={`${i} star${i > 1 ? "s" : ""}`}
          className={value !== null && i <= value ? "on" : ""}
          onClick={() => onChange(value === i ? null : i)}
        >
          ★
        </button>
      ))}
    </span>
  );
}

const TONE: Record<string, string> = {
  proposed: "warn", active: "success", ended: "neutral", disputed: "danger", cancelled: "neutral",
  pending: "warn", published: "success", hidden: "danger", removed: "danger", withdrawn: "neutral",
};
const LABEL: Record<string, string> = {
  proposed: "Waiting for confirmation", active: "Active", ended: "Moved out", disputed: "Under review",
  cancelled: "Cancelled", pending: "Waiting for moderation", published: "Published", hidden: "Hidden by moderators",
  removed: "Removed by moderators", withdrawn: "Withdrawn",
};
export function Pill({ value }: { value: string }) {
  return <span className={`rt-pill rt-pill-${TONE[value] || "neutral"}`}>{LABEL[value] || value}</span>;
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="rt-overlay" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="rt-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="rt-row">
          <h2 className="rt-dialog-title">{title}</h2>
          <button type="button" className="rt-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------- review photos ----------
/** Moderator-approved photos: public URLs, opened full size in a new tab. */
export function ReviewPhotoStrip({ photos }: { photos?: { id: string }[] }) {
  if (!photos || photos.length === 0) return null;
  return (
    <div className="rt-photos">
      {photos.map((p, i) => (
        <a key={p.id} href={reviewPhotoUrl(p.id)} target="_blank" rel="noopener noreferrer" className="rt-photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={reviewPhotoUrl(p.id)} alt={`Tenant photo ${i + 1}`} loading="lazy" />
        </a>
      ))}
    </div>
  );
}

/** Not-yet-approved photos need the auth header, so they're loaded as a blob (author/admin only). */
export function PrivateReviewPhoto({ id, alt }: { id: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let url: string | null = null;
    fetchPrivateDocument(`/review-photos/${id}`).then((r) => {
      if ("url" in r) { url = r.url; setSrc(r.url); } else setFailed(true);
    });
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [id]);
  if (failed) return <span className="rt-photo rt-photo-missing">Unavailable</span>;
  if (!src) return <span className="rt-photo rt-photo-missing">…</span>;
  return (
    <a href={src} target="_blank" rel="noopener noreferrer" className="rt-photo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} />
    </a>
  );
}

/** Pick up to `max` JPG/PNG files (checked again on the server). */
export function PhotoPicker({ files, onChange, max = MAX_REVIEW_PHOTOS }: { files: File[]; onChange: (f: File[]) => void; max?: number }) {
  const [note, setNote] = useState("");
  const add = (list: FileList | null) => {
    if (!list) return;
    const picked = Array.from(list);
    const ok = picked.filter((f) => ["image/jpeg", "image/png"].includes(f.type) && f.size <= 5 * 1024 * 1024);
    setNote(ok.length < picked.length ? "Only JPG or PNG photos up to 5 MB are allowed." : "");
    onChange([...files, ...ok].slice(0, max));
  };
  return (
    <div className="rt-field">
      Photos (optional, up to {max})
      <span className="rt-sub">Photos appear after a moderator checks them. Avoid faces, documents and house numbers. Location data is removed.</span>
      <div className="rt-photos">
        {files.map((f, i) => (
          <span key={i} className="rt-photo-chip">
            {f.name.length > 22 ? f.name.slice(0, 20) + "…" : f.name}
            <button type="button" aria-label={`Remove ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))}>×</button>
          </span>
        ))}
        {files.length < max && (
          <label className="rt-btn" style={{ cursor: "pointer" }}>
            + Add photo
            <input type="file" accept="image/jpeg,image/png" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          </label>
        )}
      </div>
      {note && <span className="rt-sub" style={{ color: "#b91c1c" }}>{note}</span>}
    </div>
  );
}

/** Upload photos one by one; returns the error messages (empty when all succeeded). */
export async function uploadReviewPhotos(reviewId: string, files: File[]): Promise<string[]> {
  const errors: string[] = [];
  for (const f of files) {
    try {
      const r = await apiUploadReviewPhoto(reviewId, f.name, await fileToBase64(f));
      if (r.error) errors.push(`${f.name}: ${r.error}`);
    } catch {
      errors.push(`${f.name}: couldn't read the file`);
    }
  }
  return errors;
}

// ---------- reviews (public) ----------
export function ReviewCard({ review, reportable = true }: { review: PublicReview; reportable?: boolean }) {
  const [reported, setReported] = useState("");
  const cats = Object.entries(review.category_ratings || {});
  const labels = CATEGORY_LABELS[review.subject_type] || {};
  const report = async () => {
    const reason = window.prompt("What's wrong with this review? (fake_review / personal_info / abusive / other)", "fake_review");
    if (!reason) return;
    const category = ["fake_review", "personal_info", "abusive", "other"].includes(reason) ? reason : "other";
    const r = await apiCreateReport({ target_type: "review", target_id: review.id, category, details: category === "other" ? reason : undefined });
    setReported(r.data?.message || r.error || "");
  };
  return (
    <article className="rt-review">
      <div className="rt-row">
        <div>
          <Stars value={review.overall_rating} />{" "}
          <strong style={{ color: "var(--navy)", fontSize: "0.875rem" }}>{review.display_name}</strong>
          {review.verified_tenancy ? (
            <span className="rt-pill rt-pill-success" style={{ marginLeft: "0.4rem" }} title="Tenancy confirmed by both sides and checked by SettleMate">
              ✓ Verified tenancy
            </span>
          ) : (
            <span className="rt-pill rt-pill-neutral" style={{ marginLeft: "0.4rem" }} title="Both the tenant and the owner/broker confirmed this tenancy on SettleMate">
              Tenancy confirmed by both sides
            </span>
          )}
        </div>
        <span className="rt-sub">
          Stayed {review.stayed.from}{review.stayed.to ? ` – ${review.stayed.to}` : " – present"}{review.edited ? " · edited" : ""}
        </span>
      </div>
      <p style={{ margin: 0, fontSize: "0.9rem", lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{review.body}</p>
      {(review.move_in_note || review.move_out_note) && (
        <p className="rt-muted">
          {review.move_in_note && <><strong>Move-in:</strong> {review.move_in_note} </>}
          {review.move_out_note && <><strong>Move-out:</strong> {review.move_out_note}</>}
        </p>
      )}
      <ReviewPhotoStrip photos={review.photos} />
      {cats.length > 0 && (
        <div className="rt-cat-grid">
          {cats.map(([k, v]) => (
            <div key={k} className="rt-cat"><span>{labels[k] || k}</span><Stars value={v} /></div>
          ))}
        </div>
      )}
      {review.response && (
        <div className="rt-response">
          <strong style={{ fontSize: "0.8rem" }}>Response from the {review.subject_type === "broker" ? "broker" : "owner"}:</strong> {review.response.body}
        </div>
      )}
      {reportable && (
        <div>
          {reported ? <span className="rt-sub">{reported}</span>
            : <button type="button" className="rt-btn rt-btn-link" style={{ fontSize: "0.75rem", color: "var(--text-subtle)" }} onClick={report}>Report review</button>}
        </div>
      )}
    </article>
  );
}

export function SummaryLine({ summary, subject }: { summary: ReviewSummary; subject: SubjectType }) {
  if (!summary.count) return <p className="rt-muted">No reviews yet.</p>;
  if (summary.overall === undefined) {
    // People never get a score: show only how many reviews there are
    return <p className="rt-muted">{summary.count} review{summary.count === 1 ? "" : "s"} from confirmed tenants</p>;
  }
  const labels = CATEGORY_LABELS[subject] || {};
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
      <div className="rt-summary">
        <span className="rt-summary-score">{summary.overall.toFixed(1)}</span>
        <Stars value={summary.overall} />
        <span className="rt-muted">from {summary.count} confirmed tenant{summary.count === 1 ? "" : "s"}</span>
      </div>
      {summary.categories && Object.keys(summary.categories).length > 0 && (
        <div className="rt-cat-grid">
          {Object.entries(summary.categories).map(([k, v]) => (
            <div key={k} className="rt-cat"><span>{labels[k] || k}</span><span className="rt-sub">{v.toFixed(1)} / 5</span></div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ReviewsPanel({ subjectType, subjectId }: { subjectType: SubjectType; subjectId: string }) {
  const [data, setData] = useState<{ summary: ReviewSummary; reviews: PublicReview[] } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setData(null);
    apiReviews(subjectType, subjectId).then((r) => (r.data ? setData(r.data) : setError(r.error || "Couldn't load reviews.")));
  }, [subjectType, subjectId]);
  if (error) return <p className="rt-muted">{error}</p>;
  if (!data) return <p className="rt-muted">Loading reviews…</p>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
      <SummaryLine summary={data.summary} subject={subjectType} />
      {data.reviews.map((r) => <ReviewCard key={r.id} review={r} />)}
      <p className="rt-sub">
        Only tenants whose tenancy was confirmed by both sides can review. Reviews are moderated but owners and brokers
        can't delete them — they can reply.
      </p>
    </div>
  );
}

// ---------- review form ----------
export function ReviewForm({
  tenancy,
  subjectType,
  onClose,
  onSaved,
}: {
  tenancy: TenancyData;
  subjectType: SubjectType;
  onClose: () => void;
  onSaved: () => void;
}) {
  const labels = CATEGORY_LABELS[subjectType];
  const [overall, setOverall] = useState<number | null>(null);
  const [cats, setCats] = useState<Record<string, number | null>>({});
  const [body, setBody] = useState("");
  const [moveIn, setMoveIn] = useState("");
  const [moveOut, setMoveOut] = useState("");
  const [showName, setShowName] = useState(false);
  const [photos, setPhotos] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const about =
    subjectType === "property" ? tenancy.property.title
      : subjectType === "locality" ? tenancy.property.locality || "the area"
      : tenancy.provider.name;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overall) return setError("Please give an overall rating.");
    if (body.trim().length < 30) return setError("Please write at least 30 characters about your experience.");
    setBusy(true);
    setError("");
    const r = await apiCreateReview({
      tenancy_id: tenancy.id,
      subject_type: subjectType,
      overall_rating: overall,
      category_ratings: Object.fromEntries(Object.entries(cats).filter(([, v]) => v)),
      body: body.trim(),
      move_in_note: subjectType === "property" ? moveIn.trim() || undefined : undefined,
      move_out_note: subjectType === "property" ? moveOut.trim() || undefined : undefined,
      display_name_mode: showName ? "first_name" : "anonymous",
    });
    if (!r.data) {
      setBusy(false);
      return setError(r.error || "Couldn't save your review.");
    }
    const photoErrors = photos.length ? await uploadReviewPhotos(r.data.id, photos) : [];
    setBusy(false);
    onSaved();
    if (photoErrors.length) {
      // The review itself is saved; photos can be retried from My Rental → My reviews
      window.alert(`Your review was saved, but some photos couldn't be added: ${photoErrors.join("; ")}. You can add them again from "My reviews".`);
    }
    onClose();
  };

  return (
    <Dialog title={`Review ${SUBJECT_LABELS[subjectType].toLowerCase()}: ${about}`} onClose={onClose}>
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
        <div className="rt-notice">
          Share what it was really like. Don&rsquo;t include phone numbers, addresses or other personal details. Reviews are
          anonymous unless you choose to show your first name. You can edit for 14 days.
        </div>
        <div className="rt-field">
          Overall rating *
          <StarInput value={overall} onChange={setOverall} label="Overall rating" />
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="rt-field" style={{ marginBottom: "0.35rem" }}>Details (optional)</legend>
          <div className="rt-cat-grid">
            {Object.entries(labels).map(([k, l]) => (
              <div key={k} className="rt-cat">
                <span>{l}</span>
                <StarInput value={cats[k] ?? null} onChange={(v) => setCats((c) => ({ ...c, [k]: v }))} label={l} />
              </div>
            ))}
          </div>
        </fieldset>
        <label className="rt-field">
          Your experience *
          <textarea className="rt-textarea" rows={5} value={body} onChange={(e) => setBody(e.target.value)} maxLength={3000} />
          <span className="rt-sub">{body.trim().length} / 3000 · at least 30 characters</span>
        </label>
        {subjectType === "property" && (
          <div className="rt-cat-grid">
            <label className="rt-field">Move-in experience (optional)
              <textarea className="rt-textarea" rows={2} value={moveIn} onChange={(e) => setMoveIn(e.target.value)} maxLength={1000} />
            </label>
            <label className="rt-field">Move-out experience (optional)
              <textarea className="rt-textarea" rows={2} value={moveOut} onChange={(e) => setMoveOut(e.target.value)} maxLength={1000} />
            </label>
          </div>
        )}
        <PhotoPicker files={photos} onChange={setPhotos} />
        <label className="rt-check">
          <input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} />
          Show my first name instead of &ldquo;Anonymous tenant&rdquo;
        </label>
        {error && <p role="alert" style={{ color: "#b91c1c", margin: 0, fontSize: "0.85rem" }}>{error}</p>}
        <div className="rt-actions" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="rt-btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="rt-btn rt-btn-primary" disabled={busy}>{busy ? "Saving…" : "Publish review"}</button>
        </div>
      </form>
    </Dialog>
  );
}

// ---------- tenancies ----------
export function TenancyCard({ t, onChange }: { t: TenancyData; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState<SubjectType | null>(null);

  const run = async (fn: () => Promise<{ error: string | null }>) => {
    setBusy(true);
    setError("");
    const r = await fn();
    setBusy(false);
    if (r.error) setError(r.error);
    else onChange();
  };

  const tenantNames = t.tenants.map((x) => `${x.name}${x.confirmed ? "" : " (not confirmed yet)"}`).join(", ");
  const otherSide = t.my_role === "provider" ? tenantNames : `${t.provider.name} (${t.provider.role})`;

  return (
    <div className="rt-card">
      <div className="rt-row">
        <div>
          <h3 className="rt-h3">{t.property.title}</h3>
          <p className="rt-muted">
            {t.property.locality || t.property.city || ""} · from {monthLabel(t.move_in_month)}
            {t.move_out_month ? ` to ${monthLabel(t.move_out_month)}` : ""}
          </p>
        </div>
        <div className="rt-actions">
          {t.admin_verified && <span className="rt-pill rt-pill-success">✓ Checked by SettleMate</span>}
          <Pill value={t.status} />
        </div>
      </div>
      <p className="rt-muted">{t.my_role === "provider" ? "Rented to" : "Rented from"}: <strong>{otherSide}</strong></p>
      {["active", "ended"].includes(t.status) && !t.admin_verified && (
        t.my_evidence ? (
          <p className="rt-sub">Your rent agreement ({t.my_evidence.filename || "file"}) is with SettleMate for checking.</p>
        ) : (
          <p className="rt-sub">
            Get this tenancy verified:{" "}
            <a className="rt-btn rt-btn-link" style={{ fontSize: "inherit" }}
              href={`${t.my_role === "provider" ? `/${t.provider.role}` : ""}/paperwork?tab=review`}>upload your signed rent agreement</a>
          </p>
        )
      )}

      {t.needs_my_confirmation && (
        <div className="rt-notice rt-warn">
          {t.my_role === "provider"
            ? "A tenant says they're renting this listing from you. Confirm only if that's true."
            : `${t.provider.name} says you're renting this flat from ${monthLabel(t.move_in_month)}. Confirm only if that's true.`}
        </div>
      )}
      {t.status === "proposed" && !t.needs_my_confirmation && (
        <p className="rt-sub">Waiting for the other side to confirm. It becomes active once both sides confirm.</p>
      )}
      {t.status === "disputed" && <p className="rt-sub">SettleMate is reviewing this tenancy record.</p>}

      {t.review && t.my_role === "tenant" && (t.status === "active" || t.status === "ended") && (
        <div style={{ borderTop: "1px solid var(--border-light)", paddingTop: "0.6rem" }}>
          {t.review.can_review ? (
            <div className="rt-actions">
              <span className="rt-sub">Review:</span>
              {t.review.subjects.map((s) =>
                s.review_id ? (
                  <span key={s.subject_type} className="rt-pill rt-pill-neutral">{SUBJECT_LABELS[s.subject_type]} ✓ reviewed</span>
                ) : (
                  <button key={s.subject_type} type="button" className="rt-btn" onClick={() => setReviewing(s.subject_type)}>
                    {SUBJECT_LABELS[s.subject_type]}
                  </button>
                )
              )}
            </div>
          ) : (
            <p className="rt-sub">{t.review.reason}</p>
          )}
        </div>
      )}

      {error && <p role="alert" style={{ color: "#b91c1c", margin: 0, fontSize: "0.85rem" }}>{error}</p>}
      <div className="rt-actions">
        {t.needs_my_confirmation && (
          <>
            <button className="rt-btn rt-btn-primary" disabled={busy} onClick={() => run(() => apiTenancyAction(t.id, "confirm"))}>Confirm</button>
            <button className="rt-btn rt-btn-danger" disabled={busy} onClick={() => run(() => apiTenancyAction(t.id, "decline"))}>That&rsquo;s not right</button>
          </>
        )}
        {t.status === "proposed" && t.proposed_by_me && !t.needs_my_confirmation && t.my_role === "provider" && (
          <button className="rt-btn" disabled={busy} onClick={() => run(() => apiTenancyAction(t.id, "decline"))}>Cancel request</button>
        )}
        {t.status === "active" && (
          <button className="rt-btn" disabled={busy} onClick={() => {
            const m = window.prompt("Move-out month (YYYY-MM)", currentMonth());
            if (m) run(() => apiEndTenancy(t.id, m.trim()));
          }}>Record move-out</button>
        )}
        {["proposed", "active", "ended"].includes(t.status) && !t.needs_my_confirmation && (
          <button className="rt-btn rt-btn-link" style={{ color: "var(--text-subtle)" }} disabled={busy} onClick={() => {
            const reason = window.prompt("What's wrong with this tenancy record? (at least 10 characters)");
            if (reason && reason.trim().length >= 10) run(() => apiDisputeTenancy(t.id, reason.trim()));
          }}>Report a problem</button>
        )}
      </div>

      {reviewing && <ReviewForm tenancy={t} subjectType={reviewing} onClose={() => setReviewing(null)} onSaved={onChange} />}
    </div>
  );
}

// ---------- provider: mark a listing as rented ----------
export function MarkRentedDialog({
  listing,
  candidates,
  onClose,
  onDone,
}: {
  listing: { id: string; title: string };
  candidates: { id: string; name: string }[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [month, setMonth] = useState(currentMonth());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (picked.length === 0) return setError("Choose who is renting this flat.");
    setBusy(true);
    setError("");
    const r = await apiProposeTenancy({ property_id: listing.id, move_in_month: month, tenant_ids: picked });
    setBusy(false);
    if (!r.data) return setError(r.error || "Couldn't save.");
    onDone();
    onClose();
  };

  return (
    <Dialog title={`Mark as rented: ${listing.title}`} onClose={onClose}>
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
        <p className="rt-muted">
          Each tenant gets a request to confirm. Once at least one confirms, the listing is marked Occupied and the
          tenancy is recorded. You can only choose relocators you&rsquo;re connected with.
        </p>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="rt-field" style={{ marginBottom: "0.35rem" }}>Who is renting? (up to 4 flatmates)</legend>
          {candidates.length === 0 ? (
            <p className="rt-sub">No connected relocators yet. Accept an enquiry first.</p>
          ) : candidates.map((c) => (
            <label key={c.id} className="rt-check">
              <input
                type="checkbox"
                checked={picked.includes(c.id)}
                disabled={!picked.includes(c.id) && picked.length >= 4}
                onChange={(e) => setPicked((p) => (e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id)))}
              />
              {c.name}
            </label>
          ))}
        </fieldset>
        <label className="rt-field" style={{ maxWidth: 220 }}>
          Move-in month
          <input className="rt-input" type="month" value={month} max={currentMonth(3)} onChange={(e) => setMonth(e.target.value)} required />
        </label>
        {error && <p role="alert" style={{ color: "#b91c1c", margin: 0, fontSize: "0.85rem" }}>{error}</p>}
        <div className="rt-actions" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="rt-btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="rt-btn rt-btn-primary" disabled={busy || candidates.length === 0}>{busy ? "Sending…" : "Send for confirmation"}</button>
        </div>
      </form>
    </Dialog>
  );
}

export { Dialog };
