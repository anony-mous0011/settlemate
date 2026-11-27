"use client";

import React, { useCallback, useEffect, useState } from "react";
import { adminGet, adminPost, fetchPrivateDocument } from "@/lib/api";
import { CATEGORY_LABELS, SubjectType, monthLabel } from "@/lib/rental";
import { StatusPill, ReasonDialog, fmtDate, Empty } from "@/components/admin/ui";
import { PrivateReviewPhoto } from "@/components/rental/RentalUI";

type Tab = "reviews" | "tenancies" | "localities";
type Pending = { kind: "review" | "response" | "photo" | "tenancy" | "map"; id: string; action: string; title: string; danger?: boolean; extra?: Record<string, unknown> } | null;

const REVIEW_FILTERS = [
  { label: "Waiting for moderation", value: "pending" },
  { label: "Photos to check", value: "photos" },
  { label: "Reported", value: "reported" },
  { label: "Published", value: "published" },
  { label: "Hidden / removed", value: "hidden" },
  { label: "All", value: "" },
];
const TENANCY_FILTERS = [
  { label: "Disputed", value: "disputed" },
  { label: "Active", value: "active" },
  { label: "Waiting for confirmation", value: "proposed" },
  { label: "Ended", value: "ended" },
  { label: "All", value: "" },
];

function stars(n: number) {
  return "★".repeat(n) + "☆".repeat(5 - n);
}

