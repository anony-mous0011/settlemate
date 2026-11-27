"use client";

import React, { useCallback, useEffect, useState } from "react";
import { TenancyData, apiMyTenancies } from "@/lib/rental";
import {
  Citation,
  ChecklistTemplateView,
  Faq,
  Jurisdiction,
  MyChecklist,
  PaperRole,
  SOURCE_TYPE_LABELS,
  SearchResult,
  TOPIC_LABELS,
  apiChecklistTemplate,
  apiDeleteChecklist,
  apiJurisdictions,
  apiMyChecklists,
  apiPaperFaqs,
  apiPaperSearch,
  apiPaperSources,
  apiStartChecklist,
  apiTickItem,
} from "@/lib/paperwork";
import AgreementAssistant from "./AgreementAssistant";
import { getCurrentUser } from "@/lib/auth";
import "../rental/rental.css";
import "./paperwork.css";

const REGION_KEY = "settlemate_paperwork_region";
const ROLE_WORD: Record<PaperRole, string> = { tenant: "tenants", owner: "owners", broker: "brokers" };

function fmt(v?: string | null) {
  if (!v) return "";
  const d = new Date(v);
  return isNaN(d.getTime()) ? v : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** Where an answer comes from: always visible, always linked. */
function CitationLine({ c }: { c: Citation }) {
  return (
    <div className="pw-cite">
      <span className={`rt-pill ${c.official ? "rt-pill-success" : "rt-pill-neutral"}`}>
        {c.official ? "Official source" : "General guidance"}
      </span>
      <a href={c.url} target="_blank" rel="noopener noreferrer">{c.title}</a>
      {c.section && <span>· {c.section}</span>}
      <span className="rt-sub">
        {SOURCE_TYPE_LABELS[c.source_type] || c.source_type}
        {c.department ? ` · ${c.department}` : ""} · {c.jurisdiction_name}
        {c.last_verified_at ? ` · checked by SettleMate ${fmt(c.last_verified_at)}` : ""}
      </span>
    </div>
  );
}

function FaqCard({ f }: { f: Faq }) {
  return (
    <article className="rt-card pw-faq">
      <h3 className="rt-h3">{f.question}</h3>
      <p className="pw-answer">{f.answer}</p>
      {f.quote && <blockquote className="pw-quote">&ldquo;{f.quote}&rdquo;</blockquote>}
      <CitationLine c={f.citation} />
    </article>
  );
}

/** FTS snippet marks matches with [[ ]]; render them as <mark> without using innerHTML. */
function Highlighted({ text }: { text: string }) {
  const parts = text.split(/(\[\[.*?\]\])/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("[[") && p.endsWith("]]") ? <mark key={i}>{p.slice(2, -2)}</mark> : <React.Fragment key={i}>{p}</React.Fragment>
      )}
    </>
  );
}

function PassageCard({ p }: { p: SearchResult["passages"][number] }) {
  const [open, setOpen] = useState(false);
  return (
    <article className="rt-card">
      <p className="pw-excerpt">
        {open || !p.highlight ? p.excerpt : <Highlighted text={p.highlight} />}
      </p>
      {p.highlight && (
        <button type="button" className="rt-btn rt-btn-link" style={{ alignSelf: "flex-start", fontSize: "0.78rem" }} onClick={() => setOpen((o) => !o)}>
          {open ? "Show less" : "Show the full passage"}
        </button>
      )}
      <CitationLine c={p.citation} />
    </article>
  );
}

