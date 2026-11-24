"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { adminGet } from "@/lib/api";
import { StatusPill, waitingSince, REPORT_CATEGORY_LABELS, fmtDate, Empty } from "@/components/admin/ui";

type Metrics = Record<string, number>;

export default function AdminDashboard() {
  const [m, setM] = useState<Metrics | null>(null);
  const [queue, setQueue] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      adminGet<Metrics>("/metrics"),
      adminGet<any[]>("/verifications?status=queue"),
      adminGet<any[]>("/reports?status=active"),
    ]).then(([a, b, c]) => {
      if (a.error) setError(a.error);
      setM(a.data);
      setQueue(b.data || []);
      setReports(c.data || []);
    });
  }, []);

  const tiles: { label: string; key: string; href?: string; warn?: boolean }[] = [
    { label: "Registered users", key: "users_total", href: "/admin/users" },
    { label: "Relocators", key: "relocators", href: "/admin/users?role=relocator" },
    { label: "Owners", key: "owners", href: "/admin/users?role=owner" },
    { label: "Brokers", key: "brokers", href: "/admin/users?role=broker" },
    { label: "Listings", key: "properties_total", href: "/admin/properties" },
    { label: "Pending verifications", key: "pending_verifications", href: "/admin/verifications", warn: true },
    { label: "Approved listings", key: "approved_listings", href: "/admin/properties?verification=approved" },
    { label: "Rejected listings", key: "rejected_listings", href: "/admin/properties?verification=rejected" },
    { label: "Verified identities", key: "verified_identities", href: "/admin/users?identity=verified" },
    { label: "Reported listings", key: "reported_properties", href: "/admin/reports", warn: true },
    { label: "Suspended listings", key: "suspended_listings", href: "/admin/properties?moderation=suspended" },
    { label: "Suspended accounts", key: "suspended_accounts", href: "/admin/users?status=suspended" },
  ];

  return (
    <>
      <div className="adm-page-head">
        <div>
          <span className="adm-eyebrow">Operations</span>
          <h1 className="adm-h1">Overview</h1>
        </div>
      </div>
      {error && <p className="adm-error">{error}</p>}

      <div className="adm-metrics">
        {tiles.map((t) => {
          const v = m ? m[t.key] ?? 0 : null;
          return (
            <Link key={t.key} href={t.href || "#"} className="adm-metric">
              <div className="adm-metric-label">{t.label}</div>
              <div className={`adm-metric-value ${t.warn && v ? "warn" : ""}`}>{v === null ? "…" : v}</div>
            </Link>
          );
        })}
      </div>

      <div className="adm-split">
        <section className="adm-panel">
          <div className="adm-panel-head">
            <h2 className="adm-h2" style={{ margin: 0 }}>Needs review</h2>
            <Link href="/admin/verifications" className="adm-btn">Open queue →</Link>
          </div>
          {queue.length === 0 ? (
            <Empty>No verification requests are waiting. 🎉</Empty>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr><th>Applicant</th><th>Type</th><th>Status</th><th>Waiting</th></tr>
                </thead>
                <tbody>
                  {queue.slice(0, 8).map((r) => (
                    <tr key={r.id} className="adm-row-link" onClick={() => (window.location.href = `/admin/verifications/${r.id}`)}>
                      <td>
                        <Link href={`/admin/verifications/${r.id}`} className="adm-strong">{r.applicant?.name}</Link>
                        <div className="adm-sub">{r.applicant_role}</div>
                      </td>
                      <td>{r.kind === "identity" ? "Identity" : r.property_title}</td>
                      <td><StatusPill value={r.status} /></td>
                      <td>{waitingSince(r.submitted_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="adm-panel">
          <div className="adm-panel-head">
            <h2 className="adm-h2" style={{ margin: 0 }}>Open reports</h2>
            <Link href="/admin/reports" className="adm-btn">All reports →</Link>
          </div>
          {reports.length === 0 ? (
            <Empty>No open reports.</Empty>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {reports.slice(0, 6).map((r) => (
                <li key={r.id} style={{ padding: "0.75rem 1.1rem", borderBottom: "1px solid var(--border-light)" }}>
                  <div className="adm-strong">{r.target_label}</div>
                  <div className="adm-sub">
                    {REPORT_CATEGORY_LABELS[r.category] || r.category} · {r.target_type} · {fmtDate(r.created_at)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
