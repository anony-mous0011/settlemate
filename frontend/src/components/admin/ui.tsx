"use client";

import React, { useEffect, useState } from "react";
import { fetchPrivateDocument } from "@/lib/api";

// ---------- vocabulary ----------
export const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  submitted: "Submitted",
  pending_review: "Pending review",
  identity_checked: "Identity checked",
  ownership_reviewed: "Ownership reviewed",
  authority_reviewed: "Authority reviewed",
  approved: "Approved",
  rejected: "Rejected",
  more_info_required: "More info required",
  suspended: "Suspended",
  visible: "Visible",
  active: "Active",
  unverified: "Unverified",
  verified: "Verified",
  open: "Open",
  reviewing: "Reviewing",
  resolved: "Resolved",
  dismissed: "Dismissed",
  not_started: "Not started",
  passed: "Passed",
  failed: "Failed",
  not_applicable: "Not applicable",
  pending: "Pending",
  accepted: "Accepted",
  outdated: "Outdated",
  retired: "Retired",
  published: "Published",
  hidden: "Hidden",
  removed: "Removed",
};

export const DOC_TYPE_LABELS: Record<string, string> = {
  identity_proof: "Government ID",
  address_proof: "Address proof",
  student_id: "Student ID / admission letter",
  employment_proof: "Employment / offer letter",
  sale_deed: "Sale deed",
  conveyance_deed: "Conveyance deed",
  allotment_letter: "Allotment letter",
  possession_letter: "Possession letter",
  property_tax_record: "Property tax record",
  municipal_record: "Municipal record",
  owner_authorisation: "Owner authorisation",
  power_of_attorney: "Power of attorney",
  management_agreement: "Management agreement",
  owner_identity_proof: "Owner's ID",
  other: "Other",
};

export const REPORT_CATEGORY_LABELS: Record<string, string> = {
  fake_listing: "Fake listing",
  wrong_details: "Wrong details",
  scam_or_fraud: "Scam or fraud",
  already_rented: "Already rented",
  harassment: "Harassment",
  fake_review: "Fake review",
  personal_info: "Personal info in review",
  abusive: "Abusive content",
  dispute: "Dispute by owner/broker",
  other: "Other",
};

type Tone = "neutral" | "info" | "success" | "warn" | "danger";
const TONE: Record<string, Tone> = {
  approved: "success", verified: "success", passed: "success", accepted: "success", resolved: "success", active: "success", visible: "success",
  identity_checked: "info", ownership_reviewed: "info", authority_reviewed: "info", pending_review: "info", reviewing: "info", submitted: "info",
  more_info_required: "warn", pending: "warn", open: "warn", not_started: "neutral",
  rejected: "danger", failed: "danger", suspended: "danger", outdated: "warn", retired: "neutral", draft: "neutral",
};

export function StatusPill({ value }: { value: string }) {
  const tone = TONE[value] || "neutral";
  return <span className={`adm-pill adm-pill-${tone}`}>{STATUS_LABELS[value] || value}</span>;
}

export function fmtDate(v?: string | null, withTime = false) {
  if (!v) return "—";
  const iso = /[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : `${v}Z`;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return v;
  return d.toLocaleString("en-IN", withTime
    ? { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
    : { day: "numeric", month: "short", year: "numeric" });
}

export function waitingSince(v?: string | null) {
  if (!v) return "—";
  const iso = /[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : `${v}Z`;
  const ms = Date.now() - new Date(iso).getTime();
  const h = Math.floor(ms / 3600000);
  if (h < 1) return "< 1 hour";
  if (h < 48) return `${h} h`;
  return `${Math.floor(h / 24)} days`;
}

export function fmtBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

// ---------- reason dialog (mandatory reasons for decisions) ----------
export function ReasonDialog({
  title,
  description,
  confirmLabel,
  danger,
  optional,
  onConfirm,
  onClose,
}: {
  title: string;
  description?: string;
  confirmLabel: string;
  danger?: boolean;
  optional?: boolean;
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!optional && reason.trim().length < 3) {
      setError("Please give a reason (at least 3 characters). It's recorded in the audit log.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (err: any) {
      setError(err?.message || "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adm-overlay" role="dialog" aria-modal="true" aria-labelledby="adm-dialog-title" onClick={onClose}>
      <form className="adm-dialog" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <h2 id="adm-dialog-title" className="adm-dialog-title">{title}</h2>
        {description && <p className="adm-muted">{description}</p>}
        <label className="adm-label" htmlFor="adm-reason">
          {optional ? "Note (optional)" : "Reason (required, recorded in the audit log)"}
        </label>
        <textarea id="adm-reason" className="adm-textarea" rows={4} value={reason} maxLength={2000}
          onChange={(e) => setReason(e.target.value)} autoFocus />
        {error && <p className="adm-error" role="alert">{error}</p>}
        <div className="adm-dialog-actions">
          <button type="button" className="adm-btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className={`adm-btn ${danger ? "adm-btn-danger" : "adm-btn-primary"}`} disabled={busy}>
            {busy ? "Saving..." : confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------- secure document viewer ----------
export function DocumentViewer({
  path,
  filename,
  onClose,
}: {
  path: string; // API path, e.g. /admin/documents/{id}
  filename: string;
  onClose: () => void;
}) {
  const [state, setState] = useState<{ url?: string; type?: string; error?: string }>({});

  useEffect(() => {
    let url: string | undefined;
    fetchPrivateDocument(path).then((res) => {
      if ("error" in res) setState({ error: res.error });
      else {
        url = res.url;
        setState(res);
      }
    });
    // Revoke the temporary blob URL so the document doesn't linger in memory
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);

  return (
    <div className="adm-overlay" role="dialog" aria-modal="true" aria-label={`Document ${filename}`} onClick={onClose}>
      <div className="adm-viewer" onClick={(e) => e.stopPropagation()}>
        <div className="adm-viewer-head">
          <strong>{filename}</strong>
          <span className="adm-muted" style={{ fontSize: "0.75rem" }}>Confidential — do not download or share</span>
          <button type="button" className="adm-btn" onClick={onClose}>Close</button>
        </div>
        <div className="adm-viewer-body">
          {state.error ? (
            <p className="adm-error">{state.error}</p>
          ) : !state.url ? (
            <p className="adm-muted">Loading document…</p>
          ) : state.type?.startsWith("image/") ? (
            <img src={state.url} alt={filename} style={{ maxWidth: "100%", maxHeight: "75vh", objectFit: "contain" }} />
          ) : (
            <iframe src={state.url} title={filename} style={{ width: "100%", height: "75vh", border: 0 }} />
          )}
        </div>
      </div>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="adm-empty">{children}</div>;
}
