"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { getCurrentUser, UserSession, updateSessionProviderProfile } from "@/lib/auth";
import { isApiMode, apiUpdateProviderProfile, apiCreateProperty, ProviderProfile } from "@/lib/api";

interface BrokerProperty {
  id: string;
  title: string;
  type: string;
  location: string;
  rent: number;
  deposit: number;
  status: "Active" | "Occupied";
  enquiriesCount: number;
  amenities: string[];
  photos: string[];
  furnishing: string;
  preferredTenant: string;
  foodPolicy: string;
  description: string;
  leaseTerm: string;
}

const SAMPLE_PRESET_PHOTOS = [
  { label: "Bedroom & Study", src: "/pic1.jpg" },
  { label: "Living Room", src: "/pic 2.jpg" },
  { label: "Kitchen & Dining", src: "/pic3.jpg" },
  { label: "Well-Lit Flat", src: "/flats/old-rajinder-nagar.jpg" },
  { label: "Balcony View", src: "/pic4.jpg" },
];

const AVAILABLE_AMENITIES = [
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

const CORRIDOR_OPTIONS = [
  { id: "orn", name: "Old Rajinder Nagar", demand: "High (UPSC Aspirants)" },
  { id: "kb", name: "Karol Bagh Metro Hub", demand: "High (Coaching & Tech)" },
  { id: "ggn", name: "Gurugram Cyber City", demand: "High (Corporate Tech)" },
  { id: "hk", name: "Hauz Khas & South Delhi", demand: "Moderate (Creative / Univ)" },
  { id: "noida", name: "Noida Sector 62", demand: "Moderate (IT / Students)" },
];

export default function BrokerOnboardingPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserSession | null>(null);
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Step 1: Agency & Corridor
  const [agencyName, setAgencyName] = useState("");
  const [reraNumber, setReraNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedCorridors, setSelectedCorridors] = useState<string[]>([
    "Old Rajinder Nagar",
    "Karol Bagh Metro Hub",
  ]);
  const [inventorySize, setInventorySize] = useState("1–5 properties");

  // Step 2: First Listing
  const [skipListing, setSkipListing] = useState(false);
  const [photos, setPhotos] = useState<string[]>(["/pic1.jpg", "/pic 2.jpg"]);
  const [title, setTitle] = useState("2BHK Shared Flat with Silent Study Desks");
  const [propType, setPropType] = useState("2BHK Shared Flat");
  const [location, setLocation] = useState("Old Rajinder Nagar, Delhi NCR");
  const [nearby, setNearby] = useState("Near Shankar Road & Karol Bagh Metro");
  const [rent, setRent] = useState("16000");
  const [deposit, setDeposit] = useState("16000");
  const [furnishing, setFurnishing] = useState("Semi-Furnished");
  const [preferredTenant, setPreferredTenant] = useState("UPSC & Civil Services Aspirants");
  const [foodPolicy, setFoodPolicy] = useState("Vegetarian Kitchen Friendly");
  const [description, setDescription] = useState(
    "Well-ventilated 2BHK flat with dedicated study desks in each room, 100% DG power backup, high-speed fiber Wi-Fi, and silent atmosphere for serious aspirants."
  );
  const [amenities, setAmenities] = useState<string[]>([
    "Air Conditioning (AC)",
    "Power Backup 24x7",
    "High-speed Wi-Fi",
    "RO Drinking Water",
    "Geyser / Hot Water",
  ]);

  // Step 3: Rules & Preferences
  const [agreeZeroBrokerageToTenant, setAgreeZeroBrokerageToTenant] = useState(true);
  const [acceptPairs, setAcceptPairs] = useState(true);
  const [instantChatAlerts, setInstantChatAlerts] = useState(true);
  const [visitHours, setVisitHours] = useState("10:00 AM – 7:00 PM (All days)");

  useEffect(() => {
    const session = getCurrentUser();
    setUser(session);
    if (session) {
      // If agency was in session.name format "Name (Agency)", extract it
      const match = session.name?.match(/\((.+)\)/);
      if (match && match[1]) {
        setAgencyName(match[1]);
      } else {
        setAgencyName("Independent Licensed Broker");
      }
      if (session.phone) {
        setPhone(session.phone);
      }
    }
  }, []);

  const handleToggleCorridor = (cName: string) => {
    if (selectedCorridors.includes(cName)) {
      if (selectedCorridors.length > 1) {
        setSelectedCorridors(selectedCorridors.filter((c) => c !== cName));
      }
    } else {
      setSelectedCorridors([...selectedCorridors, cName]);
    }
  };

  const handleToggleAmenity = (amenity: string) => {
    if (amenities.includes(amenity)) {
      setAmenities(amenities.filter((a) => a !== amenity));
    } else {
      setAmenities([...amenities, amenity]);
    }
  };

  const handleAddPresetPhoto = (index: number, src: string) => {
    const updated = [...photos];
    updated[index] = src;
    setPhotos(updated);
  };

  const handleRemovePhoto = (index: number) => {
    setPhotos(photos.filter((_, i) => i !== index));
  };

  const [completing, setCompleting] = useState(false);
  const [completeError, setCompleteError] = useState("");

  /**
   * Save the broker's business profile (and, unless skipped, their first listing)
   * to the backend, then enter the portal. `skip` = header "Skip to Dashboard".
   */
  const handleCompleteOnboarding = async (skip: boolean | React.MouseEvent = false) => {
    const skipping = skip === true;
    if (!user) {
      router.push("/login");
      return;
    }
    setCompleting(true);
    setCompleteError("");

    const brokerProfile: ProviderProfile = {
      agencyName: agencyName.trim() || "Independent Broker",
      reraNumber: reraNumber.trim(),
      phone: phone.trim() || user.phone || "",
      corridors: selectedCorridors,
      inventorySize,
      agreeZeroBrokerageToTenant,
      acceptPairs,
      visitHours,
      completedAt: new Date().toISOString(),
    };

    const publishListing = !skipping && !skipListing && title.trim() && parseInt(rent, 10) > 0;
    const finalPhotos = photos.filter(Boolean);
    const listing = {
      title: title.trim(),
      type: propType,
      location: nearby.trim() ? `${location} (${nearby.trim()})` : location,
      rent: parseInt(rent, 10) || 0,
      deposit: parseInt(deposit, 10) || parseInt(rent, 10) || 0,
      status: "Active" as const,
      amenities,
      photos: finalPhotos.length ? finalPhotos : ["/flats/old-rajinder-nagar.jpg"],
      furnishing,
      preferredTenant,
      foodPolicy,
      description: description.trim(),
      leaseTerm: "11 Months Lease",
    };

    try {
      if (isApiMode()) {
        const res = await apiUpdateProviderProfile(brokerProfile);
        if (!res.data) throw new Error(res.error || "Could not save your agency profile.");
        updateSessionProviderProfile(res.data.provider_profile ?? brokerProfile);
        if (publishListing) {
          const created = await apiCreateProperty({
            title: listing.title,
            property_type: listing.type,
            location: listing.location,
            price_per_month: listing.rent,
            deposit: listing.deposit,
            amenities: listing.amenities,
            photos: listing.photos,
            furnishing: listing.furnishing,
            preferred_tenant: listing.preferredTenant,
            food_policy: listing.foodPolicy,
            description: listing.description,
            lease_term: listing.leaseTerm,
          });
          if (!created.data) throw new Error(created.error || "Profile saved, but the listing could not be published.");
        }
      } else {
        // Offline demo mode
        localStorage.setItem(`settlemate_broker_profile_${user.id}`, JSON.stringify(brokerProfile));
        updateSessionProviderProfile(brokerProfile);
        if (publishListing) {
          localStorage.setItem(
            `settlemate_broker_properties_${user.id}`,
            JSON.stringify([{ ...listing, id: `prop-brk-${Date.now()}`, enquiriesCount: 0 }])
          );
        }
      }
      window.dispatchEvent(new CustomEvent("settlemate_profile_updated"));
      router.push("/broker/dashboard");
    } catch (err: any) {
      const msg = err?.message || "Something went wrong. Please try again.";
      setCompleteError(msg);
      if (skipping) window.alert(msg);
      setCompleting(false);
    }
  };

  const brokerDisplayName = user?.name ? user.name.replace(/\s*\(.*\)/, "") : "Licensed Partner";

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--ivory)", display: "flex", flexDirection: "column" }}>
      {/* Top Header with Progress Bar */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          backgroundColor: "var(--ivory)",
          borderBottom: "1px solid var(--border-hairline)",
        }}
      >
        <div style={{ maxWidth: "1100px", margin: "0 auto", padding: "0 1.5rem" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: "64px" }}>
            <Link href="/broker/dashboard" style={{ display: "flex", alignItems: "center", gap: "0.625rem", textDecoration: "none" }}>
              <Image
                src="/logo -bg.png"
                alt="SettleMate Logo"
                width={32}
                height={24}
                priority
              />
              <span style={{ fontFamily: "var(--font-display)", fontSize: "1.25rem", fontWeight: 600, color: "var(--navy)" }}>
                Settle<span style={{ color: "var(--accent)" }}>·</span>Mate
              </span>
              <span className="broker-role-badge">Broker Portal</span>
            </Link>

            <div style={{ display: "flex", alignItems: "center", gap: "1.5rem" }}>
              <span style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--navy)" }}>
                Step {currentStep} of 3
              </span>
              <button
                type="button"
                onClick={() => handleCompleteOnboarding(true)}
                disabled={completing}
                style={{
                  background: "none",
                  border: "none",
                  fontSize: "0.8125rem",
                  color: "#666",
                  cursor: "pointer",
                  textDecoration: "underline",
                }}
              >
                Skip to Dashboard →
              </button>
            </div>
          </div>
        </div>

        {/* 2px Progress Track */}
        <div style={{ width: "100%", height: "2px", backgroundColor: "var(--border-hairline)" }}>
          <div
            style={{
              height: "100%",
              backgroundColor: "var(--navy)",
              width: currentStep === 1 ? "33%" : currentStep === 2 ? "66%" : "100%",
              transition: "width 0.3s ease",
            }}
          />
        </div>
      </header>

      {/* Main Content Area */}
      <main style={{ flex: 1, padding: "3rem 1.5rem 5rem" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1.3fr 0.9fr", gap: "3rem", alignItems: "start" }}>
            {/* Left Column: Interactive Form Steps */}
            <div>
              {/* STEP 1: Agency & Corridors */}
              {currentStep === 1 && (
                <div>
                  <span className="owner-eyebrow">Step 1 • Agency & Operating Corridors</span>
                  <h1 style={{ fontFamily: "var(--font-display)", fontSize: "1.875rem", fontWeight: 600, color: "var(--navy)", margin: "0.35rem 0 0.75rem" }}>
                    Configure your broker representation
                  </h1>
                  <p style={{ fontSize: "0.9375rem", color: "#555146", lineHeight: 1.5, marginBottom: "2rem" }}>
                    Specify your agency name, RERA credentials, and coverage corridors to receive aligned relocators and flatmate pairs.
                  </p>

                  <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                    <div className="owner-form-group">
                      <label className="owner-form-label">Agency / Firm Name *</label>
                      <input
                        type="text"
                        required
                        value={agencyName}
                        onChange={(e) => setAgencyName(e.target.value)}
                        placeholder="e.g. Apex Living Solutions / Independent Licensed Agent"
                        className="owner-form-input"
                      />
                    </div>

                    <div className="owner-form-row">
                      <div className="owner-form-group">
                        <label className="owner-form-label">RERA Registration / License Number</label>
                        <input
                          type="text"
                          value={reraNumber}
                          onChange={(e) => setReraNumber(e.target.value)}
                          placeholder="e.g. DLRERA2024A00918 (or Applied)"
                          className="owner-form-input"
                        />
                        <span style={{ fontSize: "0.75rem", color: "#888", marginTop: "0.25rem" }}>
                          RERA verified agencies receive priority badge on listings.
                        </span>
                      </div>

                      <div className="owner-form-group">
                        <label className="owner-form-label">Contact Mobile / WhatsApp *</label>
                        <input
                          type="text"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="e.g. 9876543210"
                          className="owner-form-input"
                        />
                      </div>
                    </div>

                    <div className="owner-form-group">
                      <label className="owner-form-label">Primary Operating Corridors *</label>
                      <p style={{ fontSize: "0.8125rem", color: "#666", marginBottom: "0.6rem" }}>
                        Select the primary neighborhoods where you manage residential flats and rooms:
                      </p>
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                        {CORRIDOR_OPTIONS.map((c) => {
                          const isSelected = selectedCorridors.includes(c.name);
                          return (
                            <div
                              key={c.id}
                              onClick={() => handleToggleCorridor(c.name)}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                padding: "0.75rem 1rem",
                                borderRadius: "3px",
                                border: isSelected ? "1.5px solid var(--navy)" : "1px solid var(--border-hairline)",
                                backgroundColor: isSelected ? "rgba(23, 37, 65, 0.04)" : "#fff",
                                cursor: "pointer",
                                transition: "all 0.15s ease",
                              }}
                            >
                              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  readOnly
                                  style={{ cursor: "pointer" }}
                                />
                                <div>
                                  <div style={{ fontWeight: 600, fontSize: "0.9375rem", color: "var(--navy)" }}>
                                    {c.name}
                                  </div>
                                </div>
                              </div>
                              <span style={{ fontSize: "0.75rem", color: "#065f46", fontWeight: 500, backgroundColor: "#ecfdf5", padding: "0.2rem 0.5rem", borderRadius: "2px" }}>
                                {c.demand}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="owner-form-group">
                      <label className="owner-form-label">Current Managed Portfolio Size</label>
                      <div style={{ display: "flex", gap: "0.75rem" }}>
                        {["1–5 properties", "6–20 properties", "20+ properties"].map((size) => (
                          <button
                            key={size}
                            type="button"
                            onClick={() => setInventorySize(size)}
                            className={inventorySize === size ? "owner-btn-primary" : "owner-btn-secondary"}
                            style={{ flex: 1, padding: "0.55rem 0.5rem", fontSize: "0.8125rem" }}
                          >
                            {size}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div style={{ marginTop: "1rem", display: "flex", justifyContent: "flex-end" }}>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(2)}
                        className="owner-btn-primary"
                        style={{ padding: "0.75rem 1.75rem" }}
                      >
                        Continue to Add First Listing →
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: Add First Listing */}
              {currentStep === 2 && (
                <div>
                  <span className="owner-eyebrow">Step 2 • First Managed Property</span>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", margin: "0.35rem 0 0.75rem" }}>
                    <h1 style={{ fontFamily: "var(--font-display)", fontSize: "1.875rem", fontWeight: 600, color: "var(--navy)", margin: 0 }}>
                      List your first accommodation
                    </h1>
                    <button
                      type="button"
                      onClick={() => setSkipListing(!skipListing)}
                      style={{
                        background: "none",
                        border: "none",
                        color: skipListing ? "#065f46" : "#666",
                        fontSize: "0.8125rem",
                        cursor: "pointer",
                        textDecoration: "underline",
                      }}
                    >
                      {skipListing ? "✓ Will list now instead" : "Skip this step (list later)"}
                    </button>
                  </div>

                  {skipListing ? (
                    <div style={{ padding: "2.5rem 1.5rem", textAlign: "center", backgroundColor: "#fff", border: "1px dashed #cbd5e1", borderRadius: "3px", margin: "1.5rem 0" }}>
                      <div style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>📋</div>
                      <h3 style={{ fontSize: "1.125rem", fontWeight: 600, color: "var(--navy)", marginBottom: "0.35rem" }}>
                        Skipping property creation
                      </h3>
                      <p style={{ fontSize: "0.875rem", color: "#666", maxWidth: "400px", margin: "0 auto 1.5rem", lineHeight: 1.5 }}>
                        You can add your listings anytime from your Broker Dashboard using our 3-photo quick uploader.
                      </p>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(3)}
                        className="owner-btn-primary"
                      >
                        Continue to Step 3 →
                      </button>
                    </div>
                  ) : (
                    <div>
                      <p style={{ fontSize: "0.9375rem", color: "#555146", lineHeight: 1.5, marginBottom: "1.5rem" }}>
                        Upload up to 3 high-resolution photos and specify accommodation details for prospective relocators.
                      </p>

                      <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                        {/* 3 Photos */}
                        <div className="owner-form-group">
                          <label className="owner-form-label">Property Photos (Up to 3 Photos)</label>
                          <div className="owner-photo-slots-grid">
                            {[0, 1, 2].map((slotIdx) => {
                              const currentPhoto = photos[slotIdx];
                              const slotLabels = ["1. Main Bedroom / Study", "2. Living / Dining", "3. Balcony / Kitchen"];
                              return (
                                <div key={slotIdx} className="owner-photo-slot-card">
                                  <span className="owner-photo-slot-label">{slotLabels[slotIdx]}</span>
                                  {currentPhoto ? (
                                    <div className="owner-photo-preview-box">
                                      <img src={currentPhoto} alt={`Slot ${slotIdx + 1}`} className="owner-slot-preview-img" />
                                      <button
                                        type="button"
                                        onClick={() => handleRemovePhoto(slotIdx)}
                                        className="owner-photo-remove-btn"
                                      >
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
                                          onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (file) {
                                              const reader = new FileReader();
                                              reader.onload = (ev) => {
                                                if (ev.target?.result) {
                                                  handleAddPresetPhoto(slotIdx, ev.target.result as string);
                                                }
                                              };
                                              reader.readAsDataURL(file);
                                            }
                                          }}
                                        />
                                      </label>
                                      <span className="owner-photo-or-text">or choose preset</span>
                                      <select
                                        className="owner-preset-select"
                                        defaultValue=""
                                        onChange={(e) => {
                                          if (e.target.value) {
                                            handleAddPresetPhoto(slotIdx, e.target.value);
                                            e.target.value = "";
                                          }
                                        }}
                                      >
                                        <option value="" disabled>Choose Preset...</option>
                                        {SAMPLE_PRESET_PHOTOS.map((p, idx) => (
                                          <option key={idx} value={p.src}>{p.label}</option>
                                        ))}
                                      </select>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Title & Type */}
                        <div className="owner-form-row">
                          <div className="owner-form-group">
                            <label className="owner-form-label">Property Title *</label>
                            <input
                              type="text"
                              required
                              value={title}
                              onChange={(e) => setTitle(e.target.value)}
                              placeholder="e.g. 2BHK Builder Floor with Study Desks"
                              className="owner-form-input"
                            />
                          </div>

                          <div className="owner-form-group">
                            <label className="owner-form-label">Property Type *</label>
                            <select
                              value={propType}
                              onChange={(e) => setPropType(e.target.value)}
                              className="owner-form-select"
                            >
                              <option value="2BHK Shared Flat">2BHK Shared Flat</option>
                              <option value="1BHK Flat">1BHK Flat</option>
                              <option value="3BHK Flat">3BHK Flat</option>
                              <option value="Studio Apartment">Studio Apartment</option>
                              <option value="Private Room in Shared Flat">Private Room in Shared Flat</option>
                            </select>
                          </div>
                        </div>

                        {/* Corridor & Landmark */}
                        <div className="owner-form-row">
                          <div className="owner-form-group">
                            <label className="owner-form-label">Corridor / Location *</label>
                            <input
                              type="text"
                              required
                              value={location}
                              onChange={(e) => setLocation(e.target.value)}
                              placeholder="e.g. Old Rajinder Nagar, Delhi NCR"
                              className="owner-form-input"
                            />
                          </div>

                          <div className="owner-form-group">
                            <label className="owner-form-label">Nearby Landmark / Metro</label>
                            <input
                              type="text"
                              value={nearby}
                              onChange={(e) => setNearby(e.target.value)}
                              placeholder="e.g. Near Karol Bagh Metro & library"
                              className="owner-form-input"
                            />
                          </div>
                        </div>

                        {/* Rent & Deposit */}
                        <div className="owner-form-row">
                          <div className="owner-form-group">
                            <label className="owner-form-label">Monthly Rent (₹) *</label>
                            <input
                              type="number"
                              required
                              value={rent}
                              onChange={(e) => setRent(e.target.value)}
                              placeholder="16000"
                              className="owner-form-input"
                            />
                          </div>

                          <div className="owner-form-group">
                            <label className="owner-form-label">Security Deposit (₹)</label>
                            <input
                              type="number"
                              value={deposit}
                              onChange={(e) => setDeposit(e.target.value)}
                              placeholder="16000"
                              className="owner-form-input"
                            />
                          </div>
                        </div>

                        {/* Furnishing & Preference */}
                        <div className="owner-form-row">
                          <div className="owner-form-group">
                            <label className="owner-form-label">Furnishing Status</label>
                            <select
                              value={furnishing}
                              onChange={(e) => setFurnishing(e.target.value)}
                              className="owner-form-select"
                            >
                              <option value="Fully Furnished">Fully Furnished</option>
                              <option value="Semi-Furnished">Semi-Furnished</option>
                              <option value="Unfurnished">Unfurnished</option>
                            </select>
                          </div>

                          <div className="owner-form-group">
                            <label className="owner-form-label">Preferred Tenants</label>
                            <select
                              value={preferredTenant}
                              onChange={(e) => setPreferredTenant(e.target.value)}
                              className="owner-form-select"
                            >
                              <option value="UPSC & Civil Services Aspirants">UPSC & Civil Services Aspirants</option>
                              <option value="Students & Working Professionals">Students & Working Professionals</option>
                              <option value="Working Professionals Only">Working Professionals Only</option>
                              <option value="Female Only">Female Only</option>
                              <option value="Male Only">Male Only</option>
                              <option value="Any Verified Relocators">Any Verified Relocators</option>
                            </select>
                          </div>
                        </div>

                        {/* Amenities */}
                        <div className="owner-form-group">
                          <label className="owner-form-label">Available Amenities</label>
                          <div className="owner-amenities-checkboxes">
                            {AVAILABLE_AMENITIES.map((amenity) => (
                              <label key={amenity} className="owner-checkbox-label">
                                <input
                                  type="checkbox"
                                  checked={amenities.includes(amenity)}
                                  onChange={() => handleToggleAmenity(amenity)}
                                />
                                <span>{amenity}</span>
                              </label>
                            ))}
                          </div>
                        </div>

                        <div style={{ marginTop: "1rem", display: "flex", justifyContent: "space-between" }}>
                          <button
                            type="button"
                            onClick={() => setCurrentStep(1)}
                            className="owner-btn-secondary"
                          >
                            ← Back
                          </button>
                          <button
                            type="button"
                            onClick={() => setCurrentStep(3)}
                            className="owner-btn-primary"
                            style={{ padding: "0.75rem 1.75rem" }}
                          >
                            Continue to Final Step →
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: Verification & Rules */}
              {currentStep === 3 && (
                <div>
                  <span className="owner-eyebrow">Step 3 • Matching Rules & Commitments</span>
                  <h1 style={{ fontFamily: "var(--font-display)", fontSize: "1.875rem", fontWeight: 600, color: "var(--navy)", margin: "0.35rem 0 0.75rem" }}>
                    Tenant matching commitments
                  </h1>
                  <p style={{ fontSize: "0.9375rem", color: "#555146", lineHeight: 1.5, marginBottom: "2rem" }}>
                    SettleMate operates on transparency and mutual consent. Confirm your operational standards below.
                  </p>

                  <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                    <div className="owner-card" style={{ padding: "1.25rem", backgroundColor: "#fff" }}>
                      <label style={{ display: "flex", alignItems: "flex-start", gap: "0.75rem", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={agreeZeroBrokerageToTenant}
                          onChange={(e) => setAgreeZeroBrokerageToTenant(e.target.checked)}
                          style={{ marginTop: "0.25rem" }}
                        />
                        <div>
                          <div style={{ fontWeight: 600, fontSize: "0.9375rem", color: "var(--navy)" }}>
                            Zero Brokerage Charged to Relocators *
                          </div>
                          <div style={{ fontSize: "0.8125rem", color: "#666", lineHeight: 1.5, marginTop: "0.25rem" }}>
                            I agree that tenant flatmates connecting via SettleMate will not be charged brokerage or viewing commission fees.
                          </div>
                        </div>
                      </label>
                    </div>

                    <div className="owner-card" style={{ padding: "1.25rem", backgroundColor: "#fff" }}>
                      <label style={{ display: "flex", alignItems: "flex-start", gap: "0.75rem", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={acceptPairs}
                          onChange={(e) => setAcceptPairs(e.target.checked)}
                          style={{ marginTop: "0.25rem" }}
                        />
                        <div>
                          <div style={{ fontWeight: 600, fontSize: "0.9375rem", color: "var(--navy)" }}>
                            Priority for Connected 2-Person Flatmate Pairs
                          </div>
                          <div style={{ fontSize: "0.8125rem", color: "#666", lineHeight: 1.5, marginTop: "0.25rem" }}>
                            Give preference to pre-screened flatmate pairs ready to sign 11-month leases for 2BHK/3BHK inventory.
                          </div>
                        </div>
                      </label>
                    </div>

                    <div className="owner-card" style={{ padding: "1.25rem", backgroundColor: "#fff" }}>
                      <label style={{ display: "flex", alignItems: "flex-start", gap: "0.75rem", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={instantChatAlerts}
                          onChange={(e) => setInstantChatAlerts(e.target.checked)}
                          style={{ marginTop: "0.25rem" }}
                        />
                        <div>
                          <div style={{ fontWeight: 600, fontSize: "0.9375rem", color: "var(--navy)" }}>
                            Direct Messaging & Real-Time Inquiries
                          </div>
                          <div style={{ fontSize: "0.8125rem", color: "#666", lineHeight: 1.5, marginTop: "0.25rem" }}>
                            Allow verified relocators to initiate chat once their visit request is accepted by you.
                          </div>
                        </div>
                      </label>
                    </div>

                    <div className="owner-form-group">
                      <label className="owner-form-label">Available Visit Hours for Physical Viewings</label>
                      <input
                        type="text"
                        value={visitHours}
                        onChange={(e) => setVisitHours(e.target.value)}
                        placeholder="e.g. 10:00 AM – 7:00 PM (Monday – Sunday)"
                        className="owner-form-input"
                      />
                    </div>

                    <div style={{ marginTop: "1rem", display: "flex", justifyContent: "space-between" }}>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(2)}
                        className="owner-btn-secondary"
                      >
                        ← Back
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCompleteOnboarding(false)}
                        disabled={completing}
                        className="owner-btn-primary"
                        style={{ padding: "0.75rem 2rem", fontSize: "0.9375rem" }}
                      >
                        {completing ? "Saving..." : "Complete Onboarding & Enter Broker Portal →"}
                      </button>
                    </div>
                    {completeError && (
                      <div role="alert" style={{ marginTop: "0.75rem", color: "#b91c1c", fontSize: "0.875rem" }}>
                        {completeError}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Live Dossier & Summary */}
            <aside>
              <div
                style={{
                  position: "sticky",
                  top: "96px",
                  backgroundColor: "#fff",
                  border: "1px solid var(--border-hairline)",
                  borderRadius: "3px",
                  padding: "1.5rem",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1rem" }}>
                  <span className="owner-eyebrow" style={{ margin: 0 }}>Broker Summary</span>
                  <span className="broker-agency-tag">Verified Partner</span>
                </div>

                <div style={{ borderBottom: "1px solid #eee", paddingBottom: "1rem", marginBottom: "1rem" }}>
                  <h3 style={{ fontSize: "1.125rem", fontWeight: 600, color: "var(--navy)", margin: 0 }}>
                    {brokerDisplayName}
                  </h3>
                  <div style={{ fontSize: "0.8125rem", color: "#666", marginTop: "0.2rem" }}>
                    {agencyName || "Independent Broker"}
                  </div>
                  {reraNumber ? (
                    <div style={{ fontSize: "0.75rem", color: "#065f46", marginTop: "0.35rem", fontWeight: 600 }}>
                      RERA: {reraNumber}
                    </div>
                  ) : (
                    <div style={{ fontSize: "0.75rem", color: "#92400e", marginTop: "0.35rem" }}>
                      RERA: Verification Pending
                    </div>
                  )}
                </div>

                {/* Operating Corridors */}
                <div style={{ marginBottom: "1.25rem" }}>
                  <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "#888", textTransform: "uppercase", marginBottom: "0.35rem" }}>
                    Coverage Corridors
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                    {selectedCorridors.map((c, i) => (
                      <span key={i} className="owner-chip" style={{ fontSize: "0.6875rem" }}>
                        📍 {c}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Listing Preview if on step 2/3 */}
                {currentStep >= 2 && !skipListing && title && (
                  <div style={{ borderTop: "1px solid #eee", paddingTop: "1rem", marginBottom: "1rem" }}>
                    <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "#888", textTransform: "uppercase", marginBottom: "0.5rem" }}>
                      Pending First Listing
                    </div>
                    <div style={{ width: "100%", height: "120px", borderRadius: "3px", overflow: "hidden", marginBottom: "0.5rem" }}>
                      <img
                        src={photos[0] || "/flats/old-rajinder-nagar.jpg"}
                        alt={title}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    </div>
                    <div style={{ fontWeight: 600, fontSize: "0.875rem", color: "var(--navy)" }}>
                      {title}
                    </div>
                    <div style={{ fontSize: "0.8125rem", color: "#065f46", fontWeight: 700, marginTop: "0.25rem" }}>
                      ₹{parseInt(rent, 10).toLocaleString() || "16,000"}/mo
                    </div>
                  </div>
                )}

                {/* SettleMate Benefits Box */}
                <div style={{ backgroundColor: "var(--ivory)", padding: "1rem", borderRadius: "3px", fontSize: "0.8125rem", color: "#555" }}>
                  <div style={{ fontWeight: 600, color: "var(--navy)", marginBottom: "0.35rem" }}>
                    What happens next?
                  </div>
                  <ul style={{ paddingLeft: "1.1rem", margin: 0, lineHeight: 1.6 }}>
                    <li>Instant access to pre-screened flatmate pairs</li>
                    <li>Direct mutual consent chat</li>
                    <li>No upfront listing fees</li>
                  </ul>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}
