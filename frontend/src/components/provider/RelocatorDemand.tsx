"use client";

import React, { useEffect, useMemo, useState } from "react";
import VerifiedBadge from "@/components/verification/VerifiedBadge";
import Link from "next/link";
import { getCurrentUser, UserSession, DetailedUserProfile } from "@/lib/auth";
import { getFullProfile, sendConnectionRequest, ConnectionRequest } from "@/lib/connections";
import { useProviderInbox, useRelocatorDemand, Relocator } from "@/lib/providerInbox";
import { useProviderListings } from "@/lib/listings";

type Status = "none" | "sent" | "received" | "connected";

function displayName(user: UserSession) {
  return user.name.replace(/\s*\(.*\)/, "");
}

function introFor(user: UserSession, r: Relocator, listingTitle?: string) {
  const agency = (user.providerProfile?.agencyName as string | undefined) || user.name.match(/\((.+)\)/)?.[1];
  const who =
    user.role === "broker"
      ? `${displayName(user)}${agency ? ` from ${agency}` : ""} (Verified Broker)`
      : `${displayName(user)}, a direct property owner`;
  const flat = listingTitle ? `"${listingTitle}"` : "a verified flat";
  return `Hi ${r.name.split(" ")[0]}, I'm ${who}. I saw you're looking in ${r.location} for ${r.timeline}. I have ${flat} that fits your ${r.budget} budget. Happy to share details or arrange a visit!`;
}

