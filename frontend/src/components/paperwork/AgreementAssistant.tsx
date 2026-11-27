"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { fetchPrivateDocument, fileToBase64 } from "@/lib/api";
import { TenancyData, apiMyTenancies } from "@/lib/rental";
import {
  AgreementCase,
  AssistantStatus,
  apiAgreement,
  apiAgreementStatus,
  apiAskAgreement,
  apiDeleteAgreement,
  apiDraftAgreement,
  apiMyAgreements,
  apiReviewAgreement,
  apiSaveDraft,
  apiShareEvidence,
  apiWithdrawEvidence,
} from "@/lib/agreements";
import { PaperRole } from "@/lib/paperwork";

const ATTN: Record<string, { label: string; cls: string }> = {
  ok: { label: "Looks clear", cls: "rt-pill-success" },
  check: { label: "Check this", cls: "rt-pill-warn" },
  unclear: { label: "Unclear", cls: "rt-pill-danger" },
};

function fmt(v?: string | null) {
  if (!v) return "";
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : `${v}Z`);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** Seconds since `busy` became true (Gemini can take 15 s to 2 min when it is busy). */
function useElapsed(busy: boolean) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    setSecs(0);
    if (!busy) return;
    const t = window.setInterval(() => setSecs((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [busy]);
  return secs;
}

function WaitNote({ busy, secs }: { busy: boolean; secs: number }) {
  if (!busy) return null;
  return (
    <p className="rt-sub" role="status" aria-live="polite">
      Working… {secs}s. Gemini usually answers in 15–40 seconds but can take up to 2 minutes when it is busy. Please keep this page open.
    </p>
  );
}

function NotReady({ status }: { status: AssistantStatus | null }) {
  if (!status) return <p className="rt-muted">Loading…</p>;
  if (status.enabled) return null;
  return (
    <div className="rt-notice rt-warn">
      The AI agreement assistant isn&rsquo;t switched on yet. The site admin needs to add a Gemini API key on the server.
      Everything else on this page still works.
    </div>
  );
}

// ---------------------------------------------------------------- chat
function Chat({ c, onUpdate, placeholder }: { c: AgreementCase; onUpdate: (c: AgreementCase) => void; placeholder: string }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const secs = useElapsed(busy);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Newer Chrome returns a Promise from scrollIntoView; never hand it back to React as a "cleanup"
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [c.messages?.length]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (text.trim().length < 2) return;
    setBusy(true);
    setError("");
    const r = await apiAskAgreement(c.id, text.trim());
    setBusy(false);
    if (r.data) {
      onUpdate(r.data);
      setText("");
    } else setError(r.error || "Couldn't get an answer.");
  };
  return (
    <div className="ag-chat">
      {(c.messages || []).map((m, i) => (
        <div key={i} className={`ag-msg ag-${m.role}`}>
          <div className="ag-bubble">{m.text}{m.revised && <span className="rt-sub" style={{ display: "block" }}>Draft updated</span>}</div>
        </div>
      ))}
      {busy && <div className="ag-msg ag-assistant"><div className="ag-bubble rt-muted">Thinking… {secs}s</div></div>}
      <div ref={endRef} />
      <form onSubmit={send} className="pw-ask">
        <input className="rt-input" value={text} onChange={(e) => setText(e.target.value)} maxLength={1500} placeholder={placeholder}
          disabled={busy || c.turns_left === 0} aria-label="Your question" />
        <button className="rt-btn rt-btn-primary" disabled={busy || text.trim().length < 2 || c.turns_left === 0}>{busy ? "…" : "Send"}</button>
      </form>
      <span className="rt-sub">{c.turns_left} questions left in this conversation. Don&rsquo;t type ID numbers or bank details.</span>
      {error && <p role="alert" className="rt-sub" style={{ color: "#b91c1c" }}>{error}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- review result
function ReviewResult({ c, onUpdate, tenancies }: { c: AgreementCase; onUpdate: (c: AgreementCase) => void; tenancies: TenancyData[] }) {
  const a = c.analysis || {};
  const [tenancyId, setTenancyId] = useState(c.tenancy_id || "");
  const [msg, setMsg] = useState("");
  const openFile = async () => {
    const r = await fetchPrivateDocument(`/agreements/${c.id}/file`);
    if ("url" in r) window.open(r.url, "_blank", "noopener");
  };
  const share = async () => {
    if (!tenancyId) return;
    const r = await apiShareEvidence(c.id, tenancyId);
    if (r.data) { onUpdate(r.data); setMsg("Shared with SettleMate. An admin will compare it with your tenancy."); }
    else setMsg(r.error || "Couldn't share.");
  };
  const unshare = async () => {
    const r = await apiWithdrawEvidence(c.id);
    if (r.data) { onUpdate(r.data); setMsg("No longer shared."); }
  };
  if (a.is_rent_agreement === false) {
    return <div className="rt-notice rt-warn">This doesn&rsquo;t look like a rent or leave-and-licence agreement. {a.summary}</div>;
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div className="rt-card">
        <div className="rt-row">
          <div>
            <h3 className="rt-h3">{c.title}</h3>
            <p className="rt-muted">{c.original_filename} · uploaded {fmt(c.created_at)}
              {c.delete_after ? ` · deleted automatically on ${fmt(c.delete_after)}` : " · kept while SettleMate checks your tenancy"}</p>
          </div>
          <button className="rt-btn" onClick={openFile}>Open file</button>
        </div>
        {a.summary && <p className="pw-answer">{a.summary}</p>}
        {(a.key_terms || []).length > 0 && (
          <table className="ag-terms"><tbody>
            {(a.key_terms || []).map((t, i) => <tr key={i}><th>{t.label}</th><td>{t.value}</td></tr>)}
          </tbody></table>
        )}
      </div>

      {(a.clauses || []).length > 0 && (
        <div className="rt-card">
          <h3 className="rt-h3">Clause by clause</h3>
          {(a.clauses || []).map((cl, i) => (
            <div key={i} className="ag-clause">
              <div className="rt-row" style={{ alignItems: "center" }}>
                <strong style={{ color: "var(--navy)" }}>{cl.title}</strong>
                <span className={`rt-pill ${ATTN[cl.attention]?.cls || "rt-pill-neutral"}`}>{ATTN[cl.attention]?.label || cl.attention}</span>
              </div>
              <p className="rt-muted" style={{ color: "var(--text)" }}>{cl.plain_english}</p>
              {cl.note && cl.attention !== "ok" && <p className="rt-sub">{cl.note}</p>}
            </div>
          ))}
        </div>
      )}

      {((a.questions_to_ask || []).length > 0 || (a.missing_items || []).length > 0) && (
        <div className="ag-two">
          {(a.questions_to_ask || []).length > 0 && (
            <div className="rt-card"><h3 className="rt-h3">Questions to ask before signing</h3>
              <ul className="ag-list">{(a.questions_to_ask || []).map((q, i) => <li key={i}>{q}</li>)}</ul></div>
          )}
          {(a.missing_items || []).length > 0 && (
            <div className="rt-card"><h3 className="rt-h3">Not covered in the document</h3>
              <ul className="ag-list">{(a.missing_items || []).map((q, i) => <li key={i}>{q}</li>)}</ul></div>
          )}
        </div>
      )}

      <div className="rt-card">
        <h3 className="rt-h3">Ask about your agreement</h3>
        <Chat c={c} onUpdate={onUpdate} placeholder="e.g. Can the owner keep my deposit for painting?" />
      </div>

      <div className="rt-card">
        <h3 className="rt-h3">Get your tenancy verified</h3>
        <p className="rt-muted">
          Share this signed agreement with SettleMate. An admin compares it with your tenancy and, if it matches, your reviews
          show &ldquo;Verified tenancy&rdquo;. Only admins can open it, and it&rsquo;s deleted 30 days after their decision.
        </p>
        {c.shared_with_admin_at ? (
          <div className="rt-actions">
            <span className={`rt-pill ${c.tenancy_verified ? "rt-pill-success" : "rt-pill-info"}`}>
              {c.tenancy_verified ? "✓ Tenancy verified" : "Shared – waiting for an admin"}
            </span>
            {!c.tenancy_verified && <button className="rt-btn rt-btn-link" onClick={unshare}>Stop sharing</button>}
          </div>
        ) : tenancies.length === 0 ? (
          <p className="rt-sub">Record your tenancy first (My Rental / Rentals), then come back to share this agreement.</p>
        ) : (
          <div className="rt-actions">
            <select className="rt-select" value={tenancyId} onChange={(e) => setTenancyId(e.target.value)} aria-label="Tenancy">
              <option value="">Choose your tenancy…</option>
              {tenancies.map((t) => <option key={t.id} value={t.id}>{t.property.title} · from {t.move_in_month}</option>)}
            </select>
            <button className="rt-btn rt-btn-primary" disabled={!tenancyId} onClick={share}>Share for verification</button>
          </div>
        )}
        {msg && <p className="rt-sub">{msg}</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- review uploader
function ReviewUpload({ region, status, onCreated }: { region: string; status: AssistantStatus | null; onCreated: (c: AgreementCase) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const secs = useElapsed(busy);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return setError("Choose your agreement file.");
    if (!consent) return setError("Please tick the consent box first.");
    setBusy(true);
    setError("");
    try {
      const r = await apiReviewAgreement({ filename: file.name, content_base64: await fileToBase64(file), jurisdiction: region, consent: true });
      if (r.data) onCreated(r.data);
      else setError(r.error || "Couldn't review the agreement.");
    } catch {
      setError("Couldn't read that file.");
    }
    setBusy(false);
  };
  return (
    <form className="rt-card" onSubmit={submit}>
      <h3 className="rt-h3">Upload your rent agreement</h3>
      <p className="rt-muted">PDF, JPG or PNG up to 5 MB. You&rsquo;ll get a plain-language explanation of each clause, things to check, and can ask questions.</p>
      <label className="rt-field" style={{ fontWeight: 500 }}>
        Agreement file
        <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] || null)} />
      </label>
      <label className="rt-check" style={{ alignItems: "flex-start" }}>
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 3 }} />
        <span>
          I agree that SettleMate sends this document to Google&rsquo;s Gemini AI to analyse it. It&rsquo;s stored privately and
          deleted automatically after {status?.retention_days ?? 7} days (or when I delete it). If possible, I&rsquo;ve covered
          Aadhaar, PAN and bank numbers before uploading.
        </span>
      </label>
      {error && <p role="alert" className="rt-sub" style={{ color: "#b91c1c" }}>{error}</p>}
      <div><button className="rt-btn rt-btn-primary" disabled={busy || !status?.enabled}>{busy ? `Reading your agreement… ${secs}s` : "Review my agreement"}</button></div>
      <WaitNote busy={busy} secs={secs} />
    </form>
  );
}

// ---------------------------------------------------------------- draft
const EMPTY_DRAFT = {
  agreement_type: "rent_agreement", owner_name: "", tenant_names: "", property_address: "", monthly_rent: "", security_deposit: "",
  start_date: "", duration_months: "11", notice_months: "1", lock_in_months: "0", rent_increase_percent: "", maintenance_by: "not_decided",
  utilities_by: "tenant", furnishing: "", extra_terms: "",
};

function DraftForm({ region, status, onCreated, defaultOwner }: { region: string; status: AssistantStatus | null; onCreated: (c: AgreementCase) => void; defaultOwner: string }) {
  const [f, setF] = useState({ ...EMPTY_DRAFT, owner_name: defaultOwner });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const secs = useElapsed(busy);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await apiDraftAgreement({
      ...f, jurisdiction: region,
      tenant_names: f.tenant_names.split(",").map((s) => s.trim()).filter(Boolean),
      monthly_rent: Number(f.monthly_rent), security_deposit: Number(f.security_deposit || 0),
      duration_months: Number(f.duration_months), notice_months: Number(f.notice_months || 0), lock_in_months: Number(f.lock_in_months || 0),
      rent_increase_percent: f.rent_increase_percent ? Number(f.rent_increase_percent) : null,
      furnishing: f.furnishing || null, extra_terms: f.extra_terms || null,
    });
    setBusy(false);
    if (r.data) onCreated(r.data);
    else setError(r.error || "Couldn't create the draft.");
  };
  return (
    <form className="rt-card" onSubmit={submit}>
      <h3 className="rt-h3">Draft a rent agreement</h3>
      <p className="rt-muted">Fill in what you&rsquo;ve agreed. The AI writes a balanced first draft you can edit, discuss with the other side and download. Leave anything you haven&rsquo;t decided empty – it&rsquo;ll be marked as a blank to fill in.</p>
      <div className="ag-grid">
        <label className="rt-field">Type
          <select className="rt-select" value={f.agreement_type} onChange={set("agreement_type")}>
            <option value="rent_agreement">Rent agreement</option><option value="leave_and_licence">Leave and licence</option>
          </select></label>
        <label className="rt-field">Owner&rsquo;s full name *<input className="rt-input" required value={f.owner_name} onChange={set("owner_name")} /></label>
        <label className="rt-field">Tenant name(s) * <span className="rt-sub">comma-separated</span><input className="rt-input" required value={f.tenant_names} onChange={set("tenant_names")} /></label>
        <label className="rt-field" style={{ gridColumn: "1 / -1" }}>Property address *<input className="rt-input" required value={f.property_address} onChange={set("property_address")} /></label>
        <label className="rt-field">Monthly rent (₹) *<input className="rt-input" type="number" min={1} required value={f.monthly_rent} onChange={set("monthly_rent")} /></label>
        <label className="rt-field">Security deposit (₹)<input className="rt-input" type="number" min={0} value={f.security_deposit} onChange={set("security_deposit")} /></label>
        <label className="rt-field">Start date *<input className="rt-input" type="date" required value={f.start_date} onChange={set("start_date")} /></label>
        <label className="rt-field">Duration (months) *<input className="rt-input" type="number" min={1} max={60} required value={f.duration_months} onChange={set("duration_months")} /></label>
        <label className="rt-field">Notice period (months)<input className="rt-input" type="number" min={0} max={12} value={f.notice_months} onChange={set("notice_months")} /></label>
        <label className="rt-field">Lock-in (months)<input className="rt-input" type="number" min={0} max={60} value={f.lock_in_months} onChange={set("lock_in_months")} /></label>
        <label className="rt-field">Yearly rent increase (%)<input className="rt-input" type="number" min={0} max={50} step="0.5" value={f.rent_increase_percent} onChange={set("rent_increase_percent")} /></label>
        <label className="rt-field">Maintenance paid by
          <select className="rt-select" value={f.maintenance_by} onChange={set("maintenance_by")}>
            <option value="not_decided">Not decided</option><option value="owner">Owner</option><option value="tenant">Tenant</option><option value="shared">Shared</option>
          </select></label>
        <label className="rt-field">Electricity &amp; water paid by
          <select className="rt-select" value={f.utilities_by} onChange={set("utilities_by")}>
            <option value="tenant">Tenant</option><option value="owner">Owner</option><option value="shared">Shared</option><option value="not_decided">Not decided</option>
          </select></label>
        <label className="rt-field" style={{ gridColumn: "1 / -1" }}>Furniture &amp; fittings included<input className="rt-input" value={f.furnishing} onChange={set("furnishing")} placeholder="e.g. 2 beds, wardrobe, AC, geyser" /></label>
        <label className="rt-field" style={{ gridColumn: "1 / -1" }}>Anything else agreed<textarea className="rt-textarea" rows={3} value={f.extra_terms} onChange={set("extra_terms")} placeholder="e.g. no pets, guests allowed up to 3 nights, parking for one bike" /></label>
      </div>
      {error && <p role="alert" className="rt-sub" style={{ color: "#b91c1c" }}>{error}</p>}
      <div><button className="rt-btn rt-btn-primary" disabled={busy || !status?.enabled}>{busy ? `Writing your draft… ${secs}s` : "Create draft"}</button></div>
      <WaitNote busy={busy} secs={secs} />
    </form>
  );
}

