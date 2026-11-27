"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { getCurrentUser, UserSession, RegisteredMover } from "@/lib/auth";
import {
  sendConnectionRequest,
  syncConnectionsFromApi,
  getAllConnectionRequests,
  CONNECTIONS_CHANGED_EVENT,
} from "@/lib/connections";
import { isApiMode, apiGetProperties, ApiProperty, PublicVerification } from "@/lib/api";
import { TrustLabels, VerificationDetails, ReportListingDialog } from "@/components/verification/ListingTrust";
import PlaceReviewExtras from "@/components/rental/PlaceReviewExtras";
import { apiReviewSummaries, ReviewSummary } from "@/lib/rental";

interface Place {
  id: string;
  title: string;
  type: string;
  location: string;
  rent: number;
  deposit: number;
  amenities: string[];
  photos: string[];
  ownerName: string;
  ownerType: string;
  furnishing: string;
  description: string;
  availableDate: string;
  /** Real user id of the owner/broker (API mode) */
  ownerId?: string;
  verification?: PublicVerification | null;
}

function apiToPlace(p: ApiProperty): Place {
  return {
    id: p.id,
    title: p.title,
    type: p.property_type,
    location: p.location,
    rent: p.price_per_month,
    deposit: p.deposit,
    amenities: p.amenities || [],
    photos: p.photos && p.photos.length ? p.photos : [p.image_src || "/pic1.jpg"],
    ownerName: p.owner_name,
    ownerType: p.owner_type,
    furnishing: p.furnishing || "Semi-Furnished",
    description: p.description || "",
    availableDate: p.available_date,
    ownerId: p.owner_id,
    verification: p.verification,
  };
}

type EnquiryState = "none" | "sent" | "connected";

