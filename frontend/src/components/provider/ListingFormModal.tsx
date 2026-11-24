"use client";

import React, { useState } from "react";
import {
  ProviderListing,
  ListingInput,
  DEFAULT_LISTING_PHOTO,
  compressImageFile,
} from "@/lib/listings";

export const SAMPLE_PRESET_PHOTOS = [
  { label: "Bedroom & Study", src: "/pic1.jpg" },
  { label: "Living Room", src: "/pic 2.jpg" },
  { label: "Kitchen & Dining", src: "/pic3.jpg" },
  { label: "Well-Lit Flat", src: "/flats/old-rajinder-nagar.jpg" },
  { label: "Balcony View", src: "/pic4.jpg" },
];

export const AVAILABLE_AMENITIES = [
  "Air Conditioning (AC)",
  "Power Backup 24x7",
  "High-speed Wi-Fi",
  "RO Drinking Water",
  "Geyser / Hot Water",
  "Attached Washroom",
  "Washing Machine",
  "Balcony with Natural Light",
  "Refrigerator",
  "Gated Society / CCTV",
];

const SLOT_LABELS = ["1. Main Bedroom / Hall", "2. Kitchen / Washroom", "3. Balcony / Exterior"];

interface Props {
  /** Listing being edited; omit to create a new one. */
  initial?: ProviderListing | null;
  providerLabel: string; // e.g. "Verified Broker" / "Direct Owner"
  onSubmit: (input: ListingInput) => Promise<unknown>;
  onClose: () => void;
}

