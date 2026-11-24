"use client";

import React, { useEffect, useState } from "react";
import { getCurrentUser, UserSession, updateSessionProviderProfile } from "@/lib/auth";
import { isApiMode, apiUpdateProviderProfile, ProviderProfile } from "@/lib/api";
import { PROVIDER_CORRIDORS } from "@/lib/constants";

const BROKER_CORRIDORS = PROVIDER_CORRIDORS;

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "0.75rem",
  fontWeight: 600,
  textTransform: "uppercase",
  color: "#555146",
  marginBottom: "0.25rem",
};

export default function BrokerProfilePage() {
  const [user, setUser] = useState<UserSession | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProviderProfile>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const session = getCurrentUser();
    setUser(session);
    setForm({ ...(session?.providerProfile || {}), phone: session?.providerProfile?.phone || session?.phone || "" });
  }, []);

  if (!user) return null;
  const profile = user.providerProfile || {};
  const repName = user.name.replace(/\s*\(.*\)/, "");
  const corridors = (profile.corridors as string[]) || [];

  const set = (key: keyof ProviderProfile, value: unknown) => setForm((f) => ({ ...f, [key]: value }));
  const toggleCorridor = (c: string) => {
    const current = (form.corridors as string[]) || [];
    set("corridors", current.includes(c) ? current.filter((x) => x !== c) : [...current, c]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (!form.agencyName?.toString().trim()) return setMessage({ ok: false, text: "Agency name is required." });
    if (!(form.corridors as string[])?.length) return setMessage({ ok: false, text: "Pick at least one corridor." });
    setSaving(true);
    try {
      const cleaned: ProviderProfile = {
        ...form,
        agencyName: form.agencyName?.toString().trim(),
        reraNumber: form.reraNumber?.toString().trim(),
        phone: form.phone?.toString().trim(),
      };
      if (isApiMode()) {
        const res = await apiUpdateProviderProfile(cleaned);
        if (!res.data) throw new Error(res.error || "Could not save your profile.");
        updateSessionProviderProfile(res.data.provider_profile ?? cleaned);
      } else {
        updateSessionProviderProfile(cleaned);
      }
      setUser(getCurrentUser());
      setEditing(false);
      setMessage({ ok: true, text: "Profile saved." });
      window.dispatchEvent(new CustomEvent("settlemate_profile_updated"));
    } catch (err: any) {
      setMessage({ ok: false, text: err?.message || "Could not save your profile." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="owner-container">
      <div className="owner-hero-header">
        <div>
          <span className="owner-eyebrow">Agency Credentials & Settings</span>
          <h1 className="owner-title">Broker Agency Profile</h1>
          <p className="owner-subtitle">Relocators see these details on your introductions and listings.</p>
        </div>
        {!editing && (
          <button onClick={() => { setEditing(true); setMessage(null); }} className="owner-btn-primary">
            Edit Profile
          </button>
        )}
      </div>

      {message && (
        <div role={message.ok ? "status" : "alert"} style={{ maxWidth: 680, marginBottom: "1rem", padding: "0.65rem 0.85rem", borderRadius: 3, fontSize: "0.875rem", background: message.ok ? "#ecfdf5" : "#fef2f2", color: message.ok ? "#065f46" : "#b91c1c", border: `1px solid ${message.ok ? "#a7f3d0" : "#fecaca"}` }}>
          {message.text}
        </div>
      )}

      <div className="owner-card" style={{ maxWidth: 680 }}>
        {editing ? (
          <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <div className="owner-form-group">
              <label className="owner-form-label" htmlFor="bp-agency">Agency / Firm Name *</label>
              <input id="bp-agency" className="owner-form-input" value={(form.agencyName as string) || ""} onChange={(e) => set("agencyName", e.target.value)} />
            </div>
            <div className="owner-form-row">
              <div className="owner-form-group">
                <label className="owner-form-label" htmlFor="bp-rera">RERA Registration Number</label>
                <input id="bp-rera" className="owner-form-input" value={(form.reraNumber as string) || ""} onChange={(e) => set("reraNumber", e.target.value)} placeholder="e.g. DLRERA2024A00918" />
              </div>
              <div className="owner-form-group">
                <label className="owner-form-label" htmlFor="bp-phone">Contact Phone</label>
                <input id="bp-phone" type="tel" className="owner-form-input" value={(form.phone as string) || ""} onChange={(e) => set("phone", e.target.value)} placeholder="Shared only after a relocator connects" />
              </div>
            </div>
            <div className="owner-form-group">
              <span className="owner-form-label">Operating Corridors *</span>
              <div className="owner-amenities-checkboxes">
                {BROKER_CORRIDORS.map((c) => (
                  <label key={c} className="owner-checkbox-label">
                    <input type="checkbox" checked={((form.corridors as string[]) || []).includes(c)} onChange={() => toggleCorridor(c)} />
                    <span>{c}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="owner-form-row">
              <div className="owner-form-group">
                <label className="owner-form-label" htmlFor="bp-inv">Inventory Size</label>
                <select id="bp-inv" className="owner-form-select" value={(form.inventorySize as string) || "1–5 properties"} onChange={(e) => set("inventorySize", e.target.value)}>
                  {["1–5 properties", "6–20 properties", "21–50 properties", "50+ properties"].map((o) => <option key={o}>{o}</option>)}
                </select>
              </div>
              <div className="owner-form-group">
                <label className="owner-form-label" htmlFor="bp-hours">Visit Hours</label>
                <input id="bp-hours" className="owner-form-input" value={(form.visitHours as string) || ""} onChange={(e) => set("visitHours", e.target.value)} placeholder="10:00 AM – 7:00 PM (All days)" />
              </div>
            </div>
            <div className="owner-modal-actions">
              <button type="button" className="owner-btn-secondary" disabled={saving} onClick={() => { setEditing(false); setForm({ ...(user.providerProfile || {}), phone: user.providerProfile?.phone || user.phone || "" }); }}>
                Cancel
              </button>
              <button type="submit" className="owner-btn-primary" disabled={saving}>{saving ? "Saving..." : "Save Profile"}</button>
            </div>
          </form>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
            <div>
              <span style={labelStyle}>Broker Representative</span>
              <div style={{ fontSize: "1.125rem", fontWeight: 600, color: "var(--navy)" }}>{repName}</div>
            </div>
            <div>
              <span style={labelStyle}>Agency Name</span>
              <div style={{ fontSize: "1rem", fontWeight: 500, color: "var(--navy)" }}>{(profile.agencyName as string) || "Not set"}</div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <span style={labelStyle}>Email</span>
                <div style={{ fontSize: "0.9375rem", color: "var(--navy)" }}>{user.email}</div>
              </div>
              <div>
                <span style={labelStyle}>Phone</span>
                <div style={{ fontSize: "0.9375rem", color: "var(--navy)" }}>{(profile.phone as string) || user.phone || "Not set"}</div>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <span style={labelStyle}>RERA Registration</span>
                <div style={{ fontSize: "0.9375rem", fontWeight: 600, color: profile.reraNumber ? "#065f46" : "#92400e" }}>
                  {(profile.reraNumber as string) || "Not provided"}
                </div>
              </div>
              <div>
                <span style={labelStyle}>Visit Hours</span>
                <div style={{ fontSize: "0.9375rem", color: "var(--navy)" }}>{(profile.visitHours as string) || "Not set"}</div>
              </div>
            </div>
            <div>
              <span style={labelStyle}>Operating Corridors</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                {corridors.length ? corridors.map((c) => <span key={c} className="owner-amenity-tag">{c}</span>) : <span style={{ color: "#666" }}>Not set</span>}
              </div>
            </div>
            <div style={{ borderTop: "1px solid #eee", paddingTop: "1rem" }}>
              <h4 style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--navy)", marginBottom: "0.35rem" }}>How introductions work</h4>
              <p style={{ fontSize: "0.8125rem", color: "#666", lineHeight: 1.5 }}>
                Relocators connect with you by mutual consent. Once a request is accepted on either side, chat opens for
                both of you and your phone number becomes visible to that relocator.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