const DEFAULT_PLACES: Place[] = [
  // Kriti's 3 Actual Listed Properties
  {
    id: "prop-kriti-01",
    title: "1 BHK",
    type: "1BHK Flat",
    location: "sector 51 , gurgaon (Near near artimis hospital)",
    rent: 16000,
    deposit: 16000,
    amenities: [
      "Air Conditioning (AC)",
      "Power Backup 24x7",
      "High-speed Wi-Fi",
      "Geyser / Hot Water",
      "Washing Machine",
      "Balcony with Natural Light",
      "Attached Washroom",
      "RO Drinking Water",
    ],
    photos: ["/pic1.jpg", "/pic3.jpg", "/pic4.jpg"],
    ownerName: "Kriti",
    ownerType: "Direct Owner",
    furnishing: "Semi-Furnished",
    description: "Well-maintained 1BHK Flat in sector 51 , gurgaon. Ideal for verified relocators.",
    availableDate: "Dec 2026",
  },
  {
    id: "prop-kriti-02",
    title: "1BHK",
    type: "1BHK Flat",
    location: "Old Rajinder Nagar, Delhi NCR",
    rent: 16000,
    deposit: 16000,
    amenities: [
      "Air Conditioning (AC)",
      "Power Backup 24x7",
      "High-speed Wi-Fi",
      "Geyser / Hot Water",
      "Washing Machine",
      "Balcony with Natural Light",
      "Attached Washroom",
      "RO Drinking Water",
    ],
    photos: ["/flats/old-rajinder-nagar.jpg", "/pic3.jpg", "/pic4.jpg"],
    ownerName: "Kriti",
    ownerType: "Direct Owner",
    furnishing: "Semi-Furnished",
    description: "Well-maintained 1BHK Flat in Old Rajinder Nagar, Delhi NCR. Ideal for verified relocators.",
    availableDate: "Dec 2026",
  },
  {
    id: "prop-kriti-03",
    title: "Well-maintained 2BHK Shared Flat in Old Rajinder Nagar",
    type: "2BHK Shared Flat",
    location: "Old Rajinder Nagar, Delhi NCR",
    rent: 16000,
    deposit: 16000,
    amenities: [
      "Air Conditioning (AC)",
      "Power Backup 24x7",
      "High-speed Wi-Fi",
      "Geyser / Hot Water",
      "RO Drinking Water",
      "Balcony with Natural Light",
      "Gated Society / CCTV",
      "Washing Machine",
      "Refrigerator",
    ],
    photos: ["/pic 2.jpg", "/pic3.jpg", "/flats/old-rajinder-nagar.jpg"],
    ownerName: "Kriti",
    ownerType: "Direct Owner",
    furnishing: "Semi-Furnished",
    description: "Well-maintained 2BHK Shared Flat in Old Rajinder Nagar, Delhi NCR. Ideal for verified relocators.",
    availableDate: "Dec 2026",
  },
  // Neha's 3 Actual Listed Properties
  {
    id: "prop-neha-01",
    title: "2BHK",
    type: "2BHK Flat",
    location: "sector 52 (Near artimis hospital)",
    rent: 18000,
    deposit: 18000,
    amenities: [
      "Air Conditioning (AC)",
      "Power Backup 24x7",
      "High-speed Wi-Fi",
      "RO Drinking Water",
      "Attached Washroom",
      "Geyser / Hot Water",
      "Washing Machine",
      "Balcony with Natural Light",
      "Gated Society / CCTV",
      "Refrigerator",
    ],
    photos: ["/pic1.jpg", "/pic3.jpg", "/pic4.jpg"],
    ownerName: "Neha",
    ownerType: "Direct Owner",
    furnishing: "Semi-Furnished",
    description: "Well-maintained 2BHK Flat in sector 52 . Ideal for verified relocators.",
    availableDate: "Dec 2026",
  },
  {
    id: "prop-neha-02",
    title: "1BHK",
    type: "1BHK Flat",
    location: "karol bagh (Near metro)",
    rent: 16000,
    deposit: 16000,
    amenities: [
      "Air Conditioning (AC)",
      "Power Backup 24x7",
      "High-speed Wi-Fi",
      "RO Drinking Water",
      "Attached Washroom",
      "Geyser / Hot Water",
      "Washing Machine",
      "Balcony with Natural Light",
    ],
    photos: ["/pic 2.jpg", "/pic3.jpg", "/pic4.jpg"],
    ownerName: "Neha",
    ownerType: "Direct Owner",
    furnishing: "Semi-Furnished",
    description: "Well-maintained 1BHK Flat in karol bagh. Ideal for verified relocators.",
    availableDate: "Dec 2026",
  },
  {
    id: "prop-neha-03",
    title: "2BHK Flat Minimalist Look",
    type: "2BHK Shared Flat",
    location: "Old Rajinder Nagar, Delhi NCR (Near Kumar book shop)",
    rent: 16000,
    deposit: 16000,
    amenities: [
      "Air Conditioning (AC)",
      "Power Backup 24x7",
      "High-speed Wi-Fi",
      "Geyser / Hot Water",
      "Attached Washroom",
      "Washing Machine",
      "Refrigerator",
      "Balcony with Natural Light",
      "Gated Society / CCTV",
    ],
    photos: ["/flats/old-rajinder-nagar.jpg", "/pic 2.jpg", "/pic1.jpg"],
    ownerName: "Neha",
    ownerType: "Direct Owner",
    furnishing: "Semi-Furnished",
    description: "Well-maintained 2BHK Flat in Old Rajinder Nagar, Delhi NCR. Ideal for verified relocators.",
    availableDate: "Dec 2026",
  },
];

