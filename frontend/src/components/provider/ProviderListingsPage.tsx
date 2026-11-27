"use client";

import React, { useEffect, useState } from "react";
import { getCurrentUser, UserSession } from "@/lib/auth";
import { useProviderListings, ProviderListing } from "@/lib/listings";
import ListingFormModal from "@/components/provider/ListingFormModal";
import { ListingCard, ListingPreviewModal } from "@/components/provider/ListingCard";
import { MarkRentedDialog } from "@/components/rental/RentalUI";
import { useProviderInbox, partnerOf } from "@/lib/providerInbox";

const FILTERS = ["All", "Active", "Occupied"] as const;

export default function ProviderListingsPage({ role }: { role: "owner" | "broker" }) {
  const label = role === "broker" ? "Verified Broker" : "Direct Owner";
  const [user, setUser] = useState<UserSession | null>(null);
  useEffect(() => setUser(getCurrentUser()), []);
  const { listings, loading, error, create, update, remove, refresh } = useProviderListings(user);
  const { connected } = useProviderInbox(user, 0);

  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProviderListing | null>(null);
  const [preview, setPreview] = useState<ProviderListing | null>(null);
  const [rentFor, setRentFor] = useState<ProviderListing | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  if (!user) return null;

  const q = search.trim().toLowerCase();
  const visible = listings.filter(
    (l) =>
      (filter === "All" || l.status === filter) &&
      (!q || [l.title, l.location, l.type].some((v) => v.toLowerCase().includes(q)))
  );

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

  return (
    <div className="owner-container">
      <div className="owner-hero-header">
        <div>
          <span className="owner-eyebrow">Inventory Management</span>
          <h1 className="owner-title">{role === "broker" ? "Managed Listings" : "Your Property Listings"}</h1>
          <p className="owner-subtitle">
            Every active listing appears on the relocator Places page. Mark a flat occupied to hide it without losing
            its enquiries.
          </p>
        </div>
        <button onClick={() => { setEditing(null); setFormOpen(true); }} className="owner-btn-primary">
          + Add New Listing
        </button>
      </div>

      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center", marginBottom: "1.25rem" }}>
        <div role="tablist" aria-label="Filter listings" style={{ display: "flex", gap: "0.35rem" }}>
          {FILTERS.map((f) => {
            const count = f === "All" ? listings.length : listings.filter((l) => l.status === f).length;
            return (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={filter === f ? "owner-btn-primary" : "owner-btn-secondary"}
                style={{ padding: "0.4rem 0.85rem", fontSize: "0.8125rem" }}
              >
                {f} ({count})
              </button>
            );
          })}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search title, corridor or type..."
          className="owner-form-input"
          style={{ flex: 1, minWidth: 220, maxWidth: 360 }}
          aria-label="Search listings"
        />
      </div>

      {(error || actionError) && (
        <div role="alert" style={{ color: "#b91c1c", marginBottom: "1rem", fontSize: "0.875rem" }}>{error || actionError}</div>
      )}

      {loading ? (
        <div className="owner-card" style={{ padding: "2rem", textAlign: "center", color: "#888" }}>Loading listings...</div>
      ) : visible.length === 0 ? (
        <div className="owner-empty-state">
          <div className="owner-empty-icon">🏠</div>
          <h3 className="owner-empty-title">{listings.length === 0 ? "No listings yet" : "No listings match"}</h3>
          <p className="owner-empty-desc">
            {listings.length === 0 ? "Publish your first property to start receiving relocator enquiries." : "Try a different filter or search."}
          </p>
          {listings.length === 0 && (
            <button onClick={() => { setEditing(null); setFormOpen(true); }} className="owner-btn-primary">Add Your First Property →</button>
          )}
        </div>
      ) : (
        <div className="owner-property-list">
          {visible.map((l) => (
            <ListingCard
              key={l.id}
              listing={l}
              verifyHref={`/${role}/verification`}
              badge={`${label} Listing`}
              busy={busyId === l.id}
              onPreview={() => setPreview(l)}
              onEdit={() => { setEditing(l); setFormOpen(true); }}
              onToggleStatus={() => runAction(l.id, () => update(l.id, { status: l.status === "Active" ? "Occupied" : "Active" }))}
              onMarkRented={() => setRentFor(l)}
              onDelete={() => {
                if (window.confirm(`Delete "${l.title}"? Relocators will no longer see it. Existing chats are kept.`)) {
                  runAction(l.id, () => remove(l.id));
                }
              }}
            />
          ))}
        </div>
      )}

      {formOpen && (
        <ListingFormModal
          initial={editing}
          providerLabel={label}
          onClose={() => { setFormOpen(false); setEditing(null); }}
          onSubmit={(input) => (editing ? update(editing.id, input) : create(input))}
        />
      )}
      {preview && <ListingPreviewModal listing={preview} onClose={() => setPreview(null)} />}
      {rentFor && user && (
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
