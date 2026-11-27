"use client";

import React, { useState } from "react";
import { ReviewSummary, apiProposeTenancy, currentMonth } from "@/lib/rental";
import { Dialog, ReviewsPanel, Stars } from "./RentalUI";
import "./rental.css";

interface Props {
  propertyId: string;
  title: string;
  ownerId?: string;
  ownerType?: string;
  summary?: ReviewSummary;
  /** true when the viewer has an accepted connection with this listing's owner/broker */
  connected: boolean;
  /** viewer is a relocator (only relocators can record a tenancy) */
  canRecordTenancy: boolean;
}

/** Rating summary, reviews window and "I rent this flat" for a Places card. */
export default function PlaceReviewExtras({ propertyId, title, ownerId, ownerType, summary, connected, canRecordTenancy }: Props) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"property" | "provider">("property");
  const [renting, setRenting] = useState(false);
  const [month, setMonth] = useState(currentMonth());
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const providerSubject = ownerType === "Verified Broker" ? "broker" : "owner";

  const record = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await apiProposeTenancy({ property_id: propertyId, move_in_month: month });
    setBusy(false);
    if (r.error) return setMsg(r.error);
    setMsg("Sent! The owner/broker needs to confirm. Track it under My Rental.");
  };

  return (
    <div style={{ display: "flex", alignItems: "center", gap: "0.7rem", flexWrap: "wrap", fontSize: "0.75rem" }}>
      {summary && summary.count > 0 && summary.overall !== undefined ? (
        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem" }}>
          <Stars value={summary.overall} /> <strong>{summary.overall.toFixed(1)}</strong>
          <span style={{ color: "#777265" }}>({summary.count})</span>
        </span>
      ) : (
        <span style={{ color: "#777265" }}>No tenant reviews yet</span>
      )}
      <button type="button" onClick={() => setOpen(true)}
        style={{ background: "none", border: "none", padding: 0, fontSize: "0.72rem", color: "var(--navy, #172541)", textDecoration: "underline", cursor: "pointer" }}>
        Reviews
      </button>
      {connected && canRecordTenancy && (
        <button type="button" onClick={() => { setRenting(true); setMsg(""); }}
          style={{ background: "none", border: "none", padding: 0, fontSize: "0.72rem", color: "var(--accent, #2d6b59)", textDecoration: "underline", cursor: "pointer" }}>
          I rent this flat
        </button>
      )}

      {open && (
        <Dialog title={`Reviews · ${title}`} onClose={() => setOpen(false)}>
          <div className="rt-tabs" role="tablist">
            <button className="rt-tab" role="tab" aria-selected={tab === "property"} onClick={() => setTab("property")}>The flat</button>
            {ownerId && (
              <button className="rt-tab" role="tab" aria-selected={tab === "provider"} onClick={() => setTab("provider")}>
                The {providerSubject}
              </button>
            )}
          </div>
          {tab === "property" ? (
            <ReviewsPanel subjectType="property" subjectId={propertyId} />
          ) : ownerId ? (
            <ReviewsPanel subjectType={providerSubject} subjectId={ownerId} />
          ) : null}
        </Dialog>
      )}

      {renting && (
        <Dialog title="Record your tenancy" onClose={() => setRenting(false)}>
          <form onSubmit={record} style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
            <p className="rt-muted">
              Tell SettleMate you rent <strong>{title}</strong>. The {providerSubject} confirms it, then it appears under
              My Rental. Only confirmed tenancies can leave reviews.
            </p>
            <label className="rt-field" style={{ maxWidth: 220 }}>
              Move-in month
              <input className="rt-input" type="month" value={month} max={currentMonth(3)} onChange={(e) => setMonth(e.target.value)} required />
            </label>
            {msg && <p role="status" className="rt-notice" style={{ margin: 0 }}>{msg}</p>}
            <div className="rt-actions" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="rt-btn" onClick={() => setRenting(false)}>Close</button>
              {!msg.startsWith("Sent") && (
                <button type="submit" className="rt-btn rt-btn-primary" disabled={busy}>{busy ? "Sending…" : "Send for confirmation"}</button>
              )}
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
