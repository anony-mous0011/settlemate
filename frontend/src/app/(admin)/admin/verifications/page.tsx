"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adminGet } from "@/lib/api";
import { StatusPill, waitingSince, fmtDate, Empty } from "@/components/admin/ui";

const TABS = [
  { label: "Needs review", value: "queue" },
  { label: "More info requested", value: "more_info_required" },
  { label: "Approved", value: "approved" },
  { label: "Rejected", value: "rejected" },
  { label: "All submitted", value: "" },
];

export default function VerificationQueue() {
  const router = useRouter();
  const [tab, setTab] = useState("queue");
  const [kind, setKind] = useState("");
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setRows(null);
    const qs = new URLSearchParams();
    if (tab) qs.set("status", tab);
    if (kind) qs.set("kind", kind);
    adminGet<any[]>(`/verifications?${qs}`).then((r) => {
      setRows(r.data || []);
      setError(r.error || "");
    });
  }, [tab, kind]);

  return (
    <>
      <div className="adm-page-head">
        <div>
          <span className="adm-eyebrow">Trust & safety</span>
          <h1 className="adm-h1">Verification requests</h1>
          <p className="adm-muted">Oldest submissions first. Open a request to review its documents and record each check.</p>
        </div>
        <select className="adm-select" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Filter by type">
          <option value="">Identity & property</option>
          <option value="identity">Identity only</option>
          <option value="property">Property only</option>
        </select>
      </div>

      <div className="adm-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.value} role="tab" aria-selected={tab === t.value} className="adm-tab" onClick={() => setTab(t.value)}>
            {t.label}
          </button>
        ))}
      </div>
      {error && <p className="adm-error">{error}</p>}

      <div className="adm-panel">
        {rows === null ? (
          <Empty>Loading…</Empty>
        ) : rows.length === 0 ? (
          <Empty>Nothing here.</Empty>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Applicant</th>
                  <th>Verifying</th>
                  <th>Status</th>
                  <th>Round</th>
                  <th>Docs</th>
                  <th>Submitted</th>
                  <th>Waiting</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="adm-row-link" onClick={() => router.push(`/admin/verifications/${r.id}`)}>
                    <td>
                      <Link href={`/admin/verifications/${r.id}`} className="adm-strong" onClick={(e) => e.stopPropagation()}>
                        {r.applicant?.name}
                      </Link>
                      <div className="adm-sub">{r.applicant?.email} · {r.applicant_role}</div>
                    </td>
                    <td>
                      {r.kind === "identity" ? (
                        <span>Identity</span>
                      ) : (
                        <>
                          <div>{r.property_title}</div>
                          <div className="adm-sub">{r.property_location}</div>
                        </>
                      )}
                    </td>
                    <td><StatusPill value={r.status} /></td>
                    <td>{r.round}</td>
                    <td>{r.document_count}</td>
                    <td>{fmtDate(r.submitted_at)}</td>
                    <td>{["approved", "rejected"].includes(r.status) ? "—" : waitingSince(r.submitted_at)}</td>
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
