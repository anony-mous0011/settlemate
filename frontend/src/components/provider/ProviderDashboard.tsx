"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getCurrentUser, UserSession } from "@/lib/auth";
import { useProviderListings, ProviderListing } from "@/lib/listings";
import { useProviderInbox, useRelocatorDemand, summariseDemand } from "@/lib/providerInbox";
import ListingFormModal from "@/components/provider/ListingFormModal";
import { ListingCard, ListingPreviewModal } from "@/components/provider/ListingCard";
import EnquiryList from "@/components/provider/EnquiryList";
import { MarkRentedDialog } from "@/components/rental/RentalUI";
import { partnerOf } from "@/lib/providerInbox";

type Role = "owner" | "broker";

const COPY: Record<Role, { label: string; badge: string; center: string; subtitle: string }> = {
  broker: {
    label: "Verified Broker",
    badge: "Verified Broker Listing",
    center: "Broker Command Center",
    subtitle: "Manage your listings, respond to relocator enquiries, and chat directly with connected tenants.",
  },
  owner: {
    label: "Direct Owner",
    badge: "Direct Owner Listing",
    center: "Direct Owner Dashboard",
    subtitle: "List your flat with zero brokerage, respond to relocator enquiries, and chat directly once connected.",
  },
};

export default function ProviderDashboard({ role }: { role: Role }) {
  const basePath = `/${role}` as "/owner" | "/broker";
  const copy = COPY[role];
  const [user, setUser] = useState<UserSession | null>(null);
  useEffect(() => setUser(getCurrentUser()), []);

  const { listings, loading, error, create, update, remove, refresh } = useProviderListings(user);
  const { enquiries, connected, sent, accept, decline } = useProviderInbox(user);
  const { relocators } = useRelocatorDemand(user);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProviderListing | null>(null);
  const [preview, setPreview] = useState<ProviderListing | null>(null);
  const [rentFor, setRentFor] = useState<ProviderListing | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  if (!user) return null;

  const profile = user.providerProfile || {};
  const brokerName = user.name.replace(/\s*\(.*\)/, "");
  const agency =
    (profile.agencyName as string) ||
    user.name.match(/\((.+)\)/)?.[1] ||
    (role === "broker" ? "Independent Broker" : "Direct Owner");
  const activeCount = listings.filter((l) => l.status === "Active").length;
  const demand = summariseDemand(relocators).slice(0, 4);

  const runAction = async (id: string, fn: () => Promise<unknown>) => {
    setBusyId(id);
    setActionError("");
    try {
      await fn();
    } catch (err: any) {
      setActionError(err?.message || "Something went wrong.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = (l: ProviderListing) => {
    if (!window.confirm(`Delete "${l.title}"? Relocators will no longer see it. Existing chats are kept.`)) return;
    runAction(l.id, () => remove(l.id));
  };

  return (
    <div className="owner-container">
      <div className="owner-hero-header">
        <div>
          <span className="owner-eyebrow">{role === "broker" ? `${agency} • ${copy.center}` : copy.center}</span>
          <h1 className="owner-title">Welcome, {brokerName}</h1>
          <p className="owner-subtitle">
            {copy.subtitle}
          </p>
        </div>
        <button onClick={() => { setEditing(null); setFormOpen(true); }} className="owner-btn-primary">
          + Add New Property Listing
        </button>
      </div>

      <div className="owner-vital-grid">
        <div className="owner-vital-card">
          <div className="owner-vital-label">Active Listings</div>
          <div className="owner-vital-value">{activeCount}</div>
          <div className="owner-vital-sub">{listings.length} total in your inventory</div>
        </div>
        <Link href={`${basePath}/enquiries`} className="owner-vital-card" style={{ textDecoration: "none" }}>
          <div className="owner-vital-label">New Enquiries</div>
          <div className="owner-vital-value">{enquiries.length}</div>
          <div className="owner-vital-sub">{enquiries.length ? "Waiting for your reply →" : "All caught up"}</div>
        </Link>
        <Link href={`${basePath}/messages`} className="owner-vital-card" style={{ textDecoration: "none" }}>
          <div className="owner-vital-label">Connected Relocators</div>
          <div className="owner-vital-value">{connected.length}</div>
          <div className="owner-vital-sub">{sent.length} introduction{sent.length === 1 ? "" : "s"} pending</div>
        </Link>
        {role === "broker" ? (
        <div className="owner-vital-card">
            <div className="owner-vital-label">RERA Registration</div>
            <div className="owner-vital-value" style={{ fontSize: "1.0625rem", color: profile.reraNumber ? "#065f46" : "#92400e" }}>
              {(profile.reraNumber as string) || "Not provided"}
            </div>
            <div className="owner-vital-sub">
              <Link href={`${basePath}/profile`}>View agency profile →</Link>
            </div>
          </div>
        ) : (
          <div className="owner-vital-card">
            <div className="owner-vital-label">Brokerage Charged</div>
            <div className="owner-vital-value" style={{ color: "#065f46" }}>₹0</div>
            <div className="owner-vital-sub">Relocators deal with you directly</div>
          </div>
        )}
      </div>

      <div className="owner-dashboard-grid">
        <div className="owner-main-column">
          <div className="owner-section-header">
            <div>
              <h2 className="owner-section-title">Your Property Listings</h2>
              <p className="owner-section-desc">Active listings are shown to relocators on the Places page.</p>
            </div>
            <Link href={`${basePath}/listings`} className="owner-link-view-all">Manage all ({listings.length}) →</Link>
          </div>

          {(error || actionError) && (
            <div role="alert" style={{ color: "#b91c1c", marginBottom: "1rem", fontSize: "0.875rem" }}>{error || actionError}</div>
          )}

          {loading ? (
            <div className="owner-card" style={{ padding: "2rem", textAlign: "center", color: "#888" }}>Loading listings...</div>
          ) : listings.length === 0 ? (
            <div className="owner-empty-state">
              <div className="owner-empty-icon">🏠</div>
              <h3 className="owner-empty-title">You haven&rsquo;t added any listings yet</h3>
              <p className="owner-empty-desc">Add a 1BHK, 2BHK or 3BHK to start receiving enquiries from matched relocators.</p>
              <button onClick={() => { setEditing(null); setFormOpen(true); }} className="owner-btn-primary">
                Add Your First Property →
              </button>
            </div>
          ) : (
            <div className="owner-property-list">
              {listings.slice(0, 3).map((l) => (
                <ListingCard
                  key={l.id}
                  listing={l}
              verifyHref={`/${role}/verification`}
                  badge={copy.badge}
                  busy={busyId === l.id}
                  onPreview={() => setPreview(l)}
                  onEdit={() => { setEditing(l); setFormOpen(true); }}
                  onToggleStatus={() => runAction(l.id, () => update(l.id, { status: l.status === "Active" ? "Occupied" : "Active" }))}
                  onDelete={() => handleDelete(l)}
                  onMarkRented={() => setRentFor(l)}
                />
              ))}
            </div>
          )}

          <div style={{ marginTop: "2.5rem" }}>
            <div className="owner-section-header">
              <div>
                <h2 className="owner-section-title">Recent Relocator Enquiries</h2>
                <p className="owner-section-desc">Accept a request to open a direct chat with that relocator.</p>
              </div>
              <Link href={`${basePath}/enquiries`} className="owner-link-view-all">View all →</Link>
            </div>
            <EnquiryList
              me={user}
              basePath={basePath}
              pending={enquiries}
              connected={connected}
              onAccept={accept}
              onDecline={decline}
              limit={3}
            />
          </div>
        </div>

        <div className="owner-sidebar-column">
          <div className="owner-card">
            <h3 className="owner-sidebar-title">Corridor Demand</h3>
            <p className="owner-sidebar-subtitle">Where registered relocators are looking right now.</p>
            {demand.length === 0 ? (
              <p style={{ fontSize: "0.875rem", color: "#666" }}>No relocator demand yet.</p>
            ) : (
              <div className="owner-demand-list">
                {demand.map((d) => (
                  <div key={d.corridor} className="owner-demand-item">
                    <div className="owner-demand-corridor">{d.corridor}</div>
                    <div className="owner-demand-meta">
                      {d.count} relocator{d.count === 1 ? "" : "s"} • moving {Array.from(d.timelines).slice(0, 2).join(", ")}
                    </div>
                    {d.budgets[0] && <div className="owner-demand-budget">Budgets from {d.budgets[0]}</div>}
                  </div>
                ))}
              </div>
            )}
            <Link href={`${basePath}/people`} className="owner-btn-secondary" style={{ display: "block", textAlign: "center", textDecoration: "none", marginTop: "1rem" }}>
              Browse All Relocators ({relocators.length}) →
            </Link>
          </div>

          <div className="owner-card" style={{ marginTop: "1.5rem", backgroundColor: "#f8fafc", border: "1px solid #e2e8f0" }}>
            <h4 style={{ fontSize: "0.9375rem", fontWeight: 600, color: "var(--navy)", marginBottom: "0.5rem" }}>{agency}</h4>
            {role === "broker" ? (
              <div style={{ fontSize: "0.8125rem", color: "#555146", lineHeight: 1.6 }}>
                <div>Corridors: {((profile.corridors as string[]) || []).join(", ") || "Not set"}</div>
                <div>Visit hours: {(profile.visitHours as string) || "Not set"}</div>
                <div>Phone: {user.phone || (profile.phone as string) || "Not set"}</div>
              </div>
            ) : (
              <p style={{ fontSize: "0.8125rem", color: "#555146", lineHeight: 1.6, margin: 0 }}>
                Your listings reach relocators directly with zero brokerage. Accept an enquiry and you can chat with that
                relocator straight away.
              </p>
            )}
            <p style={{ fontSize: "0.75rem", color: "#065f46", fontWeight: 600, marginTop: "0.75rem" }}>
              ✓ Relocators connect by mutual consent • phone shared only after connecting
            </p>
          </div>
        </div>
      </div>

      {formOpen && (
        <ListingFormModal
          initial={editing}
          providerLabel={copy.label}
          onClose={() => { setFormOpen(false); setEditing(null); }}
          onSubmit={(input) => (editing ? update(editing.id, input) : create(input))}
        />
      )}
      {preview && <ListingPreviewModal listing={preview} onClose={() => setPreview(null)} />}
      {rentFor && (
        <MarkRentedDialog
          listing={rentFor}
          candidates={connected.map((c) => partnerOf(c, user)).filter((p) => (p.role || "relocator") === "relocator").map((p) => ({ id: p.id, name: p.name }))}
          onClose={() => setRentFor(null)}
          onDone={refresh}
        />
      )}
    </div>
  );
}