export default function ListingFormModal({ initial, providerLabel, onSubmit, onClose }: Props) {
  const isEdit = Boolean(initial);
  const [photos, setPhotos] = useState<(string | null)[]>(() => {
    const p = initial?.photos?.slice(0, 3) || [];
    return [p[0] || null, p[1] || null, p[2] || null];
  });
  const [title, setTitle] = useState(initial?.title || "");
  const [type, setType] = useState(initial?.type || "2BHK Shared Flat");
  const [location, setLocation] = useState(initial?.location || "Old Rajinder Nagar, Delhi NCR");
  const [nearby, setNearby] = useState("");
  const [rent, setRent] = useState(initial ? String(initial.rent) : "");
  const [deposit, setDeposit] = useState(initial ? String(initial.deposit) : "");
  const [furnishing, setFurnishing] = useState(initial?.furnishing || "Semi-Furnished");
  const [preferredTenant, setPreferredTenant] = useState(initial?.preferredTenant || "Students & Working Professionals");
  const [foodPolicy, setFoodPolicy] = useState(initial?.foodPolicy || "Vegetarian Kitchen Friendly");
  const [leaseTerm, setLeaseTerm] = useState(initial?.leaseTerm || "11 Months Lease");
  const [description, setDescription] = useState(initial?.description || "");
  const [amenities, setAmenities] = useState<string[]>(
    initial?.amenities || ["Air Conditioning (AC)", "Power Backup 24x7", "High-speed Wi-Fi"]
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const setSlot = (idx: number, value: string | null) =>
    setPhotos((prev) => prev.map((p, i) => (i === idx ? value : p)));

  const toggleAmenity = (a: string) =>
    setAmenities((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));

  const handleFile = async (idx: number, file?: File) => {
    if (!file) return;
    try {
      setSlot(idx, await compressImageFile(file));
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const rentNum = parseInt(rent, 10);
    if (!title.trim()) return setError("Please enter a property title.");
    if (!location.trim()) return setError("Please enter the corridor / city.");
    if (!rentNum || rentNum <= 0) return setError("Please enter a valid monthly rent.");
    const depositNum = deposit ? parseInt(deposit, 10) : rentNum;
    if (isNaN(depositNum) || depositNum < 0) return setError("Please enter a valid deposit.");

    const finalPhotos = photos.filter((p): p is string => Boolean(p));
    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        type,
        location: nearby.trim() ? `${location.trim()} (Near ${nearby.trim()})` : location.trim(),
        rent: rentNum,
        deposit: depositNum,
        status: initial?.status || "Active",
        amenities,
        photos: finalPhotos.length ? finalPhotos : [DEFAULT_LISTING_PHOTO],
        furnishing,
        preferredTenant,
        foodPolicy,
        description: description.trim(),
        leaseTerm,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || "Could not save the listing.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="owner-modal-overlay" onClick={onClose}>
      <div className="owner-modal" onClick={(e) => e.stopPropagation()}>
        <div className="owner-modal-header">
          <div>
            <span className="owner-eyebrow">{isEdit ? "Inventory Management" : `${providerLabel} • New Listing`}</span>
            <h2 className="owner-modal-title">{isEdit ? "Edit Property Listing" : "Add Property Listing"}</h2>
            {!isEdit && (
              <p className="owner-modal-subtitle">
                Listings go live on the Places page for relocators as soon as you publish.
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} className="owner-modal-close" aria-label="Close">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="owner-modal-form">
          {error && (
            <div role="alert" style={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", padding: "0.65rem 0.85rem", borderRadius: 3, fontSize: "0.85rem" }}>
              {error}
            </div>
          )}

          <div className="owner-form-group">
            <label className="owner-form-label">Property Photos (up to 3)</label>
            <p className="owner-form-hint">Upload from your device, or choose a sample photo.</p>
            <div className="owner-photo-slots-grid">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="owner-photo-slot-card">
                  <span className="owner-photo-slot-label">{SLOT_LABELS[idx]}</span>
                  {photos[idx] ? (
                    <div className="owner-photo-preview-box">
                      <img src={photos[idx]!} alt={`Photo ${idx + 1}`} className="owner-slot-preview-img" />
                      <button type="button" onClick={() => setSlot(idx, null)} className="owner-photo-remove-btn" title="Remove photo">
                        ✕
                      </button>
                    </div>
                  ) : (
                    <div className="owner-photo-empty-box">
                      <label className="owner-file-upload-label">
                        Upload File
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: "none" }}
                          onChange={(e) => handleFile(idx, e.target.files?.[0])}
                        />
                      </label>
                      <span className="owner-photo-or-text">or sample below</span>
                      <select
                        className="owner-preset-select"
                        value=""
                        onChange={(e) => e.target.value && setSlot(idx, e.target.value)}
                      >
                        <option value="" disabled>
                          Choose Preset...
                        </option>
                        {SAMPLE_PRESET_PHOTOS.map((p) => (
                          <option key={p.src} value={p.src}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="owner-form-row">
            <div className="owner-form-group">
              <label className="owner-form-label" htmlFor="lf-title">Property Title *</label>
              <input id="lf-title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. 2BHK Builder Floor with Natural Light" className="owner-form-input" />
            </div>
            <div className="owner-form-group">
              <label className="owner-form-label" htmlFor="lf-type">Property Type *</label>
              <select id="lf-type" value={type} onChange={(e) => setType(e.target.value)} className="owner-form-select">
                {["2BHK Shared Flat", "1BHK Flat", "3BHK Flat", "Studio Apartment", "Private Room in Shared Flat"].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="owner-form-row">
            <div className="owner-form-group">
              <label className="owner-form-label" htmlFor="lf-loc">Corridor / City *</label>
              <input id="lf-loc" required value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Old Rajinder Nagar, Delhi NCR" className="owner-form-input" />
            </div>
            <div className="owner-form-group">
              <label className="owner-form-label" htmlFor="lf-near">Nearby Landmark / Metro</label>
              <input id="lf-near" value={nearby} onChange={(e) => setNearby(e.target.value)} placeholder="e.g. Karol Bagh Metro" className="owner-form-input" />
            </div>
          </div>

          <div className="owner-form-row">
            <div className="owner-form-group">
              <label className="owner-form-label" htmlFor="lf-rent">Monthly Rent (₹) *</label>
              <input id="lf-rent" type="number" min={1} required value={rent} onChange={(e) => setRent(e.target.value)} placeholder="16000" className="owner-form-input" />
            </div>
            <div className="owner-form-group">
              <label className="owner-form-label" htmlFor="lf-dep">Security Deposit (₹)</label>
              <input id="lf-dep" type="number" min={0} value={deposit} onChange={(e) => setDeposit(e.target.value)} placeholder="Defaults to one month's rent" className="owner-form-input" />
            </div>
          </div>

          <div className="owner-form-row">
            <div className="owner-form-group">
              <label className="owner-form-label" htmlFor="lf-furn">Furnishing Status</label>
              <select id="lf-furn" value={furnishing} onChange={(e) => setFurnishing(e.target.value)} className="owner-form-select">
                {["Fully Furnished", "Semi-Furnished", "Unfurnished"].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="owner-form-group">
              <label className="owner-form-label" htmlFor="lf-ten">Preferred Tenants</label>
              <select id="lf-ten" value={preferredTenant} onChange={(e) => setPreferredTenant(e.target.value)} className="owner-form-select">
                {["Students & Working Professionals", "UPSC & Civil Services Aspirants", "Working Professionals Only", "Female Only", "Male Only", "Any Verified Relocators"].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="owner-form-row">
            <div className="owner-form-group">
              <label className="owner-form-label" htmlFor="lf-food">Food Policy</label>
              <select id="lf-food" value={foodPolicy} onChange={(e) => setFoodPolicy(e.target.value)} className="owner-form-select">
                {["Vegetarian Kitchen Friendly", "Flexible / Any", "Pure Vegetarian Only"].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="owner-form-group">
              <label className="owner-form-label" htmlFor="lf-lease">Lease Term</label>
              <select id="lf-lease" value={leaseTerm} onChange={(e) => setLeaseTerm(e.target.value)} className="owner-form-select">
                {["11 Months Lease", "6 Months Lease", "3 Months Lease", "Flexible"].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="owner-form-group">
            <label className="owner-form-label">Available Amenities</label>
            <div className="owner-amenities-checkboxes">
              {AVAILABLE_AMENITIES.map((a) => (
                <label key={a} className="owner-checkbox-label">
                  <input type="checkbox" checked={amenities.includes(a)} onChange={() => toggleAmenity(a)} />
                  <span>{a}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="owner-form-group">
            <label className="owner-form-label" htmlFor="lf-desc">Description & House Rules</label>
            <textarea id="lf-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Quiet hours, kitchen facilities, power backup details, etc." className="owner-form-textarea" />
          </div>

          <div className="owner-modal-actions">
            <button type="button" onClick={onClose} className="owner-btn-secondary" disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="owner-btn-primary" disabled={saving}>
              {saving ? "Saving..." : isEdit ? "Save Changes →" : "Publish Property Listing →"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