export default function RentalTrustPage() {
  const [tab, setTab] = useState<Tab>("reviews");
  const [overview, setOverview] = useState<Record<string, number> | null>(null);
  const [reviewFilter, setReviewFilter] = useState("pending");
  const [tenancyFilter, setTenancyFilter] = useState("disputed");
  const [reviews, setReviews] = useState<any[] | null>(null);
  const [tenancies, setTenancies] = useState<any[] | null>(null);
  const [locs, setLocs] = useState<{ localities: any[]; unmapped_listings: any[] } | null>(null);
  const [mapChoice, setMapChoice] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<Pending>(null);

  const loadOverview = useCallback(() => {
    adminGet<Record<string, number>>("/rental/overview").then((r) => setOverview(r.data));
  }, []);
  const loadReviews = useCallback(() => {
    setReviews(null);
    const qs = reviewFilter === "reported" ? "reported=true" : reviewFilter === "photos" ? "photos_pending=true" : reviewFilter ? `status=${reviewFilter}` : "";
    adminGet<any[]>(`/rental/reviews?${qs}`).then((r) => setReviews(r.data || []));
  }, [reviewFilter]);
  const loadTenancies = useCallback(() => {
    setTenancies(null);
    adminGet<any[]>(`/rental/tenancies${tenancyFilter ? `?status=${tenancyFilter}` : ""}`).then((r) => setTenancies(r.data || []));
  }, [tenancyFilter]);
  const loadLocs = useCallback(() => {
    adminGet<{ localities: any[]; unmapped_listings: any[] }>("/rental/localities").then((r) => setLocs(r.data));
  }, []);

  useEffect(loadOverview, [loadOverview]);
  useEffect(() => { if (tab === "reviews") loadReviews(); }, [tab, loadReviews]);
  useEffect(() => { if (tab === "tenancies") loadTenancies(); }, [tab, loadTenancies]);
  useEffect(() => { if (tab === "localities") loadLocs(); }, [tab, loadLocs]);

  const confirmAction = async (reason: string) => {
    if (!pending) return;
    const path =
      pending.kind === "review" ? `/rental/reviews/${pending.id}/${pending.action}`
        : pending.kind === "response" ? `/rental/responses/${pending.id}/${pending.action}`
        : pending.kind === "photo" ? `/rental/review-photos/${pending.id}/${pending.action}`
        : pending.kind === "tenancy" ? `/rental/tenancies/${pending.id}/${pending.action}`
        : `/rental/properties/${pending.id}/locality`;
    const r = await adminPost(path, { reason, ...(pending.extra || {}) });
    if (r.error) throw new Error(r.error);
    loadOverview();
    if (pending.kind === "tenancy") loadTenancies();
    else if (pending.kind === "map") loadLocs();
    else loadReviews();
  };

  const tiles: [string, string][] = [
    ["Reviews waiting", "reviews_pending"], ["Photos to check", "photos_pending"], ["Reported reviews", "review_reports_open"], ["Open disputes", "disputes_open"],
    ["Published reviews", "reviews_published"], ["Active tenancies", "tenancies_active"], ["Disputed tenancies", "tenancies_disputed"],
    ["Unmapped listings", "listings_unmapped"],
  ];

  return (
    <>
      <div className="adm-page-head">
        <div>
          <span className="adm-eyebrow">Trust & safety</span>
          <h1 className="adm-h1">Rental Trust</h1>
          <p className="adm-muted">
            Moderate tenant reviews, check tenancy records and resolve disputes. Owners and brokers can&rsquo;t delete
            reviews; only a moderator can hide or remove one, with a recorded reason. Disputes and review reports also
            appear under Reports.
          </p>
        </div>
      </div>

      <div className="adm-metrics">
        {tiles.map(([label, key]) => (
          <div key={key} className="adm-metric">
            <div className="adm-metric-label">{label}</div>
            <div className={`adm-metric-value ${overview && overview[key] && /pending|reports|disputes|disputed|unmapped/.test(key) ? "warn" : ""}`}>
              {overview ? overview[key] ?? 0 : "…"}
            </div>
          </div>
        ))}
      </div>

      <div className="adm-tabs" role="tablist">
        {(["reviews", "tenancies", "localities"] as Tab[]).map((t) => (
          <button key={t} className="adm-tab" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {t === "reviews" ? "Reviews" : t === "tenancies" ? "Tenancies" : "Localities"}
          </button>
        ))}
      </div>

      {tab === "reviews" && (
        <>
          <div className="adm-filters">
            {REVIEW_FILTERS.map((f) => (
              <button key={f.value} className={`adm-btn ${reviewFilter === f.value ? "adm-btn-primary" : ""}`} onClick={() => setReviewFilter(f.value)}>
                {f.label}
              </button>
            ))}
          </div>
          <div className="adm-panel">
            {reviews === null ? <Empty>Loading…</Empty> : reviews.length === 0 ? <Empty>No reviews here.</Empty> : reviews.map((r) => (
              <div key={r.id} style={{ padding: "1rem 1.1rem", borderBottom: "1px solid var(--border-light)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
                  <div>
                    <span className="adm-strong" style={{ textTransform: "capitalize" }}>{r.subject_type}</span>
                    <span className="adm-sub"> · {r.subject_label || "—"}</span>
                    <div style={{ color: "#b7791f" }} aria-label={`${r.overall_rating} of 5`}>{stars(r.overall_rating)}</div>
                  </div>
                  <div style={{ display: "flex", gap: "0.4rem", alignItems: "center", flexWrap: "wrap" }}>
                    {r.open_reports > 0 && <span className="adm-pill adm-pill-warn">{r.open_reports} report{r.open_reports > 1 ? "s" : ""}</span>}
                    {r.verified_tenancy && <span className="adm-pill adm-pill-success">Verified tenancy</span>}
                    <StatusPill value={r.status} />
                  </div>
                </div>
                {r.hold_reason && <p className="adm-sub" style={{ color: "#92400e" }}>Held: {r.hold_reason}</p>}
                <p style={{ margin: "0.4rem 0", fontSize: "0.875rem", whiteSpace: "pre-wrap" }}>{r.body}</p>
                {Object.keys(r.category_ratings || {}).length > 0 && (
                  <p className="adm-sub">
                    {Object.entries(r.category_ratings).map(([k, v]) => `${CATEGORY_LABELS[r.subject_type as SubjectType]?.[k] || k}: ${v}/5`).join(" · ")}
                  </p>
                )}
                {(r.all_photos || []).length > 0 && (
                  <div className="rt-photos" style={{ margin: "0.4rem 0" }}>
                    {r.all_photos.map((p: { id: string; status: string }, i: number) => (
                      <span key={p.id} className="rt-photo-wrap">
                        <PrivateReviewPhoto id={p.id} alt={`Review photo ${i + 1}`} />
                        <StatusPill value={p.status} />
                        <span style={{ display: "flex", gap: "0.25rem" }}>
                          {p.status !== "approved" && <button className="adm-btn adm-btn-success" style={{ padding: "0.15rem 0.45rem", fontSize: "0.72rem" }} onClick={() => setPending({ kind: "photo", id: p.id, action: "approve", title: "Approve this photo? It becomes public once the review is published." })}>Approve</button>}
                          {p.status !== "rejected" && <button className="adm-btn adm-btn-danger" style={{ padding: "0.15rem 0.45rem", fontSize: "0.72rem" }} onClick={() => setPending({ kind: "photo", id: p.id, action: "reject", title: "Reject this photo?", danger: true })}>Reject</button>}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
                {r.response && (
                  <p className="adm-sub" style={{ borderLeft: "2px solid var(--border)", paddingLeft: "0.6rem" }}>
                    Response ({r.response_status}): {r.response.body}
                  </p>
                )}
                <p className="adm-sub">
                  By {r.author?.name} ({r.author?.email}) · identity {r.author?.identity_status} · tenancy {r.tenancy?.status}
                  {r.tenancy?.admin_verified ? " (verified)" : ""} · {monthLabel(r.tenancy?.move_in_month)}
                  {r.tenancy?.move_out_month ? `–${monthLabel(r.tenancy.move_out_month)}` : ""} · written {fmtDate(r.created_at)}
                </p>
                <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginTop: "0.4rem" }}>
                  {r.status === "pending" && <button className="adm-btn adm-btn-success" onClick={() => setPending({ kind: "review", id: r.id, action: "publish", title: "Publish this review?" })}>Publish</button>}
                  {r.status === "hidden" && <button className="adm-btn adm-btn-primary" onClick={() => setPending({ kind: "review", id: r.id, action: "restore", title: "Restore this review?" })}>Restore</button>}
                  {["published", "pending"].includes(r.status) && <button className="adm-btn" onClick={() => setPending({ kind: "review", id: r.id, action: "hide", title: "Hide this review?", danger: true })}>Hide</button>}
                  {["published", "pending", "hidden"].includes(r.status) && <button className="adm-btn adm-btn-danger" onClick={() => setPending({ kind: "review", id: r.id, action: "remove", title: "Remove this review permanently?", danger: true })}>Remove</button>}
                  {r.response_id && r.response_status === "published" && <button className="adm-btn" onClick={() => setPending({ kind: "response", id: r.response_id, action: "hide", title: "Hide the owner/broker response?", danger: true })}>Hide response</button>}
                  {r.response_id && r.response_status === "hidden" && <button className="adm-btn" onClick={() => setPending({ kind: "response", id: r.response_id, action: "restore", title: "Restore the response?" })}>Restore response</button>}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "tenancies" && (
        <>
          <div className="adm-filters">
            {TENANCY_FILTERS.map((f) => (
              <button key={f.value} className={`adm-btn ${tenancyFilter === f.value ? "adm-btn-primary" : ""}`} onClick={() => setTenancyFilter(f.value)}>
                {f.label}
              </button>
            ))}
          </div>
          <div className="adm-panel">
            {tenancies === null ? <Empty>Loading…</Empty> : tenancies.length === 0 ? <Empty>No tenancies here.</Empty> : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead><tr><th>Listing</th><th>Provider</th><th>Tenants</th><th>Stay</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {tenancies.map((t) => (
                      <tr key={t.id}>
                        <td><div className="adm-strong">{t.property?.title}</div><div className="adm-sub">{t.property?.locality || "—"}</div></td>
                        <td>{t.provider?.name}<div className="adm-sub">{t.provider_role} · ID {t.provider?.identity_status}{t.provider_confirmed ? "" : " · not confirmed"}</div></td>
                        <td>{t.tenants.map((x: any) => (
                          <div key={x.id}>{x.name}<span className="adm-sub"> · ID {x.identity_status}{x.confirmed ? "" : " · not confirmed"}</span></div>
                        ))}</td>
                        <td>{monthLabel(t.move_in_month)}{t.move_out_month ? ` – ${monthLabel(t.move_out_month)}` : " – now"}</td>
                        <td>
                          <StatusPill value={t.status} />
                          {t.admin_verified && <div><span className="adm-pill adm-pill-success" style={{ marginTop: 4 }}>Verified</span></div>}
                          {t.dispute_reason && <div className="adm-sub">“{t.dispute_reason}”</div>}
                          {(t.evidence || []).map((e: any) => (
                            <div key={e.id} className="adm-sub" style={{ marginTop: 6, borderLeft: "2px solid var(--border)", paddingLeft: 6 }}>
                              <b>Agreement</b> from {e.uploaded_by_name}{" "}
                              <button className="adm-btn" style={{ padding: "0.05rem 0.4rem", fontSize: "0.72rem" }}
                                onClick={async () => { const r = await fetchPrivateDocument(`/agreements/${e.id}/file`); if ("url" in r) window.open(r.url, "_blank", "noopener"); }}>
                                View
                              </button>
                              <div>AI read: owner {(e.extracted?.parties?.owner_names || []).join(", ") || "?"} · tenants {(e.extracted?.parties?.tenant_names || []).join(", ") || "?"}
                                {e.extracted?.start_date ? ` · from ${e.extracted.start_date}` : ""}{e.extracted?.is_rent_agreement === false ? " · ⚠ may not be a rent agreement" : ""}</div>
                            </div>
                          ))}
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "0.3rem", flexWrap: "wrap" }}>
                            {t.status === "disputed" && <button className="adm-btn adm-btn-primary" onClick={() => setPending({ kind: "tenancy", id: t.id, action: "reinstate", title: "Reinstate this tenancy?" })}>Reinstate</button>}
                            {["active", "ended"].includes(t.status) && !t.admin_verified && <button className="adm-btn adm-btn-success" onClick={() => setPending({ kind: "tenancy", id: t.id, action: "verify", title: "Mark this tenancy as verified by SettleMate?" })}>Verify</button>}
                            {t.admin_verified && <button className="adm-btn" onClick={() => setPending({ kind: "tenancy", id: t.id, action: "unverify", title: "Remove the verified mark?" })}>Unverify</button>}
                            {t.status !== "cancelled" && <button className="adm-btn adm-btn-danger" onClick={() => setPending({ kind: "tenancy", id: t.id, action: "cancel", title: "Cancel this tenancy? Its reviews will be hidden.", danger: true })}>Cancel</button>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <p className="adm-sub">Verify only with evidence (e.g. rent receipts or a shared rent agreement). The AI only extracts names and dates to help you compare – always open the document yourself before deciding. Verification adds the &ldquo;Verified tenancy&rdquo; label to its reviews.</p>
        </>
      )}

      {tab === "localities" && (
        <div className="adm-split">
          <section className="adm-panel">
            <div className="adm-panel-head"><h2 className="adm-h2" style={{ margin: 0 }}>Listings without a locality</h2></div>
            {!locs ? <Empty>Loading…</Empty> : locs.unmapped_listings.length === 0 ? <Empty>Every listing is mapped to a locality.</Empty> : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead><tr><th>Listing</th><th>Location text</th><th>Locality</th></tr></thead>
                  <tbody>
                    {locs.unmapped_listings.map((p) => (
                      <tr key={p.id}>
                        <td><div className="adm-strong">{p.title}</div><div className="adm-sub">{p.owner_name}</div></td>
                        <td>{p.location}</td>
                        <td>
                          <div style={{ display: "flex", gap: "0.3rem" }}>
                            <select className="adm-select" value={mapChoice[p.id] || ""} onChange={(e) => setMapChoice((m) => ({ ...m, [p.id]: e.target.value }))} aria-label={`Locality for ${p.title}`}>
                              <option value="">Choose…</option>
                              {locs.localities.filter((l) => l.is_active).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                            </select>
                            <button className="adm-btn" disabled={!mapChoice[p.id]}
                              onClick={() => setPending({ kind: "map", id: p.id, action: "map", title: `Map "${p.title}" to this locality?`, extra: { locality_id: mapChoice[p.id] } })}>
                              Save
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <aside className="adm-panel">
            <div className="adm-panel-head"><h2 className="adm-h2" style={{ margin: 0 }}>Localities</h2></div>
            {!locs ? <Empty>Loading…</Empty> : (
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {locs.localities.map((l) => (
                  <li key={l.id} style={{ padding: "0.6rem 1.1rem", borderBottom: "1px solid var(--border-light)" }}>
                    <div className="adm-strong">{l.name} <span className="adm-sub">· {l.city}, {l.state_code}</span></div>
                    <div className="adm-sub">{l.listings} listing{l.listings === 1 ? "" : "s"} · auto-matches: {(l.keywords || []).join(", ") || "—"}</div>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      )}

      {pending && (
        <ReasonDialog
          title={pending.title}
          description="Your reason is stored in the audit log and can't be edited later."
          confirmLabel="Confirm"
          danger={pending.danger}
          onClose={() => setPending(null)}
          onConfirm={confirmAction}
        />
      )}
    </>
  );
}