// ---------- checklists ----------
function ChecklistCard({ c, onChange }: { c: MyChecklist; onChange: (next: MyChecklist | null) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const tick = async (key: string, done: boolean) => {
    setBusy(key);
    setError("");
    const r = await apiTickItem(c.id, key, done);
    setBusy(null);
    if (r.data) onChange(r.data);
    else setError(r.error || "Couldn't save.");
  };
  const remove = async () => {
    if (!window.confirm("Remove this checklist? Ticks will be lost.")) return;
    const r = await apiDeleteChecklist(c.id);
    if (r.error) setError(r.error);
    else onChange(null);
  };
  const pct = c.total ? Math.round((c.done / c.total) * 100) : 0;
  return (
    <div className="rt-card">
      <div className="rt-row">
        <div>
          <h3 className="rt-h3">{c.template.title}</h3>
          <p className="rt-muted">
            {c.template.jurisdiction_name}
            {c.shared && c.tenancy ? ` · shared with everyone on “${c.tenancy.title || "your tenancy"}”` : " · just for you"}
          </p>
        </div>
        <span className="rt-sub">{c.done} of {c.total} done</span>
      </div>
      <div className="pw-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Checklist progress">
        <span style={{ width: `${pct}%` }} />
      </div>
      <ul className="pw-items">
        {c.items.map((i) => (
          <li key={i.key}>
            <label className="pw-item">
              <input type="checkbox" checked={Boolean(i.done)} disabled={busy === i.key} onChange={(e) => tick(i.key, e.target.checked)} />
              <span>
                <span className={i.done ? "pw-done" : ""}>{i.label}</span>
                {i.detail && <span className="rt-sub" style={{ display: "block" }}>{i.detail}</span>}
                {i.done && i.done_by && <span className="rt-sub" style={{ display: "block" }}>Done by {i.done_by}{i.done_at ? ` on ${fmt(i.done_at)}` : ""}</span>}
                {i.citation ? (
                  <a className="pw-item-src" href={i.citation.url} target="_blank" rel="noopener noreferrer">
                    Source: {i.citation.title}{i.citation.section ? `, ${i.citation.section}` : ""}
                  </a>
                ) : (
                  <span className="rt-sub" style={{ display: "block" }}>Practical tip</span>
                )}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="rt-sub" style={{ color: "#b91c1c" }}>{error}</p>}
      {c.mine && (
        <div><button type="button" className="rt-btn rt-btn-link" style={{ fontSize: "0.75rem", color: "var(--text-subtle)" }} onClick={remove}>Remove checklist</button></div>
      )}
    </div>
  );
}

function Checklists({ region, role }: { region: string; role: PaperRole }) {
  const [template, setTemplate] = useState<ChecklistTemplateView | null | undefined>(undefined);
  const [mine, setMine] = useState<MyChecklist[] | null>(null);
  const [tenancies, setTenancies] = useState<TenancyData[]>([]);
  const [tenancyId, setTenancyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    apiChecklistTemplate(region, role).then((r) => setTemplate(r.data?.template ?? null));
    apiMyChecklists().then((r) => setMine(r.data || []));
  }, [region, role]);
  useEffect(load, [load]);
  useEffect(() => {
    apiMyTenancies().then((r) => setTenancies((r.data || []).filter((t) => ["proposed", "active", "ended"].includes(t.status))));
  }, []);

  const start = async () => {
    if (!template) return;
    setError("");
    const r = await apiStartChecklist(template.id, tenancyId || undefined);
    if (r.error) setError(r.error);
    load();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      {template === undefined ? <p className="rt-muted">Loading…</p> : template === null ? (
        <div className="rt-empty">
          There&rsquo;s no approved checklist for {ROLE_WORD[role]} in this region yet. SettleMate&rsquo;s team only publishes
          checklists after checking them against official sources.
        </div>
      ) : (
        <div className="rt-card">
          <div className="rt-row">
            <div>
              <h3 className="rt-h3">{template.title}</h3>
              <p className="rt-muted">{template.items.length} steps · version {template.version}{template.approved_at ? ` · approved ${fmt(template.approved_at)}` : ""}</p>
            </div>
          </div>
          <div className="rt-actions">
            {tenancies.length > 0 && (
              <label className="rt-field" style={{ fontWeight: 500 }}>
                Use it for
                <select className="rt-select" value={tenancyId} onChange={(e) => setTenancyId(e.target.value)}>
                  <option value="">Just me</option>
                  {tenancies.map((t) => (
                    <option key={t.id} value={t.id}>Shared: {t.property.title}</option>
                  ))}
                </select>
              </label>
            )}
            <button type="button" className="rt-btn rt-btn-primary" style={{ alignSelf: "flex-end" }} onClick={start}>Start checklist</button>
          </div>
          {tenancies.length > 0 && (
            <p className="rt-sub">A shared checklist is visible to everyone on that tenancy (tenant, owner or broker), so you can see who has done what.</p>
          )}
          {error && <p role="alert" className="rt-sub" style={{ color: "#b91c1c" }}>{error}</p>}
        </div>
      )}
      {mine === null ? null : mine.length === 0 ? null : (
        <>
          <h2 className="pw-h2">Your checklists</h2>
          {mine.map((c) => (
            <ChecklistCard key={c.id} c={c} onChange={(next) => setMine((list) => (list || []).flatMap((x) => (x.id !== c.id ? [x] : next ? [next] : [])))} />
          ))}
        </>
      )}
    </div>
  );
}

// ---------- main ----------
export default function PaperworkCopilot() {
  const [regions, setRegions] = useState<Jurisdiction[] | null>(null);
  const [role, setRole] = useState<PaperRole>("tenant");
  const [disclaimer, setDisclaimer] = useState("");
  const [region, setRegion] = useState("DL");
  const [tab, setTab] = useState<"review" | "draft" | "ask" | "faqs" | "checklist" | "sources">("review");
  const [userName, setUserName] = useState("");
  const [q, setQ] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [faqs, setFaqs] = useState<Faq[] | null>(null);
  const [sources, setSources] = useState<Citation[] | null>(null);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? window.localStorage.getItem(REGION_KEY) : null;
    if (saved) setRegion(saved);
    setUserName(getCurrentUser()?.name || "");
    const wanted = new URLSearchParams(window.location.search).get("tab");
    apiJurisdictions().then((r) => {
      if (!r.data) return setError(r.error || "Couldn't load regions.");
      setRegions(r.data.jurisdictions);
      setRole(r.data.my_role);
      // Tenants usually start by checking an agreement; owners and brokers by drafting one
      setTab(wanted === "review" || wanted === "draft" ? wanted : r.data.my_role === "tenant" ? "review" : "draft");
      setDisclaimer(r.data.disclaimer);
    });
  }, []);

  useEffect(() => {
    setResult(null);
    setFaqs(null);
    setSources(null);
    if (tab === "faqs") apiPaperFaqs(region, role).then((r) => setFaqs(r.data?.faqs || []));
    if (tab === "sources") apiPaperSources(region).then((r) => setSources(r.data || []));
  }, [region, role, tab]);

  const pickRegion = (code: string) => {
    setRegion(code);
    window.localStorage.setItem(REGION_KEY, code);
  };

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim().length < 2) return;
    setSearching(true);
    setError("");
    const r = await apiPaperSearch(q.trim(), region, role);
    setSearching(false);
    if (r.data) setResult(r.data);
    else setError(r.error || "Search failed.");
  };

  const current = regions?.find((x) => x.code === region);
  const national = regions?.find((x) => x.code === "IN");
  const coverage = (current?.sources || 0) + (region !== "IN" ? national?.sources || 0 : 0);

  return (
    <div className="rt-wrap">
      <header className="rt-head">
        <div className="rt-eyebrow">Paperwork</div>
        <h1 className="rt-title">Rent agreement &amp; paperwork</h1>
        <p className="rt-lead">
          Upload your rent agreement to understand every clause and get your tenancy verified, or draft a fair agreement to
          discuss with the other side. Official guidance comes only from sources our team has checked.
        </p>
      </header>

      <div className="rt-notice rt-warn" role="note">
        <strong>Not legal advice.</strong> {disclaimer || "This is general information from official sources, not legal advice."}
      </div>

      <div className="pw-toolbar">
        <label className="rt-field" style={{ fontWeight: 500 }}>
          Where is the flat?
          <select className="rt-select" value={region} onChange={(e) => pickRegion(e.target.value)}>
            {(regions || [{ code: "DL", name: "Delhi" } as Jurisdiction]).map((j) => (
              <option key={j.code} value={j.code}>{j.name}</option>
            ))}
          </select>
        </label>
        <label className="rt-field" style={{ fontWeight: 500 }}>
          I&rsquo;m the
          <select className="rt-select" value={role} onChange={(e) => setRole(e.target.value as PaperRole)}>
            <option value="tenant">Tenant</option>
            <option value="owner">Owner</option>
            <option value="broker">Broker</option>
          </select>
        </label>
        {regions && (
          <p className="rt-sub" style={{ alignSelf: "flex-end", margin: 0 }}>
            {coverage === 0
              ? "No sources have been checked for this region yet."
              : `${coverage} checked source${coverage === 1 ? "" : "s"} for ${current?.name}${region !== "IN" && national?.sources ? " (including national)" : ""}.`}
          </p>
        )}
      </div>

      <div className="rt-tabs" role="tablist">
        {([["review", "Review my agreement"], ["draft", "Draft an agreement"], ["ask", "Official guidance"], ["faqs", "Common questions"], ["checklist", "Checklist"], ["sources", "Sources"]] as const).map(([k, l]) => (
          <button key={k} className="rt-tab" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {(tab === "review" || tab === "draft") && <AgreementAssistant mode={tab} region={region} role={role} userName={userName} />}

      {tab === "ask" && (
        <>
          <form onSubmit={ask} className="pw-ask">
            <label htmlFor="pw-q" className="sr-only">Your question</label>
            <input id="pw-q" className="rt-input" value={q} onChange={(e) => setQ(e.target.value)} maxLength={300}
              placeholder="e.g. How much security deposit can the owner ask for?" />
            <button type="submit" className="rt-btn rt-btn-primary" disabled={searching || q.trim().length < 2}>
              {searching ? "Searching…" : "Search"}
            </button>
          </form>
          <p className="rt-sub" style={{ marginTop: "-0.5rem" }}>We don&rsquo;t save your questions. Don&rsquo;t type personal details like ID numbers.</p>
          {error && <p role="alert" className="rt-muted" style={{ color: "#b91c1c" }}>{error}</p>}
          {result && (
            <section aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              {!result.verified ? (
                <div className="rt-card pw-unverified">
                  <h3 className="rt-h3">We couldn&rsquo;t verify this</h3>
                  <p className="rt-muted">{result.message}</p>
                </div>
              ) : (
                <>
                  {result.faqs.length > 0 && <h2 className="pw-h2">Answers checked by our team</h2>}
                  {result.faqs.map((f) => <FaqCard key={f.id} f={f} />)}
                  {result.passages.length > 0 && (
                    <>
                      <h2 className="pw-h2">Relevant passages from the sources</h2>
                      <p className="rt-sub" style={{ marginTop: "-0.5rem" }}>Quoted word for word. Read the full source before relying on it.</p>
                    </>
                  )}
                  {result.passages.map((p) => <PassageCard key={p.id} p={p} />)}
                </>
              )}
            </section>
          )}
        </>
      )}

      {tab === "faqs" && (
        faqs === null ? <p className="rt-muted">Loading…</p>
          : faqs.length === 0 ? <div className="rt-empty">No checked answers for {ROLE_WORD[role]} in {current?.name || region} yet.</div>
          : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              {Object.entries(faqs.reduce<Record<string, Faq[]>>((acc, f) => {
                const k = f.topic ? TOPIC_LABELS[f.topic] || f.topic : "Other";
                (acc[k] = acc[k] || []).push(f);
                return acc;
              }, {})).map(([topic, list]) => (
                <section key={topic} style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                  <h2 className="pw-h2">{topic}</h2>
                  {list.map((f) => <FaqCard key={f.id} f={f} />)}
                </section>
              ))}
            </div>
          )
      )}

      {tab === "checklist" && <Checklists region={region} role={role} />}

      {tab === "sources" && (
        sources === null ? <p className="rt-muted">Loading…</p>
          : sources.length === 0 ? <div className="rt-empty">No sources have been checked for {current?.name || region} yet.</div>
          : (
            <div className="rt-card">
              <p className="rt-muted">Everything in this guide comes from these documents. Our team re-checks them and marks old ones as outdated.</p>
              <ul className="pw-sources">
                {sources.map((s) => <li key={s.source_id}><CitationLine c={s} /></li>)}
              </ul>
            </div>
          )
      )}
    </div>
  );
}