export default function PlacesPage() {
  const searchParams = useSearchParams();
  const targetId = searchParams.get("id");

  const [places, setPlaces] = useState<Place[]>(DEFAULT_PLACES);
  const [selectedCorridor, setSelectedCorridor] = useState<string>("all");
  const [activePhotoIdx, setActivePhotoIdx] = useState<Record<string, number>>({});
  const [enquirySent, setEnquirySent] = useState<Record<string, boolean>>({});

  const [ownerStatus, setOwnerStatus] = useState<Record<string, EnquiryState>>({});
  const [enquiryError, setEnquiryError] = useState<Record<string, string>>({});
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [detailsFor, setDetailsFor] = useState<Place | null>(null);
  const [summaries, setSummaries] = useState<Record<string, ReviewSummary>>({});
  const [reportFor, setReportFor] = useState<Place | null>(null);

  // Which owners/brokers this relocator already has a connection with
  const refreshOwnerStatus = () => {
    const me = getCurrentUser();
    if (!me) return;
    const map: Record<string, EnquiryState> = {};
    getAllConnectionRequests().forEach((c) => {
      if (c.fromUserId !== me.id && c.toUserId !== me.id) return;
      const other = c.fromUserId === me.id ? c.toUserId : c.fromUserId;
      if (c.status === "accepted") map[other] = "connected";
      else if (c.status === "pending") map[other] = "sent";
    });
    setOwnerStatus(map);
  };

  useEffect(() => {
    if (isApiMode()) {
      // Real listings from every owner and broker
      setPlaces([]);
      setLoadingPlaces(true);
      apiGetProperties()
        .then((res) => {
          const list = res.data ? res.data.map(apiToPlace) : [];
          setPlaces(list);
          if (list.length) apiReviewSummaries(list.map((p) => p.id)).then((r) => r.data && setSummaries(r.data));
        })
        .finally(() => setLoadingPlaces(false));
      syncConnectionsFromApi().then(refreshOwnerStatus).catch(() => {});
      window.addEventListener(CONNECTIONS_CHANGED_EVENT, refreshOwnerStatus);
      return () => window.removeEventListener(CONNECTIONS_CHANGED_EVENT, refreshOwnerStatus);
    }

    // ---- offline demo mode: hard-coded places + owner listings saved in this browser ----
    const allStoredProps: Place[] = [...DEFAULT_PLACES];
    const initialSent: Record<string, boolean> = {};
    if (typeof window !== "undefined") {
      DEFAULT_PLACES.forEach((p) => {
        if (localStorage.getItem(`settlemate_enquiry_sent_${p.id}`) === "true") {
          initialSent[p.id] = true;
        }
      });

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("settlemate_owner_properties_")) {
          try {
            const raw = localStorage.getItem(key);
            if (raw) {
              const list = JSON.parse(raw);
              if (Array.isArray(list)) {
                list.forEach((item) => {
                  // Only add real properties that are not old dummy entries
                  if (
                    item.id !== "prop-01" &&
                    item.id !== "prop-02" &&
                    !allStoredProps.some((p) => p.id === item.id)
                  ) {
                    allStoredProps.push({
                      id: item.id,
                      title: item.title,
                      type: item.type,
                      location: item.location,
                      rent: item.rent,
                      deposit: item.deposit,
                      amenities: item.amenities || [],
                      photos: item.photos && item.photos.length > 0 ? item.photos : ["/pic1.jpg"],
                      ownerName: item.ownerName || (key.includes("neha") ? "Neha" : key.includes("kriti") ? "Kriti" : "Property Owner"),
                      ownerType: "Direct Owner",
                      furnishing: item.furnishing || "Semi-Furnished",
                      description: item.description || "Direct owner flat for verified relocators.",
                      availableDate: "Dec 2026",
                    });
                  }
                });
              }
            }
          } catch {
            // ignore
          }
        }
      }
    }
    setPlaces(allStoredProps);
    setEnquirySent(initialSent);
  }, []);

  const handleSendEnquiry = async (placeId: string) => {
    const currentUser = getCurrentUser();
    const place = places.find((p) => p.id === placeId);
    if (!place || !currentUser) return;

    if (isApiMode()) {
      if (!place.ownerId) return;
      setEnquiryError((e) => ({ ...e, [placeId]: "" }));
      setEnquirySent((prev) => ({ ...prev, [placeId]: true }));
      try {
        const req = await sendConnectionRequest(
          currentUser,
          { id: place.ownerId, name: place.ownerName, email: "" },
          `Hi ${place.ownerName.split(" ")[0]}, I'm interested in "${place.title}" (₹${place.rent.toLocaleString("en-IN")}/mo). Could we arrange a visit?`,
          place.id
        );
        setOwnerStatus((m) => ({ ...m, [place.ownerId!]: req.status === "accepted" ? "connected" : "sent" }));
      } catch (err: any) {
        setEnquirySent((prev) => ({ ...prev, [placeId]: false }));
        setEnquiryError((e) => ({ ...e, [placeId]: err?.message || "Could not send the enquiry." }));
      }
      return;
    }

    // ---- offline demo mode ----
    setEnquirySent((prev) => ({ ...prev, [placeId]: true }));
    try {
      localStorage.setItem(`settlemate_enquiry_sent_${placeId}`, "true");
    } catch {
      // ignore
    }
    sendConnectionRequest(
      currentUser,
      { id: place.ownerId || `owner-${place.id}`, name: place.ownerName, email: "", role: "owner" } as RegisteredMover,
      `Property Visit Enquiry: ${place.title}`,
      place.id
    ).catch(console.error);
  };

  const filteredPlaces = places.filter((p) => {
    if (targetId && p.id === targetId) return true;
    if (selectedCorridor === "all") return true;
    return p.location.toLowerCase().includes(selectedCorridor.toLowerCase());
  });

  return (
    <div style={{ maxWidth: "1140px", margin: "0 auto", paddingBottom: "4rem" }}>
      {/* Header */}
      <div style={{ borderBottom: "1px solid var(--border-light, #e5e3dc)", paddingBottom: "1.5rem", marginBottom: "2rem" }}>
        <span style={{ fontSize: "0.75rem", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--accent, #b44a2b)", display: "block", marginBottom: "0.375rem" }}>
          Verified Housing Inventory
        </span>
        <h1 style={{ fontFamily: "var(--font-display, Georgia, serif)", fontSize: "2.125rem", color: "var(--navy, #172541)", margin: "0 0 0.5rem" }}>
          Explore Shared Places & Direct Owner Flats
        </h1>
        <p style={{ fontSize: "0.9375rem", color: "var(--text-muted, #555146)", margin: 0 }}>
          Direct owner listings with zero brokerage. Filter by corridor, inspect room photos, and coordinate visits with your flatmate.
        </p>

        {/* Corridor Filters */}
        <div style={{ display: "flex", gap: "0.5rem", marginTop: "1.25rem", flexWrap: "wrap" }}>
          {[
            { label: "All Corridors", value: "all" },
            { label: "Old Rajinder Nagar", value: "rajinder" },
            { label: "Karol Bagh", value: "karol" },
            { label: "Gurgaon / Sector 51-52", value: "gurgaon" },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setSelectedCorridor(tab.value)}
              style={{
                padding: "0.45rem 1rem",
                borderRadius: "3px",
                fontSize: "0.8125rem",
                fontWeight: selectedCorridor === tab.value ? 600 : 500,
                border: "1px solid",
                borderColor: selectedCorridor === tab.value ? "var(--navy, #172541)" : "#ddd",
                backgroundColor: selectedCorridor === tab.value ? "var(--navy, #172541)" : "#ffffff",
                color: selectedCorridor === tab.value ? "#ffffff" : "var(--navy, #172541)",
                cursor: "pointer",
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loadingPlaces && <p style={{ color: "#777265" }}>Loading listings...</p>}
      {!loadingPlaces && filteredPlaces.length === 0 && (
        <p style={{ color: "#777265" }}>No listings in this corridor yet. Check back soon.</p>
      )}

      {/* Places Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(350px, 1fr))", gap: "1.75rem" }}>
        {filteredPlaces.map((place) => {
          const currentPhotoIdx = activePhotoIdx[place.id] || 0;
          const currentPhoto = place.photos[currentPhotoIdx] || place.photos[0] || "/pic1.jpg";
          const isEnquired = enquirySent[place.id];

          return (
            <div
              key={place.id}
              style={{
                backgroundColor: "#ffffff",
                border: "1px solid var(--border-light, #e5e3dc)",
                borderRadius: "4px",
                overflow: "hidden",
                display: "flex",
                flexDirection: "column",
              }}
            >
              {/* Photo Box with Gallery Navigator */}
              <div style={{ position: "relative", width: "100%", height: "220px", backgroundColor: "#f0ede4" }}>
                <img
                  src={currentPhoto}
                  alt={place.title}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />

                {/* 3 Photos Indicator Dots / Thumbs */}
                {place.photos.length > 1 && (
                  <div
                    style={{
                      position: "absolute",
                      bottom: "8px",
                      left: "50%",
                      transform: "translateX(-50%)",
                      display: "flex",
                      gap: "6px",
                      backgroundColor: "rgba(0,0,0,0.5)",
                      padding: "4px 8px",
                      borderRadius: "12px",
                    }}
                  >
                    {place.photos.map((_, pIdx) => (
                      <button
                        key={pIdx}
                        type="button"
                        onClick={() =>
                          setActivePhotoIdx((prev) => ({ ...prev, [place.id]: pIdx }))
                        }
                        style={{
                          width: "8px",
                          height: "8px",
                          borderRadius: "50%",
                          border: "none",
                          backgroundColor: currentPhotoIdx === pIdx ? "#ffffff" : "rgba(255,255,255,0.4)",
                          cursor: "pointer",
                          padding: 0,
                        }}
                        title={`View photo ${pIdx + 1}`}
                      />
                    ))}
                  </div>
                )}

                {/* Badges */}
                <span
                  style={{
                    position: "absolute",
                    top: "10px",
                    left: "10px",
                    backgroundColor: "rgba(23, 37, 65, 0.9)",
                    color: "#ffffff",
                    fontSize: "0.6875rem",
                    fontWeight: 600,
                    padding: "3px 8px",
                    borderRadius: "2px",
                    letterSpacing: "0.04em",
                  }}
                >
                  {place.type}
                </span>

                <span
                  style={{
                    position: "absolute",
                    top: "10px",
                    right: "10px",
                    backgroundColor: "#eaf5ea",
                    color: "#1e6b2b",
                    fontSize: "0.6875rem",
                    fontWeight: 600,
                    padding: "3px 8px",
                    borderRadius: "2px",
                    border: "1px solid #b7dfbc",
                  }}
                >
                  0% Brokerage
                </span>
              </div>

              {/* Place Info */}
              <div style={{ padding: "1.25rem", flex: 1, display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.25rem" }}>
                    <span style={{ fontSize: "0.6875rem", fontWeight: 600, color: "var(--accent, #b44a2b)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                      {place.ownerType || "Direct Owner"} &bull; {place.ownerName}
                    </span>
                  </div>
                  {isApiMode() && (
                    <div style={{ margin: "0.35rem 0 0.4rem", display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                      <TrustLabels verification={place.verification} />
                      <PlaceReviewExtras
                        propertyId={place.id}
                        title={place.title}
                        ownerId={place.ownerId}
                        ownerType={place.ownerType}
                        summary={summaries[place.id]}
                        connected={Boolean(place.ownerId && ownerStatus[place.ownerId] === "connected")}
                        canRecordTenancy={getCurrentUser()?.role === "relocator"}
                      />
                      <div style={{ display: "flex", gap: "0.85rem" }}>
                        <button type="button" onClick={() => setDetailsFor(place)}
                          style={{ background: "none", border: "none", padding: 0, fontSize: "0.72rem", color: "var(--navy, #172541)", textDecoration: "underline", cursor: "pointer" }}>
                          Verification details
                        </button>
                        <button type="button" onClick={() => setReportFor(place)}
                          style={{ background: "none", border: "none", padding: 0, fontSize: "0.72rem", color: "#b91c1c", textDecoration: "underline", cursor: "pointer" }}>
                          Report listing
                        </button>
                      </div>
                    </div>
                  )}
                  <h2 style={{ fontSize: "1.125rem", fontWeight: 600, color: "var(--navy, #172541)", margin: "0 0 0.25rem", lineHeight: 1.3 }}>
                    {place.title}
                  </h2>
                  <div style={{ fontSize: "0.8125rem", color: "var(--text-muted, #555146)" }}>
                    {place.location} &bull; {place.furnishing}
                  </div>
                </div>

                <p style={{ fontSize: "0.8125rem", color: "#444035", margin: 0, lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                  {place.description}
                </p>

                {/* Amenity Pills */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                  {place.amenities.slice(0, 4).map((a, i) => (
                    <span
                      key={i}
                      style={{
                        fontSize: "0.6875rem",
                        padding: "0.2rem 0.5rem",
                        backgroundColor: "#faf9f6",
                        border: "1px solid #ddd9ce",
                        borderRadius: "2px",
                        color: "#444035",
                      }}
                    >
                      {a}
                    </span>
                  ))}
                </div>

                {/* Price & CTA */}
                <div style={{ marginTop: "auto", borderTop: "1px solid #f0ede4", paddingTop: "0.875rem", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div>
                    <div style={{ fontFamily: "var(--font-display, Georgia, serif)", fontSize: "1.25rem", fontWeight: 600, color: "var(--navy, #172541)" }}>
                      ₹{place.rent.toLocaleString("en-IN")}<span style={{ fontSize: "0.75rem", fontWeight: 400, color: "#666" }}>/mo</span>
                    </div>
                    <div style={{ fontSize: "0.6875rem", color: "#777265" }}>Deposit: ₹{place.deposit.toLocaleString("en-IN")}</div>
                  </div>

                  {place.ownerId && ownerStatus[place.ownerId] === "connected" ? (
                    <Link
                      href={`/messages?with=${encodeURIComponent(place.ownerId)}`}
                      style={{ padding: "0.45rem 1rem", backgroundColor: "#1e6b2b", color: "#ffffff", borderRadius: "3px", fontSize: "0.8125rem", fontWeight: 600, textDecoration: "none" }}
                    >
                      Message {place.ownerType === "Verified Broker" ? "Broker" : "Owner"} &rarr;
                    </Link>
                  ) : isEnquired || (place.ownerId && ownerStatus[place.ownerId] === "sent") ? (
                    <span style={{ fontSize: "0.8125rem", color: "#1e6b2b", fontWeight: 600 }} title="Chat opens once they accept">
                      ✓ Enquiry Sent
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSendEnquiry(place.id)}
                      style={{
                        padding: "0.45rem 1rem",
                        backgroundColor: "var(--navy, #172541)",
                        color: "#ffffff",
                        border: "none",
                        borderRadius: "3px",
                        fontSize: "0.8125rem",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Request Visit &rarr;
                    </button>
                  )}
                </div>
                {enquiryError[place.id] && (
                  <div role="alert" style={{ fontSize: "0.75rem", color: "#b91c1c" }}>{enquiryError[place.id]}</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {detailsFor && (
        <VerificationDetails title={detailsFor.title} verification={detailsFor.verification} onClose={() => setDetailsFor(null)} />
      )}
      {reportFor && (
        <ReportListingDialog propertyId={reportFor.id} title={reportFor.title} onClose={() => setReportFor(null)} />
      )}
    </div>
  );
}
