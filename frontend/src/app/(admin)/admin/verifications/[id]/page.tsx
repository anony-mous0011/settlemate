"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { adminGet, adminPost, adminPut } from "@/lib/api";
import {
  StatusPill,
  DocumentViewer,
  ReasonDialog,
  DOC_TYPE_LABELS,
  fmtDate,
  fmtBytes,
  Empty,
} from "@/components/admin/ui";

type Dialog =
  | { kind: "check"; checkType: string; label: string; result: string }
  | { kind: "doc-reject"; docId: string; name: string }
  | { kind: "approve" }
  | { kind: "reject" }
  | { kind: "info" }
  | null;

const RELATIONSHIP: Record<string, string> = {
  owner: "Owner",
  authorised_agent: "Authorised agent / broker",
  property_manager: "Property manager",
};

function same(a?: string | null, b?: string | null) {
  if (!a || !b) return null;
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function MatchTag({ ok }: { ok: boolean | null }) {
  if (ok === null) return <span className="adm-sub">—</span>;
  return ok ? <span className="adm-pill adm-pill-success">Matches</span> : <span className="adm-pill adm-pill-warn">Differs — check</span>;
}

export default function ReviewPage() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState("");
  const [viewer, setViewer] = useState<{ id: string; name: string } | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await adminGet<any>(`/verifications/${id}`);
    if (r.data) setD(r.data);
    setError(r.error || "");
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Every action returns the refreshed request; errors surface the backend's message
  const act = async (fn: () => Promise<{ data: any; error: string | null }>) => {
    const r = await fn();
    if (r.error) throw new Error(r.error);
    setD(r.data);
  };

  if (error && !d) return <p className="adm-error">{error}</p>;
  if (!d) return <Empty>Loading request…</Empty>;

  const reviewable = ["submitted", "pending_review", "identity_checked", "ownership_reviewed", "authority_reviewed"].includes(d.status);
  const a = d.applicant || {};
  const prof = a.provider_profile || {};
  const rounds = Array.from(new Set<number>(d.documents.map((x: any) => x.round))).sort((x, y) => y - x);

  return (
    <>
      <div className="adm-page-head">
        <div>
          <Link href="/admin/verifications" className="adm-sub">← Verification requests</Link>
          <h1 className="adm-h1">
            {d.kind === "identity" ? `Identity: ${a.name}` : d.property_title}
          </h1>
          <p className="adm-muted">
            {d.kind === "identity" ? "Individual identity verification" : `Property verification by ${a.role === "broker" ? "broker" : "owner"} ${a.name}`}
            {" · "}Round {d.round} · Submitted {fmtDate(d.submitted_at, true)}
          </p>
        </div>
        <StatusPill value={d.status} />
      </div>

      {d.status === "more_info_required" && d.info_requested && (
        <div className="adm-notice"><strong>Waiting for applicant:</strong> {d.info_requested}</div>
      )}
      {d.decision_reason && ["approved", "rejected"].includes(d.status) && (
        <div className="adm-notice"><strong>Decision note:</strong> {d.decision_reason}</div>
      )}

      <div className="adm-review">
        {/* ---------- evidence ---------- */}
        <div>
          <section className="adm-panel">
            <div className="adm-panel-head"><h2 className="adm-h2" style={{ margin: 0 }}>Applicant</h2>
              <Link className="adm-btn" href={`/admin/users?focus=${a.id}`}>Account →</Link></div>
            <div className="adm-panel-body">
              <dl className="adm-kv">
                <dt>Name on account</dt><dd>{a.name}</dd>
                <dt>Email</dt><dd>{a.email}</dd>
                <dt>Phone</dt><dd>{a.phone || "—"}</dd>
                <dt>Role</dt><dd style={{ textTransform: "capitalize" }}>{a.role}</dd>
                <dt>Account</dt><dd><StatusPill value={a.status} /></dd>
                <dt>Identity</dt><dd><StatusPill value={a.identity_status} /></dd>
                {a.role === "broker" && (
                  <>
                    <dt>Agency</dt><dd>{prof.agencyName || "—"}</dd>
                    <dt>RERA number</dt><dd>{prof.reraNumber || "Not provided"}</dd>
                  </>
                )}
                <dt>Joined</dt><dd>{fmtDate(a.created_at)}</dd>
              </dl>
            </div>
          </section>

          {d.property && (
            <section className="adm-panel">
              <div className="adm-panel-head"><h2 className="adm-h2" style={{ margin: 0 }}>Listing</h2>
                <Link className="adm-btn" href={`/admin/properties?focus=${d.property.id}`}>Listing record →</Link></div>
              <div className="adm-panel-body">
                {d.property.photos?.length > 0 && (
                  <div className="adm-photos">
                    {d.property.photos.slice(0, 4).map((p: string, i: number) => <img key={i} src={p} alt={`Listing photo ${i + 1}`} />)}
                  </div>
                )}
                <dl className="adm-kv">
                  <dt>Title</dt><dd>{d.property.title}</dd>
                  <dt>Address on listing</dt><dd>{d.property.location}, {d.property.city}</dd>
                  <dt>Type</dt><dd>{d.property.property_type}</dd>
                  <dt>Rent / deposit</dt><dd>₹{d.property.price_per_month?.toLocaleString("en-IN")} / ₹{d.property.deposit?.toLocaleString("en-IN")}</dd>
                  <dt>Listed as</dt><dd>{d.property.owner_type}</dd>
                  <dt>Moderation</dt><dd><StatusPill value={d.property.moderation_status} /></dd>
                </dl>
              </div>
            </section>
          )}

          <section className="adm-panel">
            <div className="adm-panel-head"><h2 className="adm-h2" style={{ margin: 0 }}>Declared vs. records</h2></div>
            <div className="adm-table-wrap">
              <table className="adm-table adm-compare">
                <tbody>
                  {d.kind === "identity" ? (
                    <tr><td>Full name on ID (declared)</td><td>{d.declared_full_name || "—"}</td><td><MatchTag ok={same(d.declared_full_name, a.name)} /></td></tr>
                  ) : (
                    <>
                      <tr><td>Relationship to property</td><td>{RELATIONSHIP[d.relationship_to_property] || "—"}</td><td /></tr>
                      <tr>
                        <td>Owner name (declared)</td><td>{d.declared_owner_name || "—"}</td>
                        <td>
                          {a.role === "owner" ? <MatchTag ok={same(d.declared_owner_name, a.name)} />
                            : <span className="adm-sub">Broker: owner should differ — verify authorisation</span>}
                        </td>
                      </tr>
                      <tr><td>Property address (declared)</td><td>{d.declared_address || "—"}</td>
                        <td><MatchTag ok={d.declared_address && d.property ? d.declared_address.toLowerCase().includes(d.property.location.toLowerCase().split(",")[0]) : null} /></td></tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>
            <div className="adm-panel-body" style={{ paddingTop: 0 }}>
              <p className="adm-sub" style={{ marginTop: "0.75rem" }}>
                Compare these with the names and addresses printed on the documents below. The tags only compare text and
                don&rsquo;t replace your judgement.
              </p>
              {d.applicant_notes && <p className="adm-muted" style={{ marginTop: "0.5rem" }}><strong>Applicant note:</strong> {d.applicant_notes}</p>}
            </div>
          </section>

          <section className="adm-panel">
            <div className="adm-panel-head"><h2 className="adm-h2" style={{ margin: 0 }}>Documents ({d.documents.length})</h2></div>
            <div className="adm-panel-body">
              {d.documents.length === 0 && <Empty>No documents uploaded.</Empty>}
              {rounds.map((round) => (
                <div key={round}>
                  <div className="adm-sub" style={{ fontWeight: 600, marginTop: "0.25rem" }}>
                    Round {round}{round === d.round ? " (current)" : ""}
                  </div>
                  {d.documents.filter((doc: any) => doc.round === round).map((doc: any) => (
                    <div className="adm-doc" key={doc.id}>
                      <div>
                        <div className="adm-strong">{DOC_TYPE_LABELS[doc.doc_type] || doc.doc_type}</div>
                        <div className="adm-sub">
                          {doc.original_filename} · {doc.mime_type.replace("application/", "").replace("image/", "").toUpperCase()} · {fmtBytes(doc.size_bytes)} · {fmtDate(doc.uploaded_at, true)}
                        </div>
                        <div className="adm-sub" title={doc.sha256}>SHA-256 {doc.sha256.slice(0, 16)}…</div>
                        {doc.reviewer_note && <div className="adm-sub">Note: {doc.reviewer_note}</div>}
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem", alignItems: "flex-end" }}>
                        <StatusPill value={doc.review_status} />
                        <div style={{ display: "flex", gap: "0.3rem" }}>
                          <button className="adm-btn" onClick={() => setViewer({ id: doc.id, name: doc.original_filename })}>View</button>
                          <button className="adm-btn" disabled={busy || doc.review_status === "accepted"}
                            onClick={async () => {
                              setBusy(true);
                              try { await act(() => adminPut(`/verifications/${d.id}/documents/${doc.id}`, { review_status: "accepted" })); }
                              catch (e: any) { alert(e.message); } finally { setBusy(false); }
                            }}>Accept</button>
                          <button className="adm-btn adm-btn-danger" disabled={busy || doc.review_status === "rejected"}
                            onClick={() => setDialog({ kind: "doc-reject", docId: doc.id, name: doc.original_filename })}>Reject</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* ---------- decision panel ---------- */}
        <div className="adm-decision">
          <section className="adm-panel">
            <div className="adm-panel-head">
              <h2 className="adm-h2" style={{ margin: 0 }}>Checks</h2>
              {d.status === "submitted" && (
                <button className="adm-btn adm-btn-primary" disabled={busy}
                  onClick={async () => { setBusy(true); try { await act(() => adminPost(`/verifications/${d.id}/start-review`)); } catch (e: any) { alert(e.message); } finally { setBusy(false); } }}>
                  Start review
                </button>
              )}
            </div>
            <div className="adm-panel-body">
              <p className="adm-sub" style={{ marginBottom: "0.75rem" }}>
                Each check is recorded separately and needs a note. Uploading documents never passes a check by itself.
              </p>
              {d.checks.map((c: any) => (
                <div className="adm-check" key={c.check_type}>
                  <div className="adm-check-head">
                    <div>
                      <div className="adm-strong">{c.label}</div>
                      <div className="adm-sub">{c.required ? "Required for approval" : "Optional"}</div>
                    </div>
                    <StatusPill value={c.result} />
                  </div>
                  <p className="adm-sub" style={{ marginTop: "0.4rem" }}>{c.explanation}</p>
                  {c.notes && <p className="adm-muted" style={{ marginTop: "0.4rem", fontSize: "0.8125rem" }}>“{c.notes}” · {fmtDate(c.reviewed_at, true)}</p>}
                  {reviewable && (
                    <div className="adm-check-actions">
                      <button className="adm-btn" disabled={c.result === "passed"}
                        onClick={() => setDialog({ kind: "check", checkType: c.check_type, label: c.label, result: "passed" })}>Mark passed</button>
                      <button className="adm-btn adm-btn-danger" disabled={c.result === "failed"}
                        onClick={() => setDialog({ kind: "check", checkType: c.check_type, label: c.label, result: "failed" })}>Mark failed</button>
                      {!c.required && (
                        <button className="adm-btn" disabled={c.result === "not_applicable"}
                          onClick={() => setDialog({ kind: "check", checkType: c.check_type, label: c.label, result: "not_applicable" })}>Not done</button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {reviewable && (
            <section className="adm-panel">
              <div className="adm-panel-head"><h2 className="adm-h2" style={{ margin: 0 }}>Decision</h2></div>
              <div className="adm-panel-body" style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                <button className="adm-btn adm-btn-success" disabled={!d.can_approve} onClick={() => setDialog({ kind: "approve" })}>
                  Approve
                </button>
                {!d.can_approve && <p className="adm-sub">Approve unlocks when every required check is marked passed.</p>}
                <button className="adm-btn" onClick={() => setDialog({ kind: "info" })}>Request more information</button>
                <button className="adm-btn adm-btn-danger" onClick={() => setDialog({ kind: "reject" })}>Reject</button>
              </div>
            </section>
          )}

          <section className="adm-panel">
            <div className="adm-panel-head"><h2 className="adm-h2" style={{ margin: 0 }}>History</h2></div>
            <div className="adm-panel-body">
              {d.history.length === 0 ? <p className="adm-sub">No admin actions yet.</p> : (
                <ul className="adm-timeline">
                  {d.history.map((h: any, i: number) => (
                    <li key={i}>
                      <div className="adm-strong" style={{ fontSize: "0.8125rem" }}>{h.action.replace(/^verification\./, "").replace(/[._]/g, " ")}</div>
                      <div className="adm-sub">{h.actor_email} · {fmtDate(h.created_at, true)}</div>
                      {h.reason && <div className="adm-sub">“{h.reason}”</div>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>

      {viewer && <DocumentViewer path={`/admin/documents/${viewer.id}`} filename={viewer.name} onClose={() => setViewer(null)} />}

      {dialog?.kind === "check" && (
        <ReasonDialog
          title={`${dialog.label}: ${dialog.result === "passed" ? "passed" : dialog.result === "failed" ? "failed" : "not done"}`}
          description="Describe what you compared and what you found. This note is kept in the audit log."
          confirmLabel="Save check"
          danger={dialog.result === "failed"}
          onClose={() => setDialog(null)}
          onConfirm={(notes) => act(() => adminPut(`/verifications/${d.id}/checks/${dialog.checkType}`, { result: dialog.result, notes }))}
        />
      )}
      {dialog?.kind === "doc-reject" && (
        <ReasonDialog
          title={`Reject document: ${dialog.name}`}
          description="The applicant will see this note and can upload a replacement."
          confirmLabel="Reject document"
          danger
          onClose={() => setDialog(null)}
          onConfirm={(note) => act(() => adminPut(`/verifications/${d.id}/documents/${dialog.docId}`, { review_status: "rejected", note }))}
        />
      )}
      {dialog?.kind === "approve" && (
        <ReasonDialog
          title="Approve this verification?"
          description={d.kind === "identity"
            ? "The person will show as identity-verified."
            : "Relocators will see labels only for the checks you marked as passed."}
          confirmLabel="Approve"
          optional
          onClose={() => setDialog(null)}
          onConfirm={(note) => act(() => adminPost(`/verifications/${d.id}/approve`, { note }))}
        />
      )}
      {dialog?.kind === "info" && (
        <ReasonDialog
          title="Request more information"
          description="Tell the applicant exactly what to upload or correct. They'll see this message."
          confirmLabel="Send request"
          onClose={() => setDialog(null)}
          onConfirm={(reason) => act(() => adminPost(`/verifications/${d.id}/request-info`, { reason }))}
        />
      )}
      {dialog?.kind === "reject" && (
        <ReasonDialog
          title="Reject verification"
          description="The applicant will see this reason and may resubmit with new evidence."
          confirmLabel="Reject"
          danger
          onClose={() => setDialog(null)}
          onConfirm={(reason) => act(() => adminPost(`/verifications/${d.id}/reject`, { reason }))}
        />
      )}
    </>
  );
}
