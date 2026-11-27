"use client";

import React, { useCallback, useEffect, useState } from "react";
import { adminGet, adminPost, adminPut } from "@/lib/api";
import { SOURCE_TYPE_LABELS, TOPIC_LABELS } from "@/lib/paperwork";
import { Empty, ReasonDialog, StatusPill, fmtDate } from "@/components/admin/ui";

type Tab = "sources" | "faqs" | "checklists";
type Meta = { jurisdictions: Record<string, string>; source_types: string[]; topics: string[]; audiences: string[] };
type Pending = { path: string; title: string; danger?: boolean; after: () => void } | null;

const ACTIONS: Record<string, { action: string; label: string; danger?: boolean }[]> = {
  draft: [{ action: "submit", label: "Send for review" }],
  rejected: [{ action: "submit", label: "Send for review again" }],
  pending_review: [{ action: "approve", label: "Approve" }, { action: "reject", label: "Reject", danger: true }],
  approved: [{ action: "mark-outdated", label: "Mark outdated", danger: true }],
};

const emptySource = { title: "", jurisdiction_code: "DL", department: "", source_type: "act", is_official: true, topics: [] as string[], source_url: "", effective_date: "" };
const emptyFaq = { jurisdiction_code: "DL", audience: "all", topic: "", question: "", answer: "", source_id: "", source_quote: "", section_ref: "" };
const emptyTpl = { jurisdiction_code: "DL", role: "tenant", title: "", items: [{ key: "", label: "", detail: "", source_id: "" }] };

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
      <span className="adm-label" style={{ margin: 0 }}>{label}</span>
      {children}
      {hint && <span className="adm-sub">{hint}</span>}
    </label>
  );
}

const grid: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.75rem" };