export default function RelocatorDemand({ basePath }: { basePath: "/owner" | "/broker" }) {
  const [user, setUser] = useState<UserSession | null>(null);
  useEffect(() => setUser(getCurrentUser()), []);

  const { relocators, loading, error } = useRelocatorDemand(user);
  const { all, accept, decline } = useProviderInbox(user);
  const { listings } = useProviderListings(user);
  const activeListings = listings.filter((l) => l.status === "Active");

  const [search, setSearch] = useState("");
  const [connectTo, setConnectTo] = useState<Relocator | null>(null);
  const [profileOf, setProfileOf] = useState<Relocator | null>(null);
  const [profileDetails, setProfileDetails] = useState<DetailedUserProfile | null>(null);
  const [note, setNote] = useState("");
  const [listingId, setListingId] = useState("");
  const [sending, setSending] = useState(false);
  const [modalError, setModalError] = useState("");
  const [toast, setToast] = useState("");

  // Connection state per relocator, straight from the server-synced connection list
  const statusById = useMemo(() => {
    const map: Record<string, { status: Status; request: ConnectionRequest }> = {};
    if (!user) return map;
    all.forEach((c) => {
      const other = c.fromUserId === user.id ? c.toUserId : c.fromUserId;
      let status: Status = "none";
      if (c.status === "accepted") status = "connected";
      else if (c.status === "pending") status = c.fromUserId === user.id ? "sent" : "received";
      map[other] = { status, request: c };
    });
    return map;
  }, [all, user]);

  const filtered = relocators.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [r.name, r.location, r.occupation, r.budget, r.timeline].some((v) => v?.toLowerCase().includes(q));
  });

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 4000);
  };

  const openConnect = (r: Relocator) => {
    if (!user) return;
    const first = activeListings[0];
    setListingId(first?.id || "");
    setNote(introFor(user, r, first?.title));
    setModalError("");
    setConnectTo(r);
  };

  const openProfile = (r: Relocator) => {
    setProfileDetails(getFullProfile(r.id).details);
    setProfileOf(r);
  };

  const handleSend = async () => {
    if (!user || !connectTo) return;
    if (!note.trim()) return setModalError("Please write a short introduction.");
    setSending(true);
    setModalError("");
    try {
      const res = await sendConnectionRequest(user, connectTo, note, listingId || undefined);
      setConnectTo(null);
      showToast(
        res.status === "accepted"
          ? `You're connected with ${connectTo.name} — chat is open!`
          : `Introduction sent to ${connectTo.name}. Chat opens when they accept.`
      );
    } catch (err: any) {
      setModalError(err?.message || "Could not send the introduction.");
    } finally {
      setSending(false);
    }
  };

  const respond = async (fn: (id: string) => Promise<void>, req: ConnectionRequest, msg: string) => {
    try {
      await fn(req.id);
      showToast(msg);
    } catch (err: any) {
      showToast(err?.message || "Something went wrong.");
    }
  };

  if (!user) return null;

  return (
    <div className="owner-container">
      {toast && (
        <div
          role="status"
          style={{ position: "fixed", bottom: "2rem", right: "2rem", backgroundColor: "var(--navy)", color: "#fff", padding: "0.85rem 1.25rem", borderRadius: 3, boxShadow: "0 4px 12px rgba(0,0,0,0.15)", zIndex: 1000, fontSize: "0.875rem", fontWeight: 500 }}
        >
          ✓ {toast}
        </div>
      )}

      <div className="owner-hero-header">
        <div>
          <span className="owner-eyebrow">Relocator Pipeline</span>
          <h1 className="owner-title">Relocator Demand</h1>
          <p className="owner-subtitle">
            Relocators actively searching for a home. Send an introduction — once they accept, you can message each
            other directly.
          </p>
        </div>
        <span className="owner-badge-count">{relocators.length} active movers</span>
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by name, corridor, budget or move-in month..."
        className="owner-form-input"
        style={{ marginBottom: "1.25rem", maxWidth: 480 }}
        aria-label="Search relocators"
      />

      {error && <div role="alert" style={{ color: "#b91c1c", marginBottom: "1rem" }}>{error}</div>}

      {loading ? (
        <div className="owner-card" style={{ padding: "2rem", textAlign: "center", color: "#888" }}>Loading relocators...</div>
      ) : filtered.length === 0 ? (
        <div className="owner-empty-state">
          <div className="owner-empty-icon">🔎</div>
          <h3 className="owner-empty-title">{relocators.length === 0 ? "No relocators yet" : "No relocators match your search"}</h3>
          <p className="owner-empty-desc">New relocators appear here as soon as they sign up.</p>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: "1.5rem" }}>
          {filtered.map((r) => {
            const st = statusById[r.id];
            const status: Status = st?.status || "none";
            return (
              <div key={r.id} className="owner-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "0.75rem" }}>
                    <div style={{ width: 44, height: 44, borderRadius: "50%", backgroundColor: "var(--navy)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 600, fontSize: "0.875rem", flexShrink: 0 }}>
                      {r.initials}
                    </div>
                    <div>
                      <h3 style={{ fontSize: "1.0625rem", fontWeight: 600, color: "var(--navy)", margin: 0 }}>
                        {r.name}{r.age ? `, ${r.age}` : ""}
                        <VerifiedBadge verified={r.identityVerified} />
                      </h3>
                      <div style={{ fontSize: "0.8125rem", color: "#666" }}>{r.occupation || "Relocator"}</div>
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem", padding: "0.75rem 0", borderTop: "1px solid #eee", borderBottom: "1px solid #eee", marginBottom: "0.75rem", fontSize: "0.8125rem" }}>
                    {[
                      ["Corridor", r.location, "var(--navy)"],
                      ["Move-in", r.timeline, "var(--navy)"],
                      ["Budget", r.budget, "#065f46"],
                      ["Status", status === "connected" ? "Connected" : status === "sent" ? "Intro sent" : status === "received" ? "Wants to connect" : "Open", "var(--navy)"],
                    ].map(([label, value, color]) => (
                      <div key={label}>
                        <span style={{ color: "#888", display: "block", fontSize: "0.6875rem", textTransform: "uppercase" }}>{label}</span>
                        <strong style={{ color }}>{value}</strong>
                      </div>
                    ))}
                  </div>
                  {r.habits.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginBottom: "1rem" }}>
                      {r.habits.map((h) => (
                        <span key={h} className="owner-amenity-tag" style={{ fontSize: "0.6875rem" }}>{h}</span>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "0.5rem", gap: "0.5rem" }}>
                  <button onClick={() => openProfile(r)} className="owner-btn-secondary" style={{ padding: "0.4rem 0.85rem", fontSize: "0.8125rem" }}>
                    View Profile
                  </button>
                  {status === "connected" ? (
                    <Link href={`${basePath}/messages?with=${encodeURIComponent(r.id)}`} className="owner-btn-primary" style={{ padding: "0.4rem 0.85rem", fontSize: "0.8125rem", textDecoration: "none" }}>
                      Message →
                    </Link>
                  ) : status === "sent" ? (
                    <span style={{ fontSize: "0.8125rem", color: "#666", fontStyle: "italic" }}>✓ Intro sent — awaiting reply</span>
                  ) : status === "received" && st ? (
                    <div style={{ display: "flex", gap: "0.35rem" }}>
                      <button onClick={() => respond(accept, st.request, `Connected with ${r.name} — chat is open!`)} className="owner-btn-primary" style={{ padding: "0.35rem 0.75rem", fontSize: "0.75rem" }}>
                        Accept
                      </button>
                      <button onClick={() => respond(decline, st.request, "Request declined.")} className="owner-btn-secondary" style={{ padding: "0.35rem 0.75rem", fontSize: "0.75rem" }}>
                        Decline
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => openConnect(r)} className="owner-btn-primary" style={{ padding: "0.4rem 0.85rem", fontSize: "0.8125rem" }}>
                      Introduce Flat →
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {connectTo && (
        <div className="owner-modal-overlay" onClick={() => !sending && setConnectTo(null)}>
          <div className="owner-modal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="owner-modal-header">
              <div>
                <span className="owner-eyebrow">Direct Introduction</span>
                <h2 className="owner-modal-title">Introduce a property to {connectTo.name}</h2>
              </div>
              <button onClick={() => setConnectTo(null)} className="owner-modal-close" aria-label="Close">✕</button>
            </div>
            <div style={{ padding: "1.5rem" }}>
              {modalError && <div role="alert" style={{ color: "#b91c1c", fontSize: "0.85rem", marginBottom: "0.75rem" }}>{modalError}</div>}
              <div className="owner-form-group" style={{ marginBottom: "1rem" }}>
                <label className="owner-form-label" htmlFor="rd-listing">Reference one of your listings</label>
                {activeListings.length > 0 ? (
                  <select
                    id="rd-listing"
                    value={listingId}
                    onChange={(e) => {
                      setListingId(e.target.value);
                      const l = activeListings.find((x) => x.id === e.target.value);
                      setNote(introFor(user, connectTo, l?.title));
                    }}
                    className="owner-form-select"
                  >
                    <option value="">No specific listing</option>
                    {activeListings.map((l) => (
                      <option key={l.id} value={l.id}>{l.title} (₹{l.rent.toLocaleString("en-IN")}/mo)</option>
                    ))}
                  </select>
                ) : (
                  <p className="owner-form-hint">
                    You have no active listings yet. <Link href={`${basePath}/dashboard`}>Add one</Link> to reference it here.
                  </p>
                )}
              </div>
              <div className="owner-form-group">
                <label className="owner-form-label" htmlFor="rd-note">Introductory message</label>
                <textarea id="rd-note" rows={5} value={note} onChange={(e) => setNote(e.target.value)} className="owner-form-textarea" maxLength={2000} />
              </div>
              <div className="owner-modal-actions">
                <button onClick={() => setConnectTo(null)} className="owner-btn-secondary" disabled={sending}>Cancel</button>
                <button onClick={handleSend} className="owner-btn-primary" disabled={sending}>
                  {sending ? "Sending..." : "Send Introduction →"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {profileOf && (
        <div className="owner-modal-overlay" onClick={() => setProfileOf(null)}>
          <div className="owner-modal" style={{ maxWidth: 600 }} onClick={(e) => e.stopPropagation()}>
            <div className="owner-modal-header">
              <div>
                <span className="owner-eyebrow">Relocator Profile</span>
                <h2 className="owner-modal-title">{profileOf.name}<VerifiedBadge verified={profileOf.identityVerified} /></h2>
                <p className="owner-modal-subtitle">{profileOf.occupation} • {profileOf.location}</p>
              </div>
              <button onClick={() => setProfileOf(null)} className="owner-modal-close" aria-label="Close">✕</button>
            </div>
            <div style={{ padding: "1.5rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginBottom: "1.5rem" }}>
                <div>
                  <div style={{ fontSize: "0.75rem", color: "#888", textTransform: "uppercase" }}>Target Budget</div>
                  <div style={{ fontSize: "1.125rem", fontWeight: 700, color: "var(--navy)" }}>{profileOf.budget}</div>
                </div>
                <div>
                  <div style={{ fontSize: "0.75rem", color: "#888", textTransform: "uppercase" }}>Target Move-In</div>
                  <div style={{ fontSize: "1.125rem", fontWeight: 700, color: "var(--navy)" }}>{profileOf.timeline}</div>
                </div>
              </div>
              {profileOf.habits.length > 0 && (
                <div style={{ marginBottom: "1.25rem" }}>
                  <h4 style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--navy)", marginBottom: "0.5rem" }}>Lifestyle & Habits</h4>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                    {profileOf.habits.map((h) => <span key={h} className="owner-amenity-tag">✓ {h}</span>)}
                  </div>
                </div>
              )}
              {(profileOf.bio || profileDetails?.bio) && (
                <div style={{ marginBottom: "1.25rem" }}>
                  <h4 style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--navy)", marginBottom: "0.35rem" }}>About</h4>
                  <p style={{ fontSize: "0.875rem", color: "#555", lineHeight: 1.6 }}>{profileOf.bio || profileDetails?.bio}</p>
                </div>
              )}
              <p style={{ fontSize: "0.75rem", color: "#888" }}>Phone numbers are shared only after both sides connect.</p>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", borderTop: "1px solid #eee", paddingTop: "1rem" }}>
                <button onClick={() => setProfileOf(null)} className="owner-btn-secondary">Close</button>
                {(statusById[profileOf.id]?.status || "none") === "none" && (
                  <button onClick={() => { const r = profileOf; setProfileOf(null); openConnect(r); }} className="owner-btn-primary">
                    Introduce Flat →
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
