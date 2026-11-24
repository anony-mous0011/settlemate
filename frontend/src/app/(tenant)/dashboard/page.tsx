"use client";

import VerifiedBadge from "@/components/verification/VerifiedBadge";
import IdentityNudge from "@/components/verification/IdentityNudge";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  getCurrentUser,
  getMovePreferences,
  getRegisteredMovers,
  UserSession,
  MovePreferences,
  RegisteredMover,
} from "@/lib/auth";
import {
  getIncomingPendingRequests,
  getConnectionStatus,
  syncConnectionsFromApi,
  ConnectionRequest,
} from "@/lib/connections";
import { isApiMode, apiGetMatches, apiGetProperties } from "@/lib/api";
import { Property } from "@/lib/mockData";
import "./dashboard.css";

const ACTUAL_FEED_PROPERTIES: Property[] = [
  // Kriti's 3 Actual Listed Properties
  {
    id: "prop-kriti-01",
    title: "1 BHK",
    propertyType: "1BHK Flat",
    pricePerMonth: 16000,
    deposit: 16000,
    location: "sector 51 , gurgaon (Near near artimis hospital)",
    city: "Gurugram",
    amenities: ["Air Conditioning (AC)", "Power Backup 24x7", "High-speed Wi-Fi", "Geyser / Hot Water"],
    availableDate: "Dec 2026",
    ownerName: "Kriti",
    ownerType: "Direct Owner",
    responseRate: "Responds in < 30m",
    imageSrc: "/pic1.jpg",
    imageTag: "Direct Owner Listing",
    roommatesNeeded: 1,
    description: "Well-maintained 1BHK Flat in sector 51 , gurgaon. Ideal for verified relocators.",
    viewsCount: 38,
    enquiriesCount: 2,
    status: "Active",
  },
  {
    id: "prop-kriti-02",
    title: "1BHK",
    propertyType: "1BHK Flat",
    pricePerMonth: 16000,
    deposit: 16000,
    location: "Old Rajinder Nagar, Delhi NCR",
    city: "Delhi NCR",
    amenities: ["Air Conditioning (AC)", "Power Backup 24x7", "High-speed Wi-Fi", "Geyser / Hot Water"],
    availableDate: "Dec 2026",
    ownerName: "Kriti",
    ownerType: "Direct Owner",
    responseRate: "Responds in < 30m",
    imageSrc: "/flats/old-rajinder-nagar.jpg",
    imageTag: "Direct Owner Listing",
    roommatesNeeded: 1,
    description: "Well-maintained 1BHK Flat in Old Rajinder Nagar, Delhi NCR. Ideal for verified relocators.",
    viewsCount: 46,
    enquiriesCount: 3,
    status: "Active",
  },
  {
    id: "prop-kriti-03",
    title: "Well-maintained 2BHK Shared Flat in Old Rajinder Nagar",
    propertyType: "2BHK Shared Flat",
    pricePerMonth: 16000,
    deposit: 16000,
    location: "Old Rajinder Nagar, Delhi NCR",
    city: "Delhi NCR",
    amenities: ["Air Conditioning (AC)", "Power Backup 24x7", "High-speed Wi-Fi", "RO Drinking Water"],
    availableDate: "Dec 2026",
    ownerName: "Kriti",
    ownerType: "Direct Owner",
    responseRate: "Responds in < 30m",
    imageSrc: "/pic 2.jpg",
    imageTag: "Direct Owner Listing",
    roommatesNeeded: 2,
    description: "Well-maintained 2BHK Shared Flat in Old Rajinder Nagar, Delhi NCR. Ideal for verified relocators.",
    viewsCount: 52,
    enquiriesCount: 2,
    status: "Active",
  },
  // Neha's 3 Actual Listed Properties
  {
    id: "prop-neha-01",
    title: "2BHK",
    propertyType: "2BHK Flat",
    pricePerMonth: 18000,
    deposit: 18000,
    location: "sector 52 (Near artimis hospital)",
    city: "Gurugram",
    amenities: ["Air Conditioning (AC)", "Power Backup 24x7", "High-speed Wi-Fi", "RO Drinking Water"],
    availableDate: "Dec 2026",
    ownerName: "Neha",
    ownerType: "Direct Owner",
    responseRate: "Responds in < 1 hr",
    imageSrc: "/pic1.jpg",
    imageTag: "Direct Owner Listing",
    roommatesNeeded: 2,
    description: "Well-maintained 2BHK Flat in sector 52 . Ideal for verified relocators.",
    viewsCount: 41,
    enquiriesCount: 1,
    status: "Active",
  },
  {
    id: "prop-neha-02",
    title: "1BHK",
    propertyType: "1BHK Flat",
    pricePerMonth: 16000,
    deposit: 16000,
    location: "karol bagh (Near metro)",
    city: "Delhi NCR",
    amenities: ["Air Conditioning (AC)", "Power Backup 24x7", "High-speed Wi-Fi", "RO Drinking Water"],
    availableDate: "Dec 2026",
    ownerName: "Neha",
    ownerType: "Direct Owner",
    responseRate: "Responds in < 1 hr",
    imageSrc: "/pic 2.jpg",
    imageTag: "Direct Owner Listing",
    roommatesNeeded: 1,
    description: "Well-maintained 1BHK Flat in karol bagh. Ideal for verified relocators.",
    viewsCount: 39,
    enquiriesCount: 2,
    status: "Active",
  },
  {
    id: "prop-neha-03",
    title: "2BHK Flat Minimalist Look",
    propertyType: "2BHK Shared Flat",
    pricePerMonth: 16000,
    deposit: 16000,
    location: "Old Rajinder Nagar, Delhi NCR (Near Kumar book shop)",
    city: "Delhi NCR",
    amenities: ["Air Conditioning (AC)", "Power Backup 24x7", "High-speed Wi-Fi", "Geyser / Hot Water"],
    availableDate: "Dec 2026",
    ownerName: "Neha",
    ownerType: "Direct Owner",
    responseRate: "Responds in < 1 hr",
    imageSrc: "/flats/old-rajinder-nagar.jpg",
    imageTag: "Direct Owner Listing",
    roommatesNeeded: 2,
    description: "Well-maintained 2BHK Flat in Old Rajinder Nagar, Delhi NCR. Ideal for verified relocators.",
    viewsCount: 64,
    enquiriesCount: 3,
    status: "Active",
  },
];