export default function PaperworkLibraryPage() {
  const [tab, setTab] = useState<Tab>("sources");
  const [meta, setMeta] = useState<Meta | null>(null);
  const [overview, setOverview] = useState<Record<string, number | string> | null>(null);
  const [sources, setSources] = useState<any[] | null>(null);
  const [faqs, setFaqs] = useState<any[] | null>(null);
  const [tpls, setTpls] = useState<any[] | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState("");

  // editors
  const [srcForm, setSrcForm] = useState<typeof emptySource & { id?: string } | null>(null);
  const [textFor, setTextFor] = useState<{ id: string; title: string; text: string } | null>(null);
  const [openSource, setOpenSource] = useState<any | null>(null);
  const [faqForm, setFaqForm] = useState<typeof emptyFaq & { id?: string } | null>(null);
  const [tplForm, setTplForm] = useState<typeof emptyTpl & { id?: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const loadOverview = useCallback(() => { adminGet<Record<string, number | string>>("/paperwork/overview").then((r) => setOverview(r.data)); }, []);
  const loadSources = useCallback(() => { adminGet<any[]>("/paperwork/sources").then((r) => setSources(r.data || [])); }, []);
  const loadFaqs = useCallback(() => { adminGet<any[]>("/paperwork/faqs").then((r) => setFaqs(r.data || [])); }, []);
  const loadTpls = useCallback(() => { adminGet<any[]>("/paperwork/checklist-templates").then((r) => setTpls(r.data || [])); }, []);
  const reloadAll = useCallback(() => { loadOverview(); loadSources(); loadFaqs(); loadTpls(); }, [loadOverview, loadSources, loadFaqs, loadTpls]);

  useEffect(() => {
    adminGet<Meta>("/paperwork/meta").then((r) => setMeta(r.data));
    reloadAll();
  }, [reloadAll]);

  const save = async (fn: () => Promise<{ error: string | null }>, done: () => void) => {
    setSaving(true);
    setError("");
    const r = await fn();
    setSaving(false);
    if (r.error) return setError(r.error);
    done();
    reloadAll();
  };

  const regions = meta ? Object.entries(meta.jurisdictions) : [["DL", "Delhi"]];
  const approvedSources = (sources || []).filter((s) => s.status === "approved");

  const workflowButtons = (kind: "sources" | "faqs", item: any) =>
    (ACTIONS[item.status] || []).map((a) => (
      <button key={a.action} className={`adm-btn ${a.danger ? "adm-btn-danger" : a.action === "approve" ? "adm-btn-success" : ""}`}
        onClick={() => setPending({ path: `/paperwork/${kind}/${item.id}/${a.action}`, title: `${a.label}: ${item.title || item.question}`, danger: a.danger, after: reloadAll })}>
        {a.label}
      </button>
    ));

  const tiles: [string, string][] = [
    ["Sources to review", "sources_pending"], ["Approved sources", "sources_approved"],
    ["FAQs to review", "faqs_pending"], ["Approved FAQs", "faqs_approved"],
    ["Draft checklists", "checklists_draft"], ["Live checklists", "checklists_approved"],
  ];

  return (
    <>
      <div className="adm-page-head">
        <div>
          <span className="adm-eyebrow">Paperwork guide</span>
          <h1 className="adm-h1">Paperwork library</h1>
          <p className="adm-muted">
            Everything users see in the Paperwork guide comes from here. Add only official sources (government acts, rules,
            notifications, official portals) with their https link, paste their text, and approve after checking it.
            Nothing is generated: users get your approved answers and word-for-word passages, or &ldquo;we couldn&rsquo;t verify this&rdquo;.
            Don&rsquo;t add blogs as official sources.
          </p>
        </div>
      </div>

      <div className="adm-metrics">
        {tiles.map(([label, key]) => (
          <div key={key} className="adm-metric">
            <div className="adm-metric-label">{label}</div>
            <div className={`adm-metric-value ${overview && overview[key] && /pending|draft/.test(key) ? "warn" : ""}`}>{overview ? overview[key] ?? 0 : "…"}</div>
          </div>
        ))}
      </div>

      <div className="adm-tabs" role="tablist">
        {([["sources", "Sources"], ["faqs", "Answers (FAQs)"], ["checklists", "Checklists"]] as [Tab, string][]).map(([t, l]) => (
          <button key={t} className="adm-tab" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{l}</button>
        ))}
      </div>
      {error && <p className="adm-error" role="alert" style={{ marginBottom: "1rem" }}>{error}</p>}

      {/* ---------------- sources ---------------- */}
      {tab === "sources" && (
        <>
          <div className="adm-filters"><button className="adm-btn adm-btn-primary" onClick={() => { setError(""); setSrcForm({ ...emptySource }); }}>+ Add source</button></div>
          {srcForm && (
            <div className="adm-panel"><div className="adm-panel-body">
              <h2 className="adm-strong" style={{ marginTop: 0 }}>{srcForm.id ? "Edit source" : "New source"}</h2>
              {srcForm.id && <p className="adm-sub">Saving changes sends an approved source back to draft so it&rsquo;s checked again.</p>}
              <div style={grid}>
                <Field label="Title *"><input className="adm-input" value={srcForm.title} onChange={(e) => setSrcForm({ ...srcForm, title: e.target.value })} placeholder="Model Tenancy Act, 2021" /></Field>
                <Field label="Region *">
                  <select className="adm-select" value={srcForm.jurisdiction_code} onChange={(e) => setSrcForm({ ...srcForm, jurisdiction_code: e.target.value })}>
                    {regions.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
                  </select>
                </Field>
                <Field label="Type *">
                  <select className="adm-select" value={srcForm.source_type} onChange={(e) => setSrcForm({ ...srcForm, source_type: e.target.value, is_official: e.target.value !== "guidance" })}>
                    {(meta?.source_types || Object.keys(SOURCE_TYPE_LABELS)).map((t) => <option key={t} value={t}>{SOURCE_TYPE_LABELS[t] || t}</option>)}
                  </select>
                </Field>
                <Field label="Department"><input className="adm-input" value={srcForm.department} onChange={(e) => setSrcForm({ ...srcForm, department: e.target.value })} placeholder="Ministry of Housing and Urban Affairs" /></Field>
                <Field label="Official link (https) *"><input className="adm-input" value={srcForm.source_url} onChange={(e) => setSrcForm({ ...srcForm, source_url: e.target.value })} placeholder="https://…gov.in/…" /></Field>
                <Field label="Effective date"><input className="adm-input" type="date" value={srcForm.effective_date} onChange={(e) => setSrcForm({ ...srcForm, effective_date: e.target.value })} /></Field>
              </div>
              <label className="adm-label" style={{ display: "flex", gap: "0.4rem", alignItems: "center", fontWeight: 500 }}>
                <input type="checkbox" checked={srcForm.is_official} onChange={(e) => setSrcForm({ ...srcForm, is_official: e.target.checked })} />
                This is an official government source (untick for general guidance, which users see labelled as such)
              </label>
              <span className="adm-label">Topics</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem 0.9rem" }}>
                {(meta?.topics || Object.keys(TOPIC_LABELS)).map((t) => (
                  <label key={t} style={{ fontSize: "0.8rem", display: "flex", gap: "0.3rem", alignItems: "center" }}>
                    <input type="checkbox" checked={srcForm.topics.includes(t)}
                      onChange={(e) => setSrcForm({ ...srcForm, topics: e.target.checked ? [...srcForm.topics, t] : srcForm.topics.filter((x) => x !== t) })} />
                    {TOPIC_LABELS[t] || t}
                  </label>
                ))}
              </div>
              <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem" }}>
                <button className="adm-btn" onClick={() => setSrcForm(null)} disabled={saving}>Cancel</button>
                <button className="adm-btn adm-btn-primary" disabled={saving} onClick={() => {
                  const { id, ...body } = srcForm;
                  const payload = { ...body, department: body.department || null, effective_date: body.effective_date || null };
                  save(() => (id ? adminPut(`/paperwork/sources/${id}`, payload) : adminPost("/paperwork/sources", payload)), () => setSrcForm(null));
                }}>{saving ? "Saving…" : "Save source"}</button>
              </div>
            </div></div>
          )}

          {textFor && (
            <div className="adm-panel"><div className="adm-panel-body">
              <h2 className="adm-strong" style={{ marginTop: 0 }}>Paste the text of &ldquo;{textFor.title}&rdquo;</h2>
              <p className="adm-sub">
                Copy it from the official document. Put each section on its own heading line, like
                &ldquo;## Section 11 - Security deposit&rdquo;, so answers can cite the right section. This replaces the previous text.
              </p>
              <textarea className="adm-textarea" rows={14} value={textFor.text} onChange={(e) => setTextFor({ ...textFor, text: e.target.value })} />
              <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem" }}>
                <button className="adm-btn" onClick={() => setTextFor(null)} disabled={saving}>Cancel</button>
                <button className="adm-btn adm-btn-primary" disabled={saving || textFor.text.trim().length < 50}
                  onClick={() => save(() => adminPost(`/paperwork/sources/${textFor.id}/content`, { text: textFor.text }), () => setTextFor(null))}>
                  {saving ? "Saving…" : "Save text"}
                </button>
              </div>
            </div></div>
          )}

          <div className="adm-panel">
            {sources === null ? <Empty>Loading…</Empty> : sources.length === 0 ? (
              <Empty>No sources yet. The guide answers &ldquo;we couldn&rsquo;t verify this&rdquo; until you add and approve some.</Empty>
            ) : sources.map((s) => (
              <div key={s.id} style={{ padding: "1rem 1.1rem", borderBottom: "1px solid var(--border-light)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
                  <div>
                    <span className="adm-strong">{s.title}</span>
                    <div className="adm-sub">
                      {s.jurisdiction_name} · {SOURCE_TYPE_LABELS[s.source_type] || s.source_type}{s.is_official ? "" : " (guidance)"}
                      {s.department ? ` · ${s.department}` : ""} · {s.passages} passage{s.passages === 1 ? "" : "s"} (v{s.content_version})
                      {s.last_verified_at ? ` · approved ${fmtDate(s.last_verified_at)}` : ""}
                    </div>
                    <a href={s.source_url} target="_blank" rel="noopener noreferrer" className="adm-sub" style={{ textDecoration: "underline" }}>{s.source_url}</a>
                    {s.review_notes && <div className="adm-sub">Last note: {s.review_notes}</div>}
                  </div>
                  <StatusPill value={s.status} />
                </div>
                <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginTop: "0.5rem" }}>
                  <button className="adm-btn" onClick={() => { setError(""); setTextFor({ id: s.id, title: s.title, text: "" }); }}>{s.passages ? "Replace text" : "Paste text"}</button>
                  <button className="adm-btn" onClick={() => { setError(""); setSrcForm({ id: s.id, title: s.title, jurisdiction_code: s.jurisdiction_code, department: s.department || "", source_type: s.source_type, is_official: s.is_official, topics: s.topics, source_url: s.source_url, effective_date: s.effective_date || "" }); }}>Edit details</button>
                  {s.passages > 0 && <button className="adm-btn" onClick={() => adminGet<any>(`/paperwork/sources/${s.id}`).then((r) => setOpenSource(r.data))}>View passages</button>}
                  {workflowButtons("sources", s)}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ---------------- FAQs ---------------- */}
      {tab === "faqs" && (
        <>
          <div className="adm-filters">
            <button className="adm-btn adm-btn-primary" disabled={!sources?.length} onClick={() => { setError(""); setFaqForm({ ...emptyFaq }); }}>+ Write an answer</button>
            {!sources?.length && <span className="adm-sub">Add a source first. Every answer must cite one.</span>}
          </div>
          {faqForm && (
            <div className="adm-panel"><div className="adm-panel-body">
              <h2 className="adm-strong" style={{ marginTop: 0 }}>{faqForm.id ? "Edit answer" : "New answer"}</h2>
              <p className="adm-sub">Write in plain language and stick to what the source says. If you add a quote, it must appear word for word in the source&rsquo;s text.</p>
              <div style={grid}>
                <Field label="Region *">
                  <select className="adm-select" value={faqForm.jurisdiction_code} onChange={(e) => setFaqForm({ ...faqForm, jurisdiction_code: e.target.value })}>
                    {regions.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
                  </select>
                </Field>
                <Field label="Shown to">
                  <select className="adm-select" value={faqForm.audience} onChange={(e) => setFaqForm({ ...faqForm, audience: e.target.value })}>
                    <option value="all">Everyone</option><option value="tenant">Tenants</option><option value="owner">Owners</option><option value="broker">Brokers</option>
                  </select>
                </Field>
                <Field label="Topic">
                  <select className="adm-select" value={faqForm.topic} onChange={(e) => setFaqForm({ ...faqForm, topic: e.target.value })}>
                    <option value="">—</option>
                    {(meta?.topics || Object.keys(TOPIC_LABELS)).map((t) => <option key={t} value={t}>{TOPIC_LABELS[t] || t}</option>)}
                  </select>
                </Field>
                <Field label="Cited source *" hint="Sources for this region or All India.">
                  <select className="adm-select" value={faqForm.source_id} onChange={(e) => setFaqForm({ ...faqForm, source_id: e.target.value })}>
                    <option value="">Choose…</option>
                    {(sources || []).filter((s) => [faqForm.jurisdiction_code, "IN"].includes(s.jurisdiction_code)).map((s) => (
                      <option key={s.id} value={s.id}>{s.title} ({s.status.replace("_", " ")})</option>
                    ))}
                  </select>
                </Field>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", marginTop: "0.75rem" }}>
                <Field label="Question *"><input className="adm-input" value={faqForm.question} onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })} maxLength={300} /></Field>
                <Field label="Answer *"><textarea className="adm-textarea" rows={4} value={faqForm.answer} onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })} maxLength={4000} /></Field>
                <div style={grid}>
                  <Field label="Exact quote from the source"><textarea className="adm-textarea" rows={2} value={faqForm.source_quote} onChange={(e) => setFaqForm({ ...faqForm, source_quote: e.target.value })} /></Field>
                  <Field label="Section"><input className="adm-input" value={faqForm.section_ref} onChange={(e) => setFaqForm({ ...faqForm, section_ref: e.target.value })} placeholder="Section 11" /></Field>
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem" }}>
                <button className="adm-btn" onClick={() => setFaqForm(null)} disabled={saving}>Cancel</button>
                <button className="adm-btn adm-btn-primary" disabled={saving || !faqForm.source_id} onClick={() => {
                  const { id, ...b } = faqForm;
                  const payload = { ...b, topic: b.topic || null, source_quote: b.source_quote || null, section_ref: b.section_ref || null };
                  save(() => (id ? adminPut(`/paperwork/faqs/${id}`, payload) : adminPost("/paperwork/faqs", payload)), () => setFaqForm(null));
                }}>{saving ? "Saving…" : "Save answer"}</button>
              </div>
            </div></div>
          )}
          <div className="adm-panel">
            {faqs === null ? <Empty>Loading…</Empty> : faqs.length === 0 ? <Empty>No answers yet.</Empty> : faqs.map((f) => (
              <div key={f.id} style={{ padding: "1rem 1.1rem", borderBottom: "1px solid var(--border-light)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
                  <div>
                    <span className="adm-strong">{f.question}</span>
                    <div className="adm-sub">
                      {meta?.jurisdictions[f.jurisdiction_code] || f.jurisdiction_code} · for {f.audience === "all" ? "everyone" : `${f.audience}s`}
                      {f.topic ? ` · ${TOPIC_LABELS[f.topic] || f.topic}` : ""} · cites {f.source_title}
                      {f.source_status !== "approved" && <span style={{ color: "#92400e" }}> (source {String(f.source_status).replace("_", " ")}: hidden from users)</span>}
                    </div>
                  </div>
                  <StatusPill value={f.status} />
                </div>
                <p style={{ margin: "0.4rem 0", fontSize: "0.875rem", whiteSpace: "pre-wrap" }}>{f.answer}</p>
                {f.source_quote && <p className="adm-sub" style={{ fontStyle: "italic" }}>&ldquo;{f.source_quote}&rdquo;{f.section_ref ? ` (${f.section_ref})` : ""}</p>}
                <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                  <button className="adm-btn" onClick={() => { setError(""); setFaqForm({ id: f.id, jurisdiction_code: f.jurisdiction_code, audience: f.audience, topic: f.topic || "", question: f.question, answer: f.answer, source_id: f.source_id, source_quote: f.source_quote || "", section_ref: f.section_ref || "" }); }}>Edit</button>
                  {workflowButtons("faqs", f)}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ---------------- checklists ---------------- */}
      {tab === "checklists" && (
        <>
          <div className="adm-filters"><button className="adm-btn adm-btn-primary" onClick={() => { setError(""); setTplForm(JSON.parse(JSON.stringify(emptyTpl))); }}>+ New checklist</button></div>
          {tplForm && (
            <div className="adm-panel"><div className="adm-panel-body">
              <h2 className="adm-strong" style={{ marginTop: 0 }}>{tplForm.id ? "Edit checklist draft" : "New checklist"}</h2>
              <p className="adm-sub">Link a step to an approved source when it&rsquo;s a legal requirement. Steps without a source are shown as practical tips. Approving replaces the current live version for that region and role.</p>
              <div style={grid}>
                <Field label="Title *"><input className="adm-input" value={tplForm.title} onChange={(e) => setTplForm({ ...tplForm, title: e.target.value })} placeholder="Renting in Delhi: tenant checklist" /></Field>
                <Field label="Region *">
                  <select className="adm-select" value={tplForm.jurisdiction_code} onChange={(e) => setTplForm({ ...tplForm, jurisdiction_code: e.target.value })}>
                    {regions.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
                  </select>
                </Field>
                <Field label="For *">
                  <select className="adm-select" value={tplForm.role} onChange={(e) => setTplForm({ ...tplForm, role: e.target.value })}>
                    <option value="tenant">Tenants</option><option value="owner">Owners</option><option value="broker">Brokers</option>
                  </select>
                </Field>
              </div>
              <span className="adm-label">Steps</span>
              {tplForm.items.map((it, i) => (
                <div key={i} style={{ ...grid, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", padding: "0.5rem 0", borderTop: i ? "1px solid var(--border-light)" : "none" }}>
                  <input className="adm-input" placeholder="key e.g. police_verification" value={it.key} onChange={(e) => { const items = [...tplForm.items]; items[i] = { ...it, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") }; setTplForm({ ...tplForm, items }); }} />
                  <input className="adm-input" placeholder="Step shown to users *" value={it.label} onChange={(e) => { const items = [...tplForm.items]; items[i] = { ...it, label: e.target.value }; setTplForm({ ...tplForm, items }); }} />
                  <input className="adm-input" placeholder="More detail (optional)" value={it.detail} onChange={(e) => { const items = [...tplForm.items]; items[i] = { ...it, detail: e.target.value }; setTplForm({ ...tplForm, items }); }} />
                  <div style={{ display: "flex", gap: "0.3rem" }}>
                    <select className="adm-select" style={{ flex: 1, minWidth: 0 }} value={it.source_id} onChange={(e) => { const items = [...tplForm.items]; items[i] = { ...it, source_id: e.target.value }; setTplForm({ ...tplForm, items }); }}>
                      <option value="">Practical tip (no source)</option>
                      {approvedSources.filter((s) => [tplForm.jurisdiction_code, "IN"].includes(s.jurisdiction_code)).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                    </select>
                    {tplForm.items.length > 1 && <button className="adm-btn" aria-label="Remove step" onClick={() => setTplForm({ ...tplForm, items: tplForm.items.filter((_, j) => j !== i) })}>×</button>}
                  </div>
                </div>
              ))}
              <button className="adm-btn" style={{ marginTop: "0.4rem" }} onClick={() => setTplForm({ ...tplForm, items: [...tplForm.items, { key: "", label: "", detail: "", source_id: "" }] })}>+ Add step</button>
              <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem" }}>
                <button className="adm-btn" onClick={() => setTplForm(null)} disabled={saving}>Cancel</button>
                <button className="adm-btn adm-btn-primary" disabled={saving} onClick={() => {
                  const { id, ...b } = tplForm;
                  const payload = { ...b, items: b.items.map((x) => ({ key: x.key, label: x.label, detail: x.detail || null, source_id: x.source_id || null })) };
                  save(() => (id ? adminPut(`/paperwork/checklist-templates/${id}`, payload) : adminPost("/paperwork/checklist-templates", payload)), () => setTplForm(null));
                }}>{saving ? "Saving…" : "Save draft"}</button>
              </div>
            </div></div>
          )}
          <div className="adm-panel">
            {tpls === null ? <Empty>Loading…</Empty> : tpls.length === 0 ? <Empty>No checklists yet.</Empty> : tpls.map((t) => (
              <div key={t.id} style={{ padding: "1rem 1.1rem", borderBottom: "1px solid var(--border-light)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
                  <div>
                    <span className="adm-strong">{t.title}</span>
                    <div className="adm-sub">{meta?.jurisdictions[t.jurisdiction_code] || t.jurisdiction_code} · for {t.role}s · v{t.version}{t.approved_at ? ` · approved ${fmtDate(t.approved_at)}` : ""}</div>
                  </div>
                  <StatusPill value={t.status} />
                </div>
                <ol style={{ margin: "0.5rem 0", paddingLeft: "1.2rem", fontSize: "0.85rem" }}>
                  {t.items.map((i: any) => (
                    <li key={i.key}>{i.label}{" "}
                      <span className="adm-sub">{i.source_title ? `· ${i.source_title}${i.source_status !== "approved" ? ` (${String(i.source_status).replace("_", " ")})` : ""}` : "· practical tip"}</span>
                    </li>
                  ))}
                </ol>
                <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                  {t.status === "draft" && <button className="adm-btn" onClick={() => { setError(""); setTplForm({ id: t.id, jurisdiction_code: t.jurisdiction_code, role: t.role, title: t.title, items: t.items.map((i: any) => ({ key: i.key, label: i.label, detail: i.detail || "", source_id: i.source_id || "" })) }); }}>Edit</button>}
                  {t.status === "draft" && <button className="adm-btn adm-btn-success" onClick={() => setPending({ path: `/paperwork/checklist-templates/${t.id}/approve`, title: `Approve “${t.title}”?`, after: reloadAll })}>Approve</button>}
                  {t.status === "approved" && <button className="adm-btn adm-btn-danger" onClick={() => setPending({ path: `/paperwork/checklist-templates/${t.id}/retire`, title: `Retire “${t.title}”?`, danger: true, after: reloadAll })}>Retire</button>}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {openSource && (
        <div className="adm-overlay" role="dialog" aria-modal="true" onClick={() => setOpenSource(null)}>
          <div className="adm-dialog" style={{ maxWidth: 760, maxHeight: "85vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
            <h2 className="adm-dialog-title">{openSource.title}</h2>
            <p className="adm-sub">{openSource.chunks.length} passages, version {openSource.content_version}. This is exactly what users can be shown.</p>
            {openSource.chunks.map((c: any) => (
              <div key={c.id} style={{ borderTop: "1px solid var(--border-light)", padding: "0.6rem 0" }}>
                <div className="adm-sub">#{c.index + 1}{c.section_ref ? ` · ${c.section_ref}` : ""}</div>
                <p style={{ margin: "0.2rem 0 0", fontSize: "0.85rem", whiteSpace: "pre-wrap" }}>{c.content}</p>
              </div>
            ))}
            <div className="adm-dialog-actions"><button className="adm-btn" onClick={() => setOpenSource(null)}>Close</button></div>
          </div>
        </div>
      )}

      {pending && (
        <ReasonDialog
          title={pending.title}
          description="Your reason is stored in the audit log and can't be edited later."
          confirmLabel="Confirm"
          danger={pending.danger}
          onClose={() => setPending(null)}
          onConfirm={async (reason) => {
            const r = await adminPost(pending.path, { reason });
            if (r.error) throw new Error(r.error);
            pending.after();
          }}
        />
      )}
    </>
  );
}