function DraftResult({ c, onUpdate }: { c: AgreementCase; onUpdate: (c: AgreementCase) => void }) {
  const [text, setText] = useState(c.draft_text || "");
  const [saved, setSaved] = useState("");
  useEffect(() => {
    setText(c.draft_text || "");
  }, [c.draft_text]);
  const save = async () => {
    const r = await apiSaveDraft(c.id, text);
    if (r.data) { onUpdate(r.data); setSaved("Saved"); setTimeout(() => setSaved(""), 2000); }
    else setSaved(r.error || "Couldn't save");
  };
  const download = (kind: "doc" | "txt") => {
    const safe = c.title.replace(/[^\w\- ]+/g, "").trim() || "agreement";
    const blob = kind === "txt"
      ? new Blob([text], { type: "text/plain;charset=utf-8" })
      : new Blob([`<html><head><meta charset="utf-8"><title>${safe}</title></head><body style="font-family:'Times New Roman';font-size:12pt;white-space:pre-wrap">${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</body></html>`], { type: "application/msword" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${safe}.${kind}`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const a = c.analysis || {};
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div className="rt-card">
        <div className="rt-row">
          <h3 className="rt-h3">{c.title}</h3>
          <div className="rt-actions">
            {saved && <span className="rt-sub">{saved}</span>}
            <button className="rt-btn" onClick={save} disabled={text === c.draft_text}>Save edits</button>
            <button className="rt-btn" onClick={() => download("doc")}>Download Word</button>
            <button className="rt-btn" onClick={() => download("txt")}>Download text</button>
          </div>
        </div>
        <textarea className="rt-textarea ag-draft" value={text} onChange={(e) => setText(e.target.value)} aria-label="Agreement draft" />
      </div>
      {((a.blanks_to_fill || []).length > 0 || (a.points_to_check || []).length > 0) && (
        <div className="ag-two">
          {(a.blanks_to_fill || []).length > 0 && <div className="rt-card"><h3 className="rt-h3">Still to fill in</h3><ul className="ag-list">{(a.blanks_to_fill || []).map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
          {(a.points_to_check || []).length > 0 && <div className="rt-card"><h3 className="rt-h3">Check before signing</h3><ul className="ag-list">{(a.points_to_check || []).map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
        </div>
      )}
      <div className="rt-card">
        <h3 className="rt-h3">Discuss or change the draft</h3>
        <Chat c={c} onUpdate={onUpdate} placeholder="e.g. Make the notice period 2 months and add a clause about painting at move-out" />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- main
export default function AgreementAssistant({ mode, region, role, userName }: { mode: "review" | "draft"; region: string; role: PaperRole; userName: string }) {
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [cases, setCases] = useState<AgreementCase[] | null>(null);
  const [current, setCurrent] = useState<AgreementCase | null>(null);
  const [tenancies, setTenancies] = useState<TenancyData[]>([]);

  const load = useCallback(() => {
    apiAgreementStatus().then((r) => setStatus(r.data));
    apiMyAgreements().then((r) => setCases(r.data || []));
  }, []);
  useEffect(load, [load]);
  useEffect(() => {
    apiMyTenancies().then((r) => setTenancies((r.data || []).filter((t) => ["active", "ended", "proposed"].includes(t.status))));
  }, []);
  useEffect(() => { setCurrent(null); }, [mode]);

  const mine = (cases || []).filter((c) => c.kind === mode);
  const open = async (id: string) => {
    const r = await apiAgreement(id);
    if (r.data) setCurrent(r.data);
  };
  const remove = async (id: string) => {
    if (!window.confirm("Delete this agreement and its conversation? This can't be undone.")) return;
    await apiDeleteAgreement(id);
    if (current?.id === id) setCurrent(null);
    load();
  };
  const update = (c: AgreementCase) => { setCurrent(c); load(); };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <NotReady status={status} />
      <div className="rt-notice" role="note">{status?.disclaimer || "AI explanations are general information, not legal advice."}</div>

      {mine.length > 0 && (
        <div className="ag-history">
          <span className="rt-sub">Your {mode === "review" ? "reviews" : "drafts"}:</span>
          {mine.map((c) => (
            <span key={c.id} className={`ag-chip ${current?.id === c.id ? "active" : ""}`}>
              <button type="button" onClick={() => open(c.id)}>{c.title.length > 40 ? c.title.slice(0, 38) + "…" : c.title}</button>
              <button type="button" aria-label={`Delete ${c.title}`} onClick={() => remove(c.id)}>×</button>
            </span>
          ))}
          {current && <button className="rt-btn rt-btn-link" onClick={() => setCurrent(null)}>+ New</button>}
        </div>
      )}

      {current ? (
        current.kind === "review" ? <ReviewResult c={current} onUpdate={update} tenancies={tenancies} /> : <DraftResult c={current} onUpdate={update} />
      ) : mode === "review" ? (
        <ReviewUpload region={region} status={status} onCreated={update} />
      ) : (
        <DraftForm region={region} status={status} onCreated={update} defaultOwner={role === "owner" ? userName : ""} />
      )}
    </div>
  );
}
