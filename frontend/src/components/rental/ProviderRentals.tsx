"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiCreateReport } from "@/lib/api";
import { PublicReview, TenancyData, apiMyTenancies, apiRespond, apiReviewsAboutMe } from "@/lib/rental";
import { ReviewCard, TenancyCard } from "./RentalUI";
import "./rental.css";

type AboutMe = PublicReview & { about: string; my_response: { body: string; status: string } | null };

function FeedbackItem({ r, onChange }: { r: AboutMe; onChange: () => void }) {
  const [text, setText] = useState(r.my_response?.body || "");
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (text.trim().length < 10) return setMsg("Write at least 10 characters.");
    setBusy(true);
    const res = await apiRespond(r.id, text.trim(), Boolean(r.my_response));
    setBusy(false);
    if (res.error) return setMsg(res.error);
    setOpen(false);
    setMsg("");
    onChange();
  };

  const dispute = async () => {
    const details = window.prompt("Why is this review inaccurate? A SettleMate moderator will look at the evidence. (You can't delete reviews.)");
    if (!details) return;
    const res = await apiCreateReport({ target_type: "review", target_id: r.id, category: "dispute", details });
    setMsg(res.data?.message || res.error || "");
  };

  return (
    <div className="rt-card">
      <p className="rt-sub" style={{ margin: 0 }}>About: <strong>{r.about}</strong> · {r.subject_type} review</p>
      <ReviewCard review={{ ...r, response: null }} reportable={false} />
      {r.my_response && !open && (
        <div className="rt-response">
          <strong style={{ fontSize: "0.8rem" }}>Your public response{r.my_response.status === "hidden" ? " (hidden by moderators)" : ""}:</strong> {r.my_response.body}
        </div>
      )}
      {open && (
        <label className="rt-field">
          Your public response
          <textarea className="rt-textarea" rows={3} value={text} maxLength={1500} onChange={(e) => setText(e.target.value)} />
          <span className="rt-sub">Be factual and polite. Don&rsquo;t share the tenant&rsquo;s personal details.</span>
        </label>
      )}
      {msg && <p className="rt-sub" role="status">{msg}</p>}
      <div className="rt-actions">
        {open ? (
          <>
            <button className="rt-btn rt-btn-primary" disabled={busy} onClick={save}>{busy ? "Saving…" : "Publish response"}</button>
            <button className="rt-btn" onClick={() => setOpen(false)}>Cancel</button>
          </>
        ) : r.my_response?.status !== "hidden" ? (
          <button className="rt-btn" onClick={() => setOpen(true)}>{r.my_response ? "Edit response" : "Respond publicly"}</button>
        ) : null}
        <button className="rt-btn rt-btn-link" style={{ color: "var(--text-subtle)" }} onClick={dispute}>Dispute this review</button>
      </div>
    </div>
  );
}

export default function ProviderRentals({ basePath }: { basePath: "/owner" | "/broker" }) {
  const [tab, setTab] = useState<"tenancies" | "feedback">("tenancies");
  const [tenancies, setTenancies] = useState<TenancyData[] | null>(null);
  const [feedback, setFeedback] = useState<AboutMe[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    apiMyTenancies().then((r) => (r.data ? setTenancies(r.data) : setError(r.error || "")));
    apiReviewsAboutMe().then((r) => setFeedback(r.data || []));
  }, []);
  useEffect(load, [load]);

  const waiting = (tenancies || []).filter((t) => t.needs_my_confirmation).length;

  return (
    <div className="rt-wrap">
      <div className="rt-head">
        <span className="rt-eyebrow">Rentals</span>
        <h1 className="rt-title">Tenancies & feedback</h1>
        <p className="rt-lead">
          Record who rents your listings (both sides confirm), and read and respond to reviews from confirmed tenants.
          You can respond to or dispute a review, but you can&rsquo;t delete one.
        </p>
      </div>
      <div className="rt-tabs" role="tablist">
        <button className="rt-tab" role="tab" aria-selected={tab === "tenancies"} onClick={() => setTab("tenancies")}>
          Tenancies{waiting ? ` (${waiting} to confirm)` : ""}
        </button>
        <button className="rt-tab" role="tab" aria-selected={tab === "feedback"} onClick={() => setTab("feedback")}>
          Feedback{feedback?.length ? ` (${feedback.length})` : ""}
        </button>
      </div>
      {error && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}

      {tab === "tenancies" ? (
        tenancies === null ? <p className="rt-muted">Loading…</p>
          : tenancies.length === 0 ? (
            <div className="rt-empty">
              No tenancies yet. On a listing in your <Link href={`${basePath}/listings`}>Listings</Link>, choose
              &ldquo;Mark as rented&rdquo; and pick the relocator(s) renting it.
            </div>
          ) : tenancies.map((t) => <TenancyCard key={t.id} t={t} onChange={load} />)
      ) : feedback === null ? <p className="rt-muted">Loading…</p>
        : feedback.length === 0 ? <div className="rt-empty">No reviews yet. Tenants can review after moving out or 3 months into a tenancy.</div>
        : feedback.map((r) => <FeedbackItem key={r.id} r={r} onChange={load} />)}
    </div>
  );
}
