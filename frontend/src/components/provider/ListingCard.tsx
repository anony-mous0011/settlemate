"use client";

import React from "react";
import { ProviderListing, DEFAULT_LISTING_PHOTO } from "@/lib/listings";

const VERIFICATION_LABELS: Record<string, string> = {
  draft: "Not submitted",
  submitted: "Submitted",
  pending_review: "Under review",
  identity_checked: "Under review",
  ownership_reviewed: "Under review",
  authority_reviewed: "Under review",
  approved: "Approved",
  rejected: "Not approved",
  more_info_required: "More info needed",
  suspended: "Suspended",
};

interface CardProps {
  listing: ProviderListing;
  verifyHref?: string;
  badge: string; // e.g. "Verified Broker Listing"
  onPreview: () => void;
  onEdit: () => void;
  onToggleStatus?: () => void;
  /** Record which connected relocator(s) rent this listing (tenancy) */
  onMarkRented?: () => void;
  onDelete?: () => void;
  busy?: boolean;
}

export function ListingCard({ listing: prop, badge, onPreview, onEdit, onToggleStatus, onMarkRented, onDelete, busy, verifyHref }: CardProps) {
  const photos = prop.photos.length > 0 ? prop.photos : [DEFAULT_LISTING_PHOTO];
  const occupied = prop.status === "Occupied";
  return (
    <div className="owner-property-card" style={occupied ? { opacity: 0.75 } : undefined}>
      <div className="owner-property-photos-row">
        {photos.slice(0, 3).map((photo, i) => (
          <div key={i} className="owner-property-thumb-wrapper">
            <img src={photo} alt={`${prop.title} view ${i + 1}`} className="owner-property-thumb" />
          </div>
        ))}
        <div className="owner-property-photo-count-badge">
          {photos.length} Photo{photos.length === 1 ? "" : "s"} • {badge}
        </div>
      </div>

      <div className="owner-property-body">
        <div className="owner-property-header">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.25rem", flexWrap: "wrap" }}>
              <h3 className="owner-property-title">{prop.title}</h3>
              <span
                className="owner-status-pill"
                style={occupied ? { background: "#f3f4f6", color: "#4b5563", borderColor: "#d1d5db" } : undefined}
              >
                {occupied ? "Occupied" : "Active"}
              </span>
              <span className="owner-type-pill">{prop.type}</span>
            </div>
            <div className="owner-property-location">📍 {prop.location}</div>
            {prop.verificationStatus && (
              <div style={{ marginTop: "0.35rem", fontSize: "0.75rem", color: "var(--text-muted)" }}>
                {prop.moderationStatus === "suspended" ? (
                  <span style={{ color: "#b91c1c", fontWeight: 600 }}>Suspended by SettleMate — hidden from relocators</span>
                ) : (
                  <>
                    Verification: <strong style={{ color: prop.verificationStatus === "approved" ? "var(--accent)" : "var(--navy)" }}>
                      {VERIFICATION_LABELS[prop.verificationStatus] || prop.verificationStatus}
                    </strong>
                    {prop.verificationStatus !== "approved" && verifyHref && (
                      <> · <a href={verifyHref} style={{ color: "var(--accent)", fontWeight: 600 }}>
                        {prop.verificationStatus === "draft" ? "Verify this listing →" : "View →"}
                      </a></>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
          <div className="owner-property-rent-box">
            <div className="owner-property-rent">
              ₹{prop.rent.toLocaleString("en-IN")}
              <span style={{ fontSize: "0.875rem", fontWeight: 400, color: "#666" }}>/mo</span>
            </div>
            <div className="owner-property-deposit">
              Deposit: ₹{prop.deposit.toLocaleString("en-IN")} • {prop.leaseTerm}
            </div>
          </div>
        </div>

        <div className="owner-property-chips">
          {prop.furnishing && <span className="owner-chip">🛋️ {prop.furnishing}</span>}
          {prop.preferredTenant && <span className="owner-chip">👥 {prop.preferredTenant}</span>}
          {prop.foodPolicy && <span className="owner-chip">🥗 {prop.foodPolicy}</span>}
        </div>

        {prop.amenities.length > 0 && (
          <div className="owner-property-amenities">
            {prop.amenities.slice(0, 5).map((a) => (
              <span key={a} className="owner-amenity-tag">✓ {a}</span>
            ))}
            {prop.amenities.length > 5 && <span className="owner-amenity-tag">+{prop.amenities.length - 5} more</span>}
          </div>
        )}

        <div className="owner-property-footer">
          <div className="owner-property-inquiry-stat">
            <strong>{prop.enquiriesCount}</strong> relocator enquir{prop.enquiriesCount === 1 ? "y" : "ies"}
          </div>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button onClick={onPreview} className="owner-btn-secondary" style={{ padding: "0.4rem 0.85rem", fontSize: "0.8125rem" }}>
              Preview
            </button>
            {onMarkRented && (
              <button onClick={onMarkRented} disabled={busy} className="owner-btn-secondary" style={{ padding: "0.4rem 0.85rem", fontSize: "0.8125rem" }}>
                Mark as rented…
              </button>
            )}
            {onToggleStatus && (
              <button onClick={onToggleStatus} disabled={busy} className="owner-btn-secondary" style={{ padding: "0.4rem 0.85rem", fontSize: "0.8125rem" }}>
                {occupied ? "Mark Active" : "Mark Occupied"}
              </button>
            )}
            {onDelete && (
              <button
                onClick={onDelete}
                disabled={busy}
                className="owner-btn-secondary"
                style={{ padding: "0.4rem 0.85rem", fontSize: "0.8125rem", color: "#b91c1c" }}
              >
                Delete
              </button>
            )}
            <button onClick={onEdit} disabled={busy} className="owner-btn-primary" style={{ padding: "0.4rem 0.85rem", fontSize: "0.8125rem" }}>
              Edit Listing
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ListingPreviewModal({ listing, onClose }: { listing: ProviderListing; onClose: () => void }) {
  const photos = listing.photos.length > 0 ? listing.photos : [DEFAULT_LISTING_PHOTO];
  return (
    <div className="owner-modal-overlay" onClick={onClose}>
      <div className="owner-modal" style={{ maxWidth: "720px" }} onClick={(e) => e.stopPropagation()}>
        <div className="owner-modal-header">
          <div>
            <span className="owner-eyebrow">How relocators see this listing</span>
            <h2 className="owner-modal-title">{listing.title}</h2>
            <p className="owner-modal-subtitle">{listing.location}</p>
          </div>
          <button onClick={onClose} className="owner-modal-close" aria-label="Close">✕</button>
        </div>
        <div style={{ padding: "1.5rem" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.5rem", marginBottom: "1.5rem" }}>
            {photos.slice(0, 3).map((p, i) => (
              <img key={i} src={p} alt={`Preview ${i + 1}`} style={{ width: "100%", height: 140, objectFit: "cover", borderRadius: 3 }} />
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "1rem" }}>
            <div>
              <span style={{ fontSize: "1.5rem", fontWeight: 700, color: "var(--navy)" }}>₹{listing.rent.toLocaleString("en-IN")}</span>
              <span style={{ color: "#666", fontSize: "0.875rem" }}>/month</span>
            </div>
            <div style={{ fontSize: "0.875rem", color: "#555" }}>Deposit: ₹{listing.deposit.toLocaleString("en-IN")}</div>
          </div>
          {listing.description && (
            <p style={{ fontSize: "0.875rem", color: "#333", lineHeight: 1.6, marginBottom: "1.25rem" }}>{listing.description}</p>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1.5rem" }}>
            {listing.amenities.map((a) => (
              <span key={a} className="owner-amenity-tag">✓ {a}</span>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button onClick={onClose} className="owner-btn-secondary">Close Preview</button>
          </div>
        </div>
      </div>
    </div>
  );
}
