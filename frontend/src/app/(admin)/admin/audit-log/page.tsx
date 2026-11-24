"use client";

import React, { useEffect, useState } from "react";
import { adminGet } from "@/lib/api";
import { fmtDate, Empty } from "@/components/admin/ui";

function diff(before: any, after: any) {
  if (!before && !after) return "—";
  const keys = Array.from(new Set([...Object.keys(before || {}), ...Object.keys(after || {})]));
  return keys
    .map((k) => `${k}: ${before?.[k] ?? "—"} → ${after?.[k] ?? "—"}`)
    .join(" · ");
}

export default function AuditLogPage() {
  const [action, setAction] = useState("");
  const [actor, setActor] = useState("");
  const [targetType, setTargetType] = useState("");
  const [rows, setRows] = useState<any[] | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      const qs = new URLSearchParams();
      if (action) qs.set("action", action);
      if (actor) qs.set("actor", actor);
      if (targetType) qs.set("target_type", targetType);
      adminGet<any[]>(`/audit-logs?${qs}`).then((r) => setRows(r.data || []));
    }, 250);
    return () => clearTimeout(t);
  }, [action, actor, targetType]);

  return (
    <>
      <div className="adm-page-head">
        <div>
          <span className="adm-eyebrow">Accountability</span>
          <h1 className="adm-h1">Audit log</h1>
          <p className="adm-muted">Every admin decision, newest first. Entries are read-only: the database rejects edits and deletions.</p>
        </div>
      </div>
      <div className="adm-filters">
        <input className="adm-input" placeholder="Action (e.g. approve, suspend)" value={action} onChange={(e) => setAction(e.target.value)} aria-label="Filter by action" />
        <input className="adm-input" placeholder="Admin email" value={actor} onChange={(e) => setActor(e.target.value)} aria-label="Filter by admin" />
        <select className="adm-select" value={targetType} onChange={(e) => setTargetType(e.target.value)} aria-label="Target type">
          <option value="">All targets</option>
          <option value="verification_request">Verification requests</option>
          <option value="property">Properties</option>
          <option value="user">Users</option>
          <option value="report">Reports</option>
        </select>
      </div>
      <div className="adm-panel">
        {rows === null ? <Empty>Loading…</Empty> : rows.length === 0 ? <Empty>No admin actions recorded yet.</Empty> : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead><tr><th>When</th><th>Admin</th><th>Action</th><th>Target</th><th>Change</th><th>Reason</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{fmtDate(r.created_at, true)}</td>
                    <td>{r.actor_email}</td>
                    <td className="adm-strong">{r.action}</td>
                    <td><span style={{ textTransform: "capitalize" }}>{r.target_type.replace("_", " ")}</span><div className="adm-sub">{r.target_id.slice(0, 8)}…</div></td>
                    <td className="adm-sub">{diff(r.before, r.after)}</td>
                    <td>{r.reason || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
