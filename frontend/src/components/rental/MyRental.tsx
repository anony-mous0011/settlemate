"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AuthorReview, MAX_REVIEW_PHOTOS, SUBJECT_LABELS, TenancyData, apiDeleteReviewPhoto, apiMyReviews, apiMyTenancies, apiWithdrawReview } from "@/lib/rental";
import { Pill, PrivateReviewPhoto, Stars, TenancyCard, uploadReviewPhotos } from "./RentalUI";
import "./rental.css";

const PHOTO_STATUS: Record<string, string> = { pending: "Waiting for check", approved: "Shown publicly", rejected: "Not approved" };

/** The author's own photos with their moderation status; add/remove while the review is editable. */
function MyReviewPhotos({ review, onChange }: { review: AuthorReview; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const live = review.photos.filter((p) => p.status !== "rejected").length;
  const add = async (list: FileList | null) => {
    if (!list || !list.length) return;
    setBusy(true);
    setError("");
    const errs = await uploadReviewPhotos(review.id, Array.from(list).slice(0, MAX_REVIEW_PHOTOS - live));
    setBusy(false);
    if (errs.length) setError(errs.join(" · "));
    onChange();
  };
  const remove = async (pid: string) => {
    if (!window.confirm("Delete this photo?")) return;
    const r = await apiDeleteReviewPhoto(review.id, pid);
    if (r.error) setError(r.error);
    onChange();
  };
  if (!review.photos.length && !review.can_edit) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
      <div className="rt-photos">
        {review.photos.map((p, i) => (
          <span key={p.id} className="rt-photo-wrap">
            <PrivateReviewPhoto id={p.id} alt={`Your photo ${i + 1}`} />
            <span className="rt-sub">{PHOTO_STATUS[p.status] || p.status}</span>
            {review.can_edit && (
              <button type="button" className="rt-btn rt-btn-link" style={{ fontSize: "0.72rem" }} onClick={() => remove(p.id)}>Delete</button>
            )}
          </span>
        ))}
        {review.can_edit && live < MAX_REVIEW_PHOTOS && (
          <label className="rt-btn" style={{ cursor: busy ? "wait" : "pointer" }}>
            {busy ? "Uploading…" : "+ Add photo"}
            <input type="file" accept="image/jpeg,image/png" multiple hidden disabled={busy}
              onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          </label>
        )}
      </div>
      {error && <span className="rt-sub" style={{ color: "#b91c1c" }}>{error}</span>}
    </div>
  );
}

/** Relocator view: my tenancies (confirm, move out, review) and my reviews. */
export default function MyRental() {
  const [tab, setTab] = useState<"tenancies" | "reviews">("tenancies");
  const [tenancies, setTenancies] = useState<TenancyData[] | null>(null);
  const [reviews, setReviews] = useState<AuthorReview[] | null>(null);

  const load = useCallback(() => {
    apiMyTenancies().then((r) => setTenancies(r.data || []));
    apiMyReviews().then((r) => setReviews(r.data || []));
  }, []);
  useEffect(load, [load]);

  const waiting = (tenancies || []).filter((t) => t.needs_my_confirmation).length;

  const withdraw = async (id: string) => {
    if (!window.confirm("Withdraw this review? It will no longer be shown.")) return;
    await apiWithdrawReview(id);
    load();
  };

  return (
    <div className="rt-wrap">
      <div className="rt-head">
        <span className="rt-eyebrow">My rental</span>
        <h1 className="rt-title">Your tenancy & reviews</h1>
        <p className="rt-lead">
          When you rent a flat found on SettleMate, you and the owner or broker both confirm it here. After you move
          out (or after 3 months) you can review the flat, the area and the owner or broker. Reviews are anonymous by default.
        </p>
      </div>
      <div className="rt-tabs" role="tablist">
        <button className="rt-tab" role="tab" aria-selected={tab === "tenancies"} onClick={() => setTab("tenancies")}>
          Tenancies{waiting ? ` (${waiting} to confirm)` : ""}
        </button>
        <button className="rt-tab" role="tab" aria-selected={tab === "reviews"} onClick={() => setTab("reviews")}>
          My reviews{reviews?.length ? ` (${reviews.length})` : ""}
        </button>
      </div>

      {tab === "tenancies" ? (
        tenancies === null ? <p className="rt-muted">Loading…</p>
          : tenancies.length === 0 ? (
            <div className="rt-empty">
              No tenancies yet. Renting a flat you found on <Link href="/places">Places</Link>? Use &ldquo;I rent this
              flat&rdquo; on its card (once you&rsquo;re connected with the owner/broker), or ask them to mark it as rented to you.
            </div>
          ) : tenancies.map((t) => <TenancyCard key={t.id} t={t} onChange={load} />)
      ) : reviews === null ? <p className="rt-muted">Loading…</p>
        : reviews.length === 0 ? <div className="rt-empty">You haven&rsquo;t written any reviews yet.</div>
        : reviews.map((r) => (
          <div key={r.id} className="rt-card">
            <div className="rt-row">
              <div>
                <strong style={{ color: "var(--navy)" }}>{SUBJECT_LABELS[r.subject_type]}</strong>{" "}
                <Stars value={r.overall_rating} />
              </div>
              <Pill value={r.status} />
            </div>
            {r.status === "pending" && r.hold_reason && (
              <p className="rt-sub">Waiting for a moderator: {r.hold_reason.toLowerCase()}.</p>
            )}
            <p style={{ margin: 0, fontSize: "0.9rem", whiteSpace: "pre-wrap" }}>{r.body}</p>
            <MyReviewPhotos review={r} onChange={load} />
            {r.response && <div className="rt-response"><strong style={{ fontSize: "0.8rem" }}>Response:</strong> {r.response.body}</div>}
            <div className="rt-actions">
              <span className="rt-sub">Shown as &ldquo;{r.display_name}&rdquo;{r.can_edit ? " · editable until " + new Date(r.edit_deadline).toLocaleDateString("en-IN") : ""}</span>
              <button className="rt-btn rt-btn-danger" onClick={() => withdraw(r.id)}>Withdraw</button>
            </div>
          </div>
        ))}
    </div>
  );
}