export default function TenantDashboard() {
  const [user, setUser] = useState<UserSession | null>(null);
  const [prefs, setPrefs] = useState<MovePreferences | null>(null);
  const [movers, setMovers] = useState<RegisteredMover[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<ConnectionRequest[]>([]);
  const [propertiesList, setPropertiesList] = useState<Property[]>(ACTUAL_FEED_PROPERTIES);

  useEffect(() => {
    const currentUser = getCurrentUser();
    setUser(currentUser);
    setPrefs(getMovePreferences());

    const allMovers = getRegisteredMovers();
    // Exclude the currently logged-in mover so Kartik sees Kajal, and Kajal sees Kartik
    const otherMovers = allMovers.filter((m) => {
      if (!currentUser) return true;
      const isSameEmail =
        m.email &&
        currentUser.email &&
        m.email.toLowerCase() === currentUser.email.toLowerCase();
      const isSameName =
        m.name &&
        currentUser.name &&
        m.name.toLowerCase() === currentUser.name.toLowerCase();
      return !isSameEmail && !isSameName;
    });
    setMovers(otherMovers);

    if (currentUser) {
      const incoming = getIncomingPendingRequests(currentUser);
      setIncomingRequests(incoming);
    }

    // When API mode is enabled, fetch live matches and connections from backend
    if (isApiMode()) {
      syncConnectionsFromApi()
        .then(() => {
          if (currentUser) {
            setIncomingRequests(getIncomingPendingRequests(currentUser));
          }
        })
        .catch(console.error);

      apiGetMatches()
        .then((res) => {
          if (res.data && res.data.length > 0) {
            const cleanMovers: RegisteredMover[] = res.data
              .filter(
                (m) =>
                  m &&
                  !m.name?.includes("Arjun") &&
                  !m.name?.includes("Neha") &&
                  !m.email?.includes("tester_") &&
                  (!currentUser || (
                    m.id !== currentUser.id &&
                    (!currentUser.email || m.email?.toLowerCase() !== currentUser.email.toLowerCase()) &&
                    (!currentUser.name || m.name?.toLowerCase() !== currentUser.name.toLowerCase())
                  ))
              )
              .map((m) => ({
                id: m.id,
                name: m.name,
                email: m.email,
                role: "relocator",
                phone: m.phone,
                age: m.age,
                occupation: m.occupation,
                location: m.location,
                timeline: m.timeline,
                budget: m.budget,
                habits: m.habits,
                initials: m.initials,
                identityVerified: Boolean(m.identity_verified),
              }));

            const defaultMovers = getRegisteredMovers().filter(
              (dm) =>
                dm &&
                !dm.name?.includes("Arjun") &&
                !dm.name?.includes("Neha") &&
                (!currentUser || (
                  dm.id !== currentUser.id &&
                  (!currentUser.email || dm.email?.toLowerCase() !== currentUser.email.toLowerCase()) &&
                  (!currentUser.name || dm.name?.toLowerCase() !== currentUser.name.toLowerCase())
                ))
            );

            const combined = [...cleanMovers];
            defaultMovers.forEach((dm) => {
              const exists = combined.some(
                (cm) => cm.id === dm.id || (cm.email && dm.email && cm.email.toLowerCase() === dm.email.toLowerCase())
              );
              if (!exists) {
                combined.push(dm);
              }
            });

            setMovers(combined);
          }
        })
        .catch(console.error);

      apiGetProperties()
        .then((res) => {
          if (res.data && res.data.length > 0) {
            const mappedProps: Property[] = res.data.map((p) => ({
              id: p.id,
              title: p.title,
              propertyType: p.property_type,
              pricePerMonth: p.price_per_month,
              deposit: p.deposit,
              location: p.location,
              city: p.city,
              amenities: p.amenities || [],
              availableDate: p.available_date,
              ownerName: p.owner_name,
              ownerType: p.owner_type,
              responseRate: "Under 1 hr",
              imageSrc: p.image_src || "/flats/old-rajinder-nagar.jpg",
              imageTag: `Direct Owner (${p.owner_name})`,
              roommatesNeeded: p.roommates_needed,
              description: p.description || "",
              viewsCount: 24,
              enquiriesCount: 3,
              status: "Active",
            }));

            // Filter to include only actual listed properties from Kriti or Neha or newly added owner listings
            const filtered = mappedProps.filter(
              (p) =>
                p.ownerName === "Kriti" ||
                p.ownerName === "Neha" ||
                p.id.startsWith("prop-kriti") ||
                p.id.startsWith("prop-neha")
            );

            if (filtered.length > 0) {
              setPropertiesList(filtered);
            }
          }
        })
        .catch(console.error);
    }
  }, []);

  const displayName = user?.name ? user.name.split(" ")[0] : "there";
  const targetLocality = prefs?.locality || "Old Rajinder Nagar";
  const targetTimeline = prefs?.moveInMonth || "Dec 2026";
  const targetBudget = prefs?.budgetRange || "₹12,000 – 18,000 / mo";
  const foodPref = prefs?.foodPreference || "Vegetarian kitchen only";
  const schedulePref = prefs?.schedulePreference || "Early riser";

  const topProperties = propertiesList.slice(0, 6);

  return (
    <div className="dashboard-wrap">
      <IdentityNudge />
      {/* 1. Greeting */}
      <div className="dashboard-greeting">
        <h1 className="greeting-title">Hello, {displayName}</h1>
        <p className="greeting-sub">
          Here are your matched flatmates and direct owner housing options for your move to Delhi NCR.
        </p>
      </div>

      {/* Incoming Connection Notification Alert */}
      {incomingRequests.length > 0 && (
        <div className="dash-incoming-alert-banner">
          <div className="dash-incoming-alert-content">
            <span className="dash-incoming-alert-dot">●</span>
            <div>
              <strong className="dash-incoming-alert-title">
                {incomingRequests.length === 1
                  ? `${incomingRequests[0].fromUserName} sent you a connection request!`
                  : `You have ${incomingRequests.length} new connection requests!`}
              </strong>
              <p className="dash-incoming-alert-desc">
                They want to coordinate accommodation in {targetLocality}. Review their living routine and connect to unlock direct messaging.
              </p>
            </div>
          </div>
          <Link
            href={`/people?id=${incomingRequests[0].fromUserId}`}
            className="dash-incoming-alert-action"
          >
            Review Profile &rarr;
          </Link>
        </div>
      )}

      {/* 2. Active Move Profile Banner */}
      <div className="active-move-card">
        <div className="move-card-top">
          <div>
            <span className="move-card-badge">Active Move Profile</span>
            <div className="move-card-destination">
              Moving to Delhi NCR · {targetLocality} · {targetTimeline}
            </div>
          </div>
          <Link href="/my-move" className="move-card-edit-btn">
            Edit move preferences &rarr;
          </Link>
        </div>

        <div className="move-specs-row">
          <div className="move-spec-item">
            <span className="move-spec-label">Budget:</span>
            <span>{targetBudget}</span>
          </div>
          <div className="move-spec-item">
            <span className="move-spec-label">Food:</span>
            <span>{foodPref}</span>
          </div>
          <div className="move-spec-item">
            <span className="move-spec-label">Schedule:</span>
            <span>{schedulePref}</span>
          </div>
          <div className="move-spec-item">
            <span className="move-spec-label">Chat:</span>
            <span>Mutual consent required</span>
          </div>
        </div>
      </div>

      {/* 3. Section 1: Real Registered Roommate Matches */}
      <section className="dash-section" aria-label="Roommate matches">
        <div className="dash-section-header">
          <div>
            <h2 className="dash-section-title">People heading to your corridor</h2>
            <p className="dash-section-sub">
              Matched by corridor and move-in timeline first, ranked by living compatibility.
            </p>
          </div>
          <Link href="/people" className="dash-see-all-link">
            Explore All Movers ({movers.length}) &rarr;
          </Link>
        </div>

        {movers.length > 0 ? (
          <div className="dash-roommates-grid">
            {movers.map((person) => {
              const { status } = user
                ? getConnectionStatus(user, person)
                : { status: "none" };

              return (
                <div key={person.id} className="roommate-card">
                  <div className="roommate-card-top">
                    <div className="roommate-avatar">{person.initials}</div>
                    <div className="roommate-identity">
                      <span className="roommate-name">
                        {person.name}{person.age ? `, ${person.age}` : ""}
                        <VerifiedBadge verified={person.identityVerified} compact />
                      </span>
                      <span className="roommate-occupation">{person.occupation || "Relocator"}</span>
                    </div>
                  </div>

                  <div className="roommate-meta-table">
                    <div className="roommate-meta-row">
                      <span className="roommate-meta-label">Corridor</span>
                      <span className="roommate-meta-val">{person.location}</span>
                    </div>
                    <div className="roommate-meta-row">
                      <span className="roommate-meta-label">Timeline</span>
                      <span className="roommate-meta-val">{person.timeline}</span>
                    </div>
                    <div className="roommate-meta-row">
                      <span className="roommate-meta-label">Budget</span>
                      <span className="roommate-meta-val">{person.budget}</span>
                    </div>
                  </div>

                  <div className="roommate-habits">
                    {person.habits.slice(0, 3).join(" · ")}
                  </div>

                  {status === "received" ? (
                    <Link
                      href={`/people?id=${person.id}`}
                      className="roommate-connect-btn"
                      style={{ backgroundColor: "var(--navy)", color: "#ffffff" }}
                    >
                      Respond to Request &rarr;
                    </Link>
                  ) : status === "connected" ? (
                    <Link
                      href={`/messages?with=${person.id}`}
                      className="roommate-connect-btn"
                      style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)", border: "1px solid var(--accent)" }}
                    >
                      Message Flatmate &rarr;
                    </Link>
                  ) : status === "sent" ? (
                    <Link
                      href={`/people?id=${person.id}`}
                      className="roommate-connect-btn"
                    >
                      Request Sent &rarr;
                    </Link>
                  ) : (
                    <Link
                      href={`/people?id=${person.id}`}
                      className="roommate-connect-btn"
                    >
                      Connect &rarr;
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ padding: "2rem", backgroundColor: "#ffffff", border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", color: "var(--text-muted)", fontSize: "0.9375rem" }}>
            No other relocators registered in this corridor yet. As soon as another member creates an account, they will appear here.
          </div>
        )}
      </section>

      {/* 4. Section 2: Direct Owner Properties */}
      <section className="dash-section" aria-label="Direct owner properties">
        <div className="dash-section-header">
          <div>
            <h2 className="dash-section-title">Places that fit your move</h2>
            <p className="dash-section-sub">
              Direct owner listings with zero brokerage matching your destination corridor.
            </p>
          </div>
          <Link href="/places" className="dash-see-all-link">
            View All Properties ({propertiesList.length}) &rarr;
          </Link>
        </div>

        <div className="dash-properties-grid">
          {topProperties.map((prop) => (
            <div key={prop.id} className="dash-property-card">
              <div className="property-img-wrapper" style={{ position: "relative" }}>
                <img
                  src={prop.imageSrc || "/flats/old-rajinder-nagar.jpg"}
                  alt={prop.title}
                  className="property-img"
                  style={{ width: "100%", height: "200px", objectFit: "cover" }}
                />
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
                  }}
                >
                  Direct Owner &bull; {prop.ownerName}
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

              <div className="property-body">
                <div className="property-top-row">
                  <h3 className="property-title">{prop.title}</h3>
                  <span className="property-location">{prop.location}</span>
                </div>

                <div className="property-pricing">
                  ₹{prop.pricePerMonth.toLocaleString()} / mo{" "}
                  <span className="property-split-note">
                    (₹{Math.round(prop.pricePerMonth / 2).toLocaleString()} / person split)
                  </span>
                </div>

                <div className="property-amenities">
                  {prop.amenities.slice(0, 3).join(" · ")}
                </div>

                <Link href={`/places?id=${prop.id}`} className="property-view-btn">
                  View listing &rarr;
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
