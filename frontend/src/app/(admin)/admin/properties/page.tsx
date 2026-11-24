"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { adminGet, adminPost } from "@/lib/api";
import { StatusPill, ReasonDialog, fmtDate, Empty, REPORT_CATEGORY_LABELS } from "@/components/admin/ui";

function PropertiesInner() {
  const params = useSearchParams();
  const [q, setQ] = useState("");
  const [verification, setVerification] = useState(params.get("verification") || "");
  const [moderation, setModeration] = useState(params.get("moderation") || "");
  const [rows, setRows] = useState<any[] | null>(null);
  const [selected, setSelected] = useState<string | null>(params.get("focus"));
  const [detail, setDetail] = useState<any>(null);
  const [dialog, setDialog] = useState<"suspend" | "restore" | null>(null);

  const loadList = useCallback(() => {
    const qs = new URLSearchParams();
    if (q.trim()) qs.set("q", q.trim());
    if (verification) qs.set("verification", verification);
    if (moderation) qs.set("moderation", moderation);
    adminGet<any[]>(`/properties?${qs}`).then((r) => setRows(r.data || []));
  }, [q, verification, moderation]);

  useEffect(() => {
    const t = setTimeout(loadList, 250);
    return () => clearTimeout(t);
  }, [loadList]);

  useEffect(() => {
    if (!selected) return setDetail(null);
    adminGet<any>(`/properties/${selected}`).then((r) => setDetail(r.data));
  }, [selected]);

  const act = async (path: string, reason: string) => {
    const r = await adminPost<any>(path, { reason });
    if (r.error) throw new Error(r.error);
    setDetail(r.data);
    loadList();
  };

  return (
    <>
      <div className="adm-page-head">
        <div>
          <span className="adm-eyebrow">Inventory</span>
          <h1 className="adm-h1">Properties</h1>
        </div>
      </div>
      <div className="adm-filters">
        <input className="adm-input" type="search" placeholder="Search title, address or owner…" value={q}
          onChange={(e) => setQ(e.target.value)} aria-label="Search properties" style={{ minWidth: 260 }} />
        <select className="adm-select" value={verification} onChange={(e) => setVerification(e.target.value)} aria-label="Verification status">
          <option value="">Any verification</option>
          {["draft", "submitted", "pending_review", "identity_checked", "ownership_reviewed", "authority_reviewed", "approved", "rejected", "more_info_required"].map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, " ")}</option>
          ))}
        </select>
        <select className="adm-select" value={moderation} onChange={(e) => setModeration(e.target.value)} aria-label="Moderation">
          <option value="">Visible & suspended</option>
          <option value="visible">Visible</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      <div className="adm-split">
        <div className="adm-panel">
          {rows === null ? <Empty>Loading…</Empty> : rows.length === 0 ? <Empty>No properties match.</Empty> : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead><tr><th>Listing</th><th>Provider</th><th>Verification</th><th>Visibility</th><th>Reports</th></tr></thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.id} className={`adm-row-link ${selected === p.id ? "adm-row-selected" : ""}`} onClick={() => setSelected(p.id)}>
                      <td><div className="adm-strong">{p.title}</div><div className="adm-sub">{p.location} · ₹{p.price_per_month.toLocaleString("en-IN")}</div></td>
                      <td>{p.owner_name}<div className="adm-sub">{p.owner_type}</div></td>
                      <td><StatusPill value={p.verification_status} /></td>
                      <td><StatusPill value={p.moderation_status} /></td>
                      <td>{p.open_reports ? <span className="adm-pill adm-pill-warn">{p.open_reports} open</span> : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <aside className="adm-panel">
          {!detail ? <Empty>Select a listing to see its details and history.</Empty> : (
            <div className="adm-panel-body">
              <h2 className="adm-h2">{detail.property.title}</h2>
              {detail.property.photos?.length > 0 && (
                <div className="adm-photos">{detail.property.photos.slice(0, 3).map((p: string, i: number) => <img key={i} src={p} alt="" />)}</div>
              )}
              <dl className="adm-kv">
                <dt>Address</dt><dd>{detail.property.location}</dd>
                <dt>Provider</dt><dd>{detail.owner?.name} ({detail.owner?.role})</dd>
                <dt>Provider identity</dt><dd><StatusPill value={detail.owner?.identity_status || "unverified"} /></dd>
                <dt>Verification</dt><dd><StatusPill value={detail.property.verification_status} /></dd>
                <dt>Visibility</dt><dd><StatusPill value={detail.property.moderation_status} /></dd>
                {detail.property.moderation_reason && (<><dt>Suspension reason</dt><dd>{detail.property.moderation_reason}</dd></>)}
                <dt>Listed</dt><dd>{fmtDate(detail.property.created_at)}</dd>
              </dl>
              <div style={{ display: "flex", gap: "0.5rem", margin: "1rem 0" }}>
                {detail.property.moderation_status === "suspended" ? (
                  <button className="adm-btn adm-btn-primary" onClick={() => setDialog("restore")}>Restore listing</button>
                ) : (
                  <button className="adm-btn adm-btn-danger" onClick={() => setDialog("suspend")}>Suspend listing</button>
                )}
              </div>

              <h3 className="adm-h2" style={{ fontSize: "1rem" }}>Verification requests</h3>
              {detail.verification_requests.length === 0 ? <p className="adm-sub">None submitted.</p> : detail.verification_requests.map((r: any) => (
                <div key={r.id} className="adm-doc">
                  <div><StatusPill value={r.status} /> <span className="adm-sub">Round {r.round} · {fmtDate(r.submitted_at)}</span></div>
                  <Link href={`/admin/verifications/${r.id}`} className="adm-btn">Review →</Link>
                </div>
              ))}

              <h3 className="adm-h2" style={{ fontSize: "1rem", marginTop: "1rem" }}>Reports</h3>
              {detail.reports.length === 0 ? <p className="adm-sub">No reports.</p> : detail.reports.map((r: any) => (
                <div key={r.id} className="adm-doc">
                  <div>
                    <div className="adm-strong">{REPORT_CATEGORY_LABELS[r.category] || r.category}</div>
                    <div className="adm-sub">{r.details || "No details"} · by {r.reporter?.name || "deleted user"}</div>
                  </div>
                  <StatusPill value={r.status} />
                </div>
              ))}

              <h3 className="adm-h2" style={{ fontSize: "1rem", marginTop: "1rem" }}>History</h3>
              {detail.history.length === 0 ? <p className="adm-sub">No admin actions yet.</p> : (
                <ul className="adm-timeline">
                  {detail.history.map((h: any, i: number) => (
                    <li key={i}><div className="adm-strong" style={{ fontSize: "0.8125rem" }}>{h.action}</div>
                      <div className="adm-sub">{h.actor_email} · {fmtDate(h.created_at, true)}</div>
                      {h.reason && <div className="adm-sub">“{h.reason}”</div>}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </aside>
      </div>

      {dialog && detail && (
        <ReasonDialog
          title={dialog === "suspend" ? "Suspend this listing?" : "Restore this listing?"}
          description={dialog === "suspend"
            ? "It disappears from Places immediately and can't receive new enquiries. Existing chats are kept."
            : "It will be visible on Places again."}
          confirmLabel={dialog === "suspend" ? "Suspend" : "Restore"}
          danger={dialog === "suspend"}
          onClose={() => setDialog(null)}
          onConfirm={(reason) => act(`/properties/${detail.property.id}/${dialog}`, reason)}
        />
      )}
    </>
  );
}

export default function AdminPropertiesPage() {
  return <Suspense fallback={<Empty>Loading…</Empty>}><PropertiesInner /></Suspense>;
}
