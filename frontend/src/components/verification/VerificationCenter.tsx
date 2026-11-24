"use client";

import React, { useCallback, useEffect, useState } from "react";
import { getCurrentUser, UserSession } from "@/lib/auth";
import {
  apiVerificationOverview,
  apiStartIdentityVerification,
  apiStartPropertyVerification,
  apiUpdateVerificationDeclarations,
  apiUploadVerificationDocument,
  apiDeleteVerificationDocument,
  apiSubmitVerification,
  fetchPrivateDocument,
  fileToBase64,
  VerificationOverview,
  VerificationRequestData,
} from "@/lib/api";
import "./verification.css";

const STATUS: Record<string, { label: string; tone: string }> = {
  draft: { label: "Not submitted", tone: "neutral" },
  submitted: { label: "Submitted — in queue", tone: "info" },
  pending_review: { label: "Under review", tone: "info" },
  identity_checked: { label: "Under review — identity checked", tone: "info" },
  ownership_reviewed: { label: "Under review — ownership reviewed", tone: "info" },
  authority_reviewed: { label: "Under review — authority reviewed", tone: "info" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  more_info_required: { label: "More information needed", tone: "warn" },
  suspended: { label: "Suspended", tone: "danger" },
  unverified: { label: "Not verified", tone: "neutral" },
  verified: { label: "Verified", tone: "success" },
  passed: { label: "Done", tone: "success" },
  failed: { label: "Not accepted", tone: "danger" },
  not_started: { label: "Pending", tone: "neutral" },
  not_applicable: { label: "Not done", tone: "neutral" },
  pending: { label: "Awaiting review", tone: "neutral" },
  accepted: { label: "Accepted", tone: "success" },
};

const DOC_LABELS: Record<string, string> = {
  identity_proof: "Government ID (Aadhaar, PAN, passport, driving licence)",
  address_proof: "Address proof",
  student_id: "Student ID card or college admission letter (optional)",
  employment_proof: "Employment or offer letter (optional)",
  sale_deed: "Registered sale deed",
  conveyance_deed: "Conveyance deed",
  allotment_letter: "Allotment letter",
  possession_letter: "Possession letter",
  property_tax_record: "Property tax receipt / record",
  municipal_record: "Municipal record",
  owner_authorisation: "Owner's authorisation letter",
  power_of_attorney: "Power of attorney",
  management_agreement: "Property management agreement",
  owner_identity_proof: "Owner's ID (for authorisation)",
  other: "Other supporting document",
};

const MAX_BYTES = 5 * 1024 * 1024;

function Pill({ value }: { value: string }) {
  const s = STATUS[value] || { label: value, tone: "neutral" };
  return <span className={`vf-pill vf-pill-${s.tone}`}>{s.label}</span>;
}

function DocViewer({ docId, name, onClose }: { docId: string; name: string; onClose: () => void }) {
  const [st, setSt] = useState<{ url?: string; type?: string; error?: string }>({});
  useEffect(() => {
    let url: string | undefined;
    fetchPrivateDocument(`/verification/documents/${docId}`).then((r) => {
      if ("error" in r) setSt({ error: r.error });
      else { url = r.url; setSt(r); }
    });
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [docId]);
  return (
    <div className="vf-overlay" role="dialog" aria-modal="true" aria-label={name} onClick={onClose}>
      <div className="vf-viewer" onClick={(e) => e.stopPropagation()}>
        <div className="vf-viewer-head"><strong>{name}</strong><button className="vf-btn" onClick={onClose}>Close</button></div>
        <div className="vf-viewer-body">
          {st.error ? <p className="vf-muted">{st.error}</p> : !st.url ? <p className="vf-muted">Loading…</p>
            : st.type?.startsWith("image/") ? <img src={st.url} alt={name} style={{ maxWidth: "100%", maxHeight: "70vh" }} />
            : <iframe src={st.url} title={name} style={{ width: "100%", height: "70vh", border: 0 }} />}
        </div>
      </div>
    </div>
  );
}

/** Editor for one verification request (identity or a single listing). */
function RequestEditor({ req, onChange, role }: { req: VerificationRequestData; onChange: (r: VerificationRequestData) => void; role: string }) {
  const [fields, setFields] = useState({
    declared_full_name: req.declared_full_name || "",
    declared_owner_name: req.declared_owner_name || "",
    declared_address: req.declared_address || "",
    relationship_to_property: req.relationship_to_property || (role === "owner" ? "owner" : "authorised_agent"),
    applicant_notes: req.applicant_notes || "",
  });
  const [docType, setDocType] = useState(req.allowed_doc_types[0]);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [viewer, setViewer] = useState<{ id: string; name: string } | null>(null);
  const isIdentity = req.kind === "identity";
  const editable = req.can_edit;

  const run = async (label: string, fn: () => Promise<{ data: VerificationRequestData | null; error: string | null }>) => {
    setBusy(label);
    setError("");
    const r = await fn();
    setBusy("");
    if (r.error || !r.data) {
      setError(r.error || "Something went wrong.");
      return null;
    }
    onChange(r.data);
    return r.data;
  };

  const saveDeclarations = () =>
    run("save", () => apiUpdateVerificationDeclarations(req.id, isIdentity
      ? { declared_full_name: fields.declared_full_name.trim(), applicant_notes: fields.applicant_notes.trim() || null }
      : {
          declared_owner_name: fields.declared_owner_name.trim(),
          declared_address: fields.declared_address.trim(),
          relationship_to_property: fields.relationship_to_property,
          applicant_notes: fields.applicant_notes.trim() || null,
        }));

  const upload = async () => {
    if (!file) return setError("Choose a file to upload.");
    if (file.size > MAX_BYTES) return setError("That file is larger than 5 MB.");
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return setError("Only PDF, JPG and PNG files are accepted.");
    const b64 = await fileToBase64(file);
    const res = await run("upload", () => apiUploadVerificationDocument(req.id, docType, file.name, b64));
    if (res) setFile(null);
  };

  const submit = async () => {
    const saved = await saveDeclarations();
    if (saved) await run("submit", () => apiSubmitVerification(req.id));
  };

  const set = (k: keyof typeof fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setFields((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="vf-card-body">
      {req.status === "more_info_required" && req.info_requested && (
        <div className="vf-notice vf-warn"><strong>Our reviewer needs more information:</strong> {req.info_requested}</div>
      )}
      {req.status === "rejected" && req.decision_reason && (
        <div className="vf-notice vf-danger"><strong>Not approved:</strong> {req.decision_reason} You can update your documents and resubmit.</div>
      )}
      {req.status === "approved" && (
        <div className="vf-notice"><strong>Approved.</strong> {isIdentity ? "Your identity has been checked by a SettleMate reviewer." : "Relocators now see the checks that were completed for this listing."}</div>
      )}
      {!editable && req.status !== "approved" && (
        <div className="vf-notice">Your submission is with our reviewers. You&rsquo;ll be able to make changes again if they ask for more information.</div>
      )}

      <div>
        <h3 className="vf-h3">Checks</h3>
        <div className="vf-checks">
          {req.checks.map((c) => (
            <div key={c.check_type} className="vf-check">
              <div style={{ display: "flex", justifyContent: "space-between", gap: "0.4rem" }}>
                <strong style={{ fontSize: "0.8125rem", color: "var(--navy)" }}>{c.label}</strong>
                <Pill value={c.result} />
              </div>
              <span className="vf-sub">{c.required ? "Required" : "Optional — arranged by SettleMate"}</span>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="vf-h3">{isIdentity ? "Your details" : "Property details"}</h3>
        {isIdentity ? (
          <div className="vf-grid">
            <label className="vf-field">Full name exactly as on your ID
              <input className="vf-input" value={fields.declared_full_name} onChange={set("declared_full_name")} disabled={!editable} maxLength={255} />
            </label>
          </div>
        ) : (
          <div className="vf-grid">
            <label className="vf-field">Owner&rsquo;s full name (as on ownership documents)
              <input className="vf-input" value={fields.declared_owner_name} onChange={set("declared_owner_name")} disabled={!editable} maxLength={255} />
            </label>
            <label className="vf-field">Your relationship to the property
              <select className="vf-select" value={fields.relationship_to_property} onChange={set("relationship_to_property")} disabled={!editable}>
                <option value="owner">I am the owner</option>
                <option value="authorised_agent">Authorised agent / broker</option>
                <option value="property_manager">Property manager</option>
              </select>
            </label>
            <label className="vf-field" style={{ gridColumn: "1 / -1" }}>Full property address
              <textarea className="vf-textarea" rows={2} value={fields.declared_address} onChange={set("declared_address")} disabled={!editable} maxLength={1000} />
            </label>
          </div>
        )}
        <label className="vf-field" style={{ marginTop: "0.75rem" }}>Note for the reviewer (optional)
          <textarea className="vf-textarea" rows={2} value={fields.applicant_notes} onChange={set("applicant_notes")} disabled={!editable} maxLength={2000} />
        </label>
      </div>

      <div>
        <h3 className="vf-h3">Documents</h3>
        <p className="vf-muted" style={{ marginBottom: "0.5rem" }}>
          {isIdentity
            ? role === "relocator"
              ? "Upload a clear photo or scan of one government ID (you may cover your Aadhaar number except the last 4 digits). Optionally add a student ID / admission letter or an employment / offer letter. Owners often trust these when you enquire."
              : "Upload a clear photo or scan of one government ID. You may cover your Aadhaar number except the last 4 digits."
            : role === "broker"
              ? "Required: the owner's signed authorisation, power of attorney or management agreement for this property. Helpful: the owner's sale deed or property tax record."
              : "Upload a document showing you own this property, such as a registered sale deed, allotment/possession letter or property tax record."}
          {" "}Files are private: only you and SettleMate reviewers can open them.
        </p>
        {req.documents.length === 0 ? <p className="vf-sub">No documents uploaded yet.</p> : req.documents.map((d) => (
          <div className="vf-doc" key={d.id}>
            <div>
              <div style={{ fontWeight: 600, fontSize: "0.85rem", color: "var(--navy)" }}>{DOC_LABELS[d.doc_type] || d.doc_type}</div>
              <div className="vf-sub">{d.original_filename} · {(d.size_bytes / 1024).toFixed(0)} KB{req.round > 1 ? ` · round ${d.round}` : ""}</div>
              {d.reviewer_note && <div className="vf-sub" style={{ color: "#b91c1c" }}>Reviewer: {d.reviewer_note}</div>}
            </div>
            <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
              <Pill value={d.review_status} />
              <button className="vf-btn" onClick={() => setViewer({ id: d.id, name: d.original_filename })}>View</button>
              {editable && d.review_status === "pending" && d.round === req.round && (
                <button className="vf-btn vf-btn-danger" disabled={!!busy} onClick={() => run("delete", () => apiDeleteVerificationDocument(req.id, d.id))}>Remove</button>
              )}
            </div>
          </div>
        ))}
        {editable && (
          <div className="vf-upload" style={{ marginTop: "0.75rem" }}>
            <label className="vf-field">Document type
              <select className="vf-select" value={docType} onChange={(e) => setDocType(e.target.value)}>
                {req.allowed_doc_types.map((t) => <option key={t} value={t}>{DOC_LABELS[t] || t}</option>)}
              </select>
            </label>
            <label className="vf-field">File (PDF, JPG or PNG, max 5 MB)
              <input className="vf-input" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </label>
            <button className="vf-btn" disabled={!file || !!busy} onClick={upload}>{busy === "upload" ? "Uploading…" : "Upload"}</button>
          </div>
        )}
      </div>

      {error && <p role="alert" style={{ color: "#b91c1c", fontSize: "0.85rem", margin: 0 }}>{error}</p>}

      {editable && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
          <p className="vf-sub" style={{ maxWidth: 520 }}>
            Submitting documents does not guarantee approval. A SettleMate reviewer checks every submission manually and may ask for more information.
          </p>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button className="vf-btn" disabled={!!busy} onClick={saveDeclarations}>{busy === "save" ? "Saving…" : "Save draft"}</button>
            <button className="vf-btn vf-btn-primary" disabled={!!busy} onClick={submit}>
              {busy === "submit" ? "Submitting…" : req.status === "draft" ? "Submit for review" : "Resubmit for review"}
            </button>
          </div>
        </div>
      )}

      {viewer && <DocViewer docId={viewer.id} name={viewer.name} onClose={() => setViewer(null)} />}
    </div>
  );
}

export default function VerificationCenter() {
  const [user, setUser] = useState<UserSession | null>(null);
  const [overview, setOverview] = useState<VerificationOverview | null>(null);
  const [identityReq, setIdentityReq] = useState<VerificationRequestData | null>(null);
  const [openListing, setOpenListing] = useState<string | null>(null);
  const [listingReq, setListingReq] = useState<VerificationRequestData | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const r = await apiVerificationOverview();
    if (r.data) {
      setOverview(r.data);
      setIdentityReq(r.data.identity || null);
    } else setError(r.error || "Could not load verification status.");
  }, []);

  useEffect(() => {
    setUser(getCurrentUser());
    load();
  }, [load]);

  const startIdentity = async () => {
    const r = await apiStartIdentityVerification();
    if (r.data) setIdentityReq(r.data);
    else setError(r.error || "Could not start verification.");
  };

  const openProperty = async (propertyId: string) => {
    if (openListing === propertyId) {
      setOpenListing(null);
      return;
    }
    const r = await apiStartPropertyVerification(propertyId);
    if (r.data) {
      setListingReq(r.data);
      setOpenListing(propertyId);
    } else setError(r.error || "Could not open verification for this listing.");
  };

  if (!user) return null;
  const isProvider = user.role === "owner" || user.role === "broker";

  return (
    <div className="vf-wrap">
      <div className="vf-head">
        <span className="vf-eyebrow">Trust & verification</span>
        <h1 className="vf-title">Verification</h1>
        <p className="vf-lead">
          {isProvider
            ? "Verify your identity once, then verify each listing. Relocators only see the checks a SettleMate reviewer actually completed."
            : "Verify your identity so owners, brokers and flatmates know you are who you say you are."}
        </p>
      </div>

      <div className="vf-notice">
        Our team reviews documents manually. We don&rsquo;t run government database checks or legal title searches, and
        we&rsquo;ll never show your documents to other users.
      </div>
      {error && <p role="alert" style={{ color: "#b91c1c", margin: 0 }}>{error}</p>}

      {/* Identity */}
      <section className="vf-card">
        <div className="vf-card-head">
          <div>
            <h2 className="vf-h2">Identity verification</h2>
            <p className="vf-muted">Upload a government ID. A reviewer compares it with your account name.</p>
          </div>
          <Pill value={identityReq?.status || overview?.identity_status || "unverified"} />
        </div>
        {identityReq ? (
          <RequestEditor req={identityReq} role={user.role} onChange={(r) => { setIdentityReq(r); load(); }} />
        ) : (
          <div className="vf-card-body">
            <button className="vf-btn vf-btn-primary" style={{ alignSelf: "flex-start" }} onClick={startIdentity}>Start identity verification</button>
          </div>
        )}
      </section>

      {/* Listings (owners & brokers) */}
      {isProvider && (
        <section className="vf-card">
          <div className="vf-card-head">
            <div>
              <h2 className="vf-h2">Listing verification</h2>
              <p className="vf-muted">
                {user.role === "broker"
                  ? "For each listing, show that the owner authorised you to advertise it."
                  : "For each listing, show that you own the property."}
              </p>
            </div>
          </div>
          {!overview ? <div className="vf-card-body"><p className="vf-muted">Loading…</p></div>
            : overview.properties.length === 0 ? (
              <div className="vf-card-body"><p className="vf-muted">You have no listings yet. Add one from your dashboard first.</p></div>
            ) : overview.properties.map((p) => (
              <div key={p.property_id}>
                <div className="vf-list-row">
                  <div>
                    <div style={{ fontWeight: 600, color: "var(--navy)" }}>{p.title}</div>
                    <div className="vf-sub">{p.location}{p.moderation_status === "suspended" ? " · Suspended by SettleMate" : ""}</div>
                  </div>
                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                    <Pill value={p.verification_status} />
                    <button className="vf-btn" onClick={() => openProperty(p.property_id)} aria-expanded={openListing === p.property_id}>
                      {openListing === p.property_id ? "Close" : p.verification_status === "draft" ? "Verify listing" : "View"}
                    </button>
                  </div>
                </div>
                {openListing === p.property_id && listingReq && (
                  <div style={{ borderBottom: "1px solid var(--border-light)", background: "#fdfcf9" }}>
                    <RequestEditor key={listingReq.id} req={listingReq} role={user.role} onChange={(r) => { setListingReq(r); load(); }} />
                  </div>
                )}
              </div>
            ))}
        </section>
      )}
    </div>
  );
}
