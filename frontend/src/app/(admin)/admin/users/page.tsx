"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { adminGet, adminPost } from "@/lib/api";
import { StatusPill, ReasonDialog, fmtDate, Empty, REPORT_CATEGORY_LABELS } from "@/components/admin/ui";

function UsersInner() {
  const params = useSearchParams();
  const [role, setRole] = useState(params.get("role") || "");
  const [status, setStatus] = useState(params.get("status") || "");
  const [identity, setIdentity] = useState(params.get("identity") || "");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<any[] | null>(null);
  const [selected, setSelected] = useState<string | null>(params.get("focus"));
  const [detail, setDetail] = useState<any>(null);
  const [dialog, setDialog] = useState<"suspend" | "reactivate" | null>(null);

  const loadList = useCallback(() => {
    const qs = new URLSearchParams();
    if (role) qs.set("role", role);
    if (status) qs.set("status", status);
    if (identity) qs.set("identity", identity);
    if (q.trim()) qs.set("q", q.trim());
    adminGet<any[]>(`/users?${qs}`).then((r) => setRows(r.data || []));
  }, [role, status, identity, q]);

  useEffect(() => {
    const t = setTimeout(loadList, 250);
    return () => clearTimeout(t);
  }, [loadList]);

  useEffect(() => {
    if (!selected) return setDetail(null);
    adminGet<any>(`/users/${selected}`).then((r) => setDetail(r.data));
  }, [selected]);

  const act = async (action: "suspend" | "reactivate", reason: string) => {
    const r = await adminPost<any>(`/users/${detail.user.id}/${action}`, { reason });
    if (r.error) throw new Error(r.error);
    setDetail(r.data);
    loadList();
  };

  const u = detail?.user;

  return (
    <>
      <div className="adm-page-head">
        <div>
          <span className="adm-eyebrow">Accounts</span>
          <h1 className="adm-h1">Users</h1>
          <p className="adm-muted">Passwords and password hashes are never shown or stored in the admin portal.</p>
        </div>
      </div>
      <div className="adm-filters">
        <input className="adm-input" type="search" placeholder="Search name or email…" value={q}
          onChange={(e) => setQ(e.target.value)} aria-label="Search users" style={{ minWidth: 240 }} />
        <select className="adm-select" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
          <option value="">All roles</option><option value="relocator">Relocators</option><option value="owner">Owners</option>
          <option value="broker">Brokers</option><option value="admin">Admins</option>
        </select>
        <select className="adm-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Account status">
          <option value="">Any status</option><option value="active">Active</option><option value="suspended">Suspended</option>
        </select>
        <select className="adm-select" value={identity} onChange={(e) => setIdentity(e.target.value)} aria-label="Identity status">
          <option value="">Any identity status</option><option value="verified">Verified</option><option value="submitted">Submitted</option>
          <option value="rejected">Rejected</option><option value="unverified">Unverified</option>
        </select>
      </div>

      <div className="adm-split">
        <div className="adm-panel">
          {rows === null ? <Empty>Loading…</Empty> : rows.length === 0 ? <Empty>No users match.</Empty> : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead><tr><th>User</th><th>Role</th><th>Identity</th><th>Account</th><th>Listings</th><th>Reports</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className={`adm-row-link ${selected === r.id ? "adm-row-selected" : ""}`} onClick={() => setSelected(r.id)}>
                      <td><div className="adm-strong">{r.name}</div><div className="adm-sub">{r.email}</div></td>
                      <td style={{ textTransform: "capitalize" }}>{r.role}</td>
                      <td><StatusPill value={r.identity_status} /></td>
                      <td><StatusPill value={r.status} /></td>
                      <td>{r.listings || "—"}</td>
                      <td>{r.open_reports ? <span className="adm-pill adm-pill-warn">{r.open_reports} open</span> : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <aside className="adm-panel">
          {!u ? <Empty>Select a user to see their account.</Empty> : (
            <div className="adm-panel-body">
              <h2 className="adm-h2">{u.name}</h2>
              <dl className="adm-kv">
                <dt>Email</dt><dd>{u.email}</dd>
                <dt>Phone</dt><dd>{u.phone || "—"}</dd>
                <dt>Role</dt><dd style={{ textTransform: "capitalize" }}>{u.role}</dd>
                <dt>Account</dt><dd><StatusPill value={u.status} /></dd>
                {u.suspended_reason && (<><dt>Suspended because</dt><dd>{u.suspended_reason} ({fmtDate(u.suspended_at)})</dd></>)}
                <dt>Identity</dt><dd><StatusPill value={u.identity_status} />{u.identity_checked_at && <span className="adm-sub"> · {fmtDate(u.identity_checked_at)}</span>}</dd>
                <dt>Joined</dt><dd>{fmtDate(u.created_at)}</dd>
                <dt>Listings</dt><dd>{detail.activity.listings}</dd>
                <dt>Connections</dt><dd>{detail.activity.connections_accepted} accepted / {detail.activity.connections_total} total</dd>
                <dt>Reports filed</dt><dd>{detail.activity.reports_filed}</dd>
              </dl>
              {u.role !== "admin" && (
                <div style={{ margin: "1rem 0" }}>
                  {u.status === "suspended" ? (
                    <button className="adm-btn adm-btn-primary" onClick={() => setDialog("reactivate")}>Reactivate account</button>
                  ) : (
                    <button className="adm-btn adm-btn-danger" onClick={() => setDialog("suspend")}>Suspend account</button>
                  )}
                </div>
              )}

              <h3 className="adm-h2" style={{ fontSize: "1rem" }}>Verification requests</h3>
              {detail.verification_requests.length === 0 ? <p className="adm-sub">None.</p> : detail.verification_requests.map((r: any) => (
                <div key={r.id} className="adm-doc">
                  <div>
                    <div>{r.kind === "identity" ? "Identity" : r.property_title}</div>
                    <StatusPill value={r.status} />
                  </div>
                  {r.status !== "draft" && <Link href={`/admin/verifications/${r.id}`} className="adm-btn">Review →</Link>}
                </div>
              ))}

              <h3 className="adm-h2" style={{ fontSize: "1rem", marginTop: "1rem" }}>Reports against this user</h3>
              {detail.reports_against.length === 0 ? <p className="adm-sub">None.</p> : detail.reports_against.map((r: any) => (
                <div key={r.id} className="adm-doc">
                  <div><div className="adm-strong">{REPORT_CATEGORY_LABELS[r.category] || r.category}</div><div className="adm-sub">{r.details || "No details"}</div></div>
                  <StatusPill value={r.status} />
                </div>
              ))}

              <h3 className="adm-h2" style={{ fontSize: "1rem", marginTop: "1rem" }}>Admin activity on this account</h3>
              {detail.history.length === 0 ? <p className="adm-sub">None.</p> : (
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

      {dialog && u && (
        <ReasonDialog
          title={dialog === "suspend" ? `Suspend ${u.name}?` : `Reactivate ${u.name}?`}
          description={dialog === "suspend"
            ? "They're signed out immediately, can't log in, and their listings are hidden from Places."
            : "They'll be able to log in again and their listings return to Places."}
          confirmLabel={dialog === "suspend" ? "Suspend account" : "Reactivate"}
          danger={dialog === "suspend"}
          onClose={() => setDialog(null)}
          onConfirm={(reason) => act(dialog, reason)}
        />
      )}
    </>
  );
}

export default function AdminUsersPage() {
  return <Suspense fallback={<Empty>Loading…</Empty>}><UsersInner /></Suspense>;
}
