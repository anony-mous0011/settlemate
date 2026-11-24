"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { adminGet, adminPost } from "@/lib/api";
import { StatusPill, ReasonDialog, fmtDate, Empty, REPORT_CATEGORY_LABELS } from "@/components/admin/ui";

const TABS = [
  { label: "Active", value: "active" },
  { label: "Resolved", value: "resolved" },
  { label: "Dismissed", value: "dismissed" },
  { label: "All", value: "" },
];

export default function AdminReportsPage() {
  const [tab, setTab] = useState("active");
  const [rows, setRows] = useState<any[] | null>(null);
  const [dialog, setDialog] = useState<{ id: string; status: "reviewing" | "resolved" | "dismissed" } | null>(null);

  const load = useCallback(() => {
    setRows(null);
    adminGet<any[]>(`/reports${tab ? `?status=${tab}` : ""}`).then((r) => setRows(r.data || []));
  }, [tab]);

  useEffect(load, [load]);

  return (
    <>
      <div className="adm-page-head">
        <div>
          <span className="adm-eyebrow">Trust & safety</span>
          <h1 className="adm-h1">Reports</h1>
          <p className="adm-muted">Reports from users about listings and accounts. Suspend from the listing or user page if needed.</p>
        </div>
      </div>
      <div className="adm-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.value} role="tab" aria-selected={tab === t.value} className="adm-tab" onClick={() => setTab(t.value)}>{t.label}</button>
        ))}
      </div>
      <div className="adm-panel">
        {rows === null ? <Empty>Loading…</Empty> : rows.length === 0 ? <Empty>No reports.</Empty> : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead><tr><th>Reported</th><th>Reason</th><th>Reporter</th><th>Status</th><th>Filed</th><th /></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link className="adm-strong" href={r.target_type === "property" ? `/admin/properties?focus=${r.target_id}` : `/admin/users?focus=${r.target_id}`}>
                        {r.target_label}
                      </Link>
                      <div className="adm-sub" style={{ textTransform: "capitalize" }}>{r.target_type}</div>
                    </td>
                    <td>
                      <div>{REPORT_CATEGORY_LABELS[r.category] || r.category}</div>
                      {r.details && <div className="adm-sub">{r.details}</div>}
                      {r.resolution_note && <div className="adm-sub">Resolution: {r.resolution_note}</div>}
                    </td>
                    <td>{r.reporter?.name || "—"}<div className="adm-sub">{r.reporter?.email}</div></td>
                    <td><StatusPill value={r.status} /></td>
                    <td>{fmtDate(r.created_at)}</td>
                    <td>
                      {["open", "reviewing"].includes(r.status) && (
                        <div style={{ display: "flex", gap: "0.3rem", flexWrap: "wrap" }}>
                          {r.status === "open" && <button className="adm-btn" onClick={() => setDialog({ id: r.id, status: "reviewing" })}>Investigate</button>}
                          <button className="adm-btn adm-btn-primary" onClick={() => setDialog({ id: r.id, status: "resolved" })}>Resolve</button>
                          <button className="adm-btn" onClick={() => setDialog({ id: r.id, status: "dismissed" })}>Dismiss</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {dialog && (
        <ReasonDialog
          title={dialog.status === "reviewing" ? "Mark as under investigation" : dialog.status === "resolved" ? "Resolve report" : "Dismiss report"}
          description="Record what you checked and what action (if any) you took."
          confirmLabel="Save"
          onClose={() => setDialog(null)}
          onConfirm={async (note) => {
            const r = await adminPost(`/reports/${dialog.id}/resolve`, { status: dialog.status, note });
            if (r.error) throw new Error(r.error);
            load();
          }}
        />
      )}
    </>
  );
}
