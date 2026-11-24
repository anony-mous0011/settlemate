"use client";

import React, { useState } from "react";
import { apiCreateReport, PublicVerification } from "@/lib/api";

const CATEGORIES = [
  { value: "fake_listing", label: "This listing looks fake" },
  { value: "wrong_details", label: "Photos, rent or details are wrong" },
  { value: "scam_or_fraud", label: "Asked for money before a visit / scam" },
  { value: "already_rented", label: "Already rented out" },
  { value: "other", label: "Something else" },
];

/** Verification labels for a listing: ONLY checks that actually passed are shown. */
export function TrustLabels({ verification }: { verification?: PublicVerification | null }) {
  const labels = verification?.labels || [];
  if (labels.length === 0) {
    return <span style={{ fontSize: "0.6875rem", color: "#777265" }}>Not yet reviewed by SettleMate</span>;
  }
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
      {labels.map((l) => (
        <span
          key={l}
          style={{
            fontSize: "0.6875rem", fontWeight: 600, padding: "0.15rem 0.45rem", borderRadius: 3,
            background: "var(--accent-soft, #e9f2ee)", color: "var(--accent, #2d6b59)", border: "1px solid #c7ddd4",
          }}
        >
          ✓ {l}
        </span>
      ))}
    </div>
  );
}

const overlay: React.CSSProperties = {
  position: "fixed", inset: 0, zIndex: 300, background: "rgba(13,22,40,0.5)", display: "flex",
  alignItems: "flex-start", justifyContent: "center", padding: "6vh 1rem", overflowY: "auto",
};
const panel: React.CSSProperties = { background: "#fff", borderRadius: 6, padding: "1.4rem", width: "100%", maxWidth: 520 };
const btn: React.CSSProperties = {
  padding: "0.5rem 1rem", borderRadius: 4, border: "1px solid var(--border, #e2ddd2)", background: "#fff",
  color: "var(--navy, #172541)", fontWeight: 600, fontSize: "0.85rem", cursor: "pointer",
};

export function VerificationDetails({ title, verification, onClose }: { title: string; verification?: PublicVerification | null; onClose: () => void }) {
  const checks = verification?.checks || [];
  return (
    <div style={overlay} role="dialog" aria-modal="true" aria-labelledby="vd-title" onClick={onClose}>
      <div style={panel} onClick={(e) => e.stopPropagation()}>
        <h2 id="vd-title" style={{ fontFamily: "var(--font-display)", fontSize: "1.25rem", color: "var(--navy)", margin: "0 0 0.25rem" }}>
          Verification details
        </h2>
        <p style={{ fontSize: "0.8125rem", color: "#555146", margin: "0 0 1rem" }}>{title}</p>
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {checks.map((c) => (
            <li key={c.type} style={{ padding: "0.7rem 0", borderBottom: "1px solid #ece8de" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                <strong style={{ fontSize: "0.875rem", color: "var(--navy)" }}>{c.label}</strong>
                <span style={{ fontSize: "0.75rem", fontWeight: 600, color: c.completed ? "var(--accent)" : "#777265" }}>
                  {c.completed ? "✓ Checked" : "Not checked"}
                </span>
              </div>
              <p style={{ fontSize: "0.78rem", color: "#555146", margin: "0.25rem 0 0", lineHeight: 1.5 }}>{c.explanation}</p>
            </li>
          ))}
        </ul>
        <p style={{ fontSize: "0.75rem", color: "#555146", background: "#f4f1ea", padding: "0.6rem 0.75rem", borderRadius: 4, margin: "1rem 0" }}>
          Checks are done manually by SettleMate reviewers. They are not a legal title search or a government record
          verification. Always visit in person and never pay before seeing the flat.
        </p>
        <div style={{ textAlign: "right" }}><button style={btn} onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}

export function ReportListingDialog({ propertyId, title, onClose }: { propertyId: string; title: string; onClose: () => void }) {
  const [category, setCategory] = useState(CATEGORIES[0].value);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await apiCreateReport({ target_type: "property", target_id: propertyId, category, details: details.trim() || undefined });
    setBusy(false);
    if (r.data) setDone(r.data.message);
    else setError(r.error || "Could not send the report.");
  };

  return (
    <div style={overlay} role="dialog" aria-modal="true" aria-labelledby="rl-title" onClick={onClose}>
      <form style={panel} onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2 id="rl-title" style={{ fontFamily: "var(--font-display)", fontSize: "1.25rem", color: "var(--navy)", margin: "0 0 0.25rem" }}>
          Report listing
        </h2>
        <p style={{ fontSize: "0.8125rem", color: "#555146", margin: "0 0 1rem" }}>{title}</p>
        {done ? (
          <>
            <p style={{ fontSize: "0.9rem", color: "var(--accent)" }}>{done}</p>
            <div style={{ textAlign: "right" }}><button type="button" style={btn} onClick={onClose}>Close</button></div>
          </>
        ) : (
          <>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend style={{ fontSize: "0.8125rem", fontWeight: 600, color: "var(--navy)", marginBottom: "0.4rem" }}>What&rsquo;s wrong?</legend>
              {CATEGORIES.map((c) => (
                <label key={c.value} style={{ display: "flex", gap: "0.5rem", alignItems: "center", fontSize: "0.85rem", padding: "0.25rem 0" }}>
                  <input type="radio" name="category" value={c.value} checked={category === c.value} onChange={() => setCategory(c.value)} />
                  {c.label}
                </label>
              ))}
            </fieldset>
            <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem", fontSize: "0.8125rem", fontWeight: 600, color: "var(--navy)", marginTop: "0.75rem" }}>
              Details (optional)
              <textarea rows={3} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)}
                style={{ padding: "0.55rem", border: "1px solid #e2ddd2", borderRadius: 4, font: "inherit", fontWeight: 400 }} />
            </label>
            {error && <p role="alert" style={{ color: "#b91c1c", fontSize: "0.8125rem" }}>{error}</p>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "1rem" }}>
              <button type="button" style={btn} onClick={onClose} disabled={busy}>Cancel</button>
              <button type="submit" style={{ ...btn, background: "#b91c1c", borderColor: "#b91c1c", color: "#fff" }} disabled={busy}>
                {busy ? "Sending…" : "Send report"}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
