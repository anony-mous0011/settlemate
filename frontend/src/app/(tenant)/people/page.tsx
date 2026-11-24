"use client";

import React, { useState, useEffect, Suspense } from "react";
import VerifiedBadge from "@/components/verification/VerifiedBadge";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  getCurrentUser,
  getRegisteredMovers,
  getUserDetailedProfile,
  RegisteredMover,
  UserSession,
  DetailedUserProfile,
} from "@/lib/auth";
import {
  getFullProfile,
  getConnectionStatus,
  sendConnectionRequest,
  acceptConnectionRequest,
  rejectConnectionRequest,
  getIncomingPendingRequests,
  syncConnectionsFromApi,
  ConnectionRequest,
} from "@/lib/connections";
import { isApiMode, apiGetMatches } from "@/lib/api";
import "./people.css";

function PeopleContent() {
  const searchParams = useSearchParams();
  const targetId = searchParams.get("id");

  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [person, setPerson] = useState<RegisteredMover | null>(null);
  const [profileDetails, setProfileDetails] = useState<DetailedUserProfile | null>(null);
  const [connStatus, setConnStatus] = useState<"none" | "sent" | "received" | "connected">("none");
  const [activeRequest, setActiveRequest] = useState<ConnectionRequest | undefined>(undefined);
  const [noteText, setNoteText] = useState("");
  const [allMovers, setAllMovers] = useState<RegisteredMover[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<ConnectionRequest[]>([]);

  useEffect(() => {
    const user = getCurrentUser();
    setCurrentUser(user);

    const movers = getRegisteredMovers();
    setAllMovers(movers);

    if (user) {
      const incoming = getIncomingPendingRequests(user);
      setIncomingRequests(incoming);
    }

    if (targetId) {
      const { mover, details } = getFullProfile(targetId);
      setPerson(mover);
      setProfileDetails(details);

      if (user && mover) {
        const { status, request } = getConnectionStatus(user, mover);
        setConnStatus(status);
        setActiveRequest(request);
      }
    }

    if (isApiMode()) {
      syncConnectionsFromApi()
        .then(() => {
          if (user) {
            setIncomingRequests(getIncomingPendingRequests(user));
            if (targetId) {
              const { mover } = getFullProfile(targetId);
              if (mover) {
                const { status, request } = getConnectionStatus(user, mover);
                setConnStatus(status);
                setActiveRequest(request);
              }
            }
          }
        })
        .catch(console.error);

      apiGetMatches()
        .then((res) => {
          if (res.data && res.data.length > 0) {
            const defaultMovers = getRegisteredMovers();
            const mappedMovers: RegisteredMover[] = res.data.map((m) => {
              const localMatch = defaultMovers.find(
                (dm) => dm.id === m.id || (dm.email && m.email && dm.email.toLowerCase() === m.email.toLowerCase())
              );
              return {
                id: m.id,
                name: m.name,
                email: m.email,
                role: "relocator",
                phone: m.phone || localMatch?.phone,
                age: m.age || localMatch?.age,
                occupation: m.occupation || localMatch?.occupation,
                location: m.location || localMatch?.location || "Old Rajinder Nagar",
                timeline: m.timeline || localMatch?.timeline || "Dec 2026",
                budget: m.budget || localMatch?.budget || "₹12k–18k / mo",
                habits: m.habits && m.habits.length > 0 ? m.habits : (localMatch?.habits || ["Compatible relocator"]),
                initials: m.initials || localMatch?.initials || "SM",
                identityVerified: Boolean(m.identity_verified),
                photoUrl: localMatch?.photoUrl || getUserDetailedProfile(m.id)?.photoUrl,
              };
            });

            // Filter out any synthetic test users (Arjun Patel, etc.)
            const cleanMapped = mappedMovers.filter(
              (m) => m && !m.name?.includes("Arjun") && !m.name?.includes("Neha") && !m.email?.includes("tester_")
            );

            // Ensure real registered relocators (Sakshi Jha, Kajal Jha, Kartik Sharma) are included
            const combined = [...cleanMapped];
            defaultMovers.forEach((dm) => {
              const exists = combined.some(
                (cm) => cm.id === dm.id || (cm.email && dm.email && cm.email.toLowerCase() === dm.email.toLowerCase())
              );
              if (!exists) {
                combined.push(dm);
              }
            });

            setAllMovers(combined);
          }
        })
        .catch(console.error);
    }
  }, [targetId]);

  const handleSendRequest = async () => {
    if (!currentUser || !person) return;
    try {
      const req = await sendConnectionRequest(currentUser, person, noteText);
      setConnStatus(req.status === "accepted" ? "connected" : "sent");
      setActiveRequest(req);
      setNoteText("");
    } catch (err: any) {
      alert(err?.message || "Could not send the request.");
    }
  };

  const handleAcceptRequest = async () => {
    if (!activeRequest) return;
    try {
      await acceptConnectionRequest(activeRequest.id);
      setConnStatus("connected");
      setActiveRequest({ ...activeRequest, status: "accepted" });
    } catch (err: any) {
      alert(err?.message || "Could not accept the request.");
    }
  };

  const handleDeclineRequest = async () => {
    if (!activeRequest) return;
    try {
      await rejectConnectionRequest(activeRequest.id);
      setConnStatus("none");
      setActiveRequest(undefined);
    } catch (err: any) {
      alert(err?.message || "Could not decline the request.");
    }
  };

  // View 1: If no specific person ID is selected, display all corridor relocators
  if (!targetId || !person) {
    const visibleMovers = allMovers.filter((m) => {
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

    return (
      <div className="people-container">
        <Link href="/dashboard" className="people-back-link">
          &larr; Back to Dashboard
        </Link>

        {incomingRequests.length > 0 && (
          <div className="people-incoming-alert-banner">
            <div className="people-incoming-alert-content">
              <span className="people-incoming-alert-dot">●</span>
              <div>
                <strong className="people-incoming-alert-title">
                  {incomingRequests[0].fromUserName} sent you a connection request!
                </strong>
                <p className="people-incoming-alert-desc">
                  {incomingRequests[0].note ? `"${incomingRequests[0].note}"` : "They want to connect and coordinate flat hunting in Old Rajinder Nagar."}
                </p>
              </div>
            </div>
            <Link
              href={`/people?id=${incomingRequests[0].fromUserId}`}
              className="people-incoming-alert-btn"
            >
              Respond to Request &rarr;
            </Link>
          </div>
        )}

        <h1 className="people-name-title" style={{ marginBottom: "0.5rem" }}>
          Relocators heading to your corridor
        </h1>
        <p className="people-occ-sub" style={{ marginBottom: "2rem" }}>
          Explore full living habits, study rhythms, and home preferences. Connect to unlock direct chat.
        </p>

        <div className="people-grid">
          {visibleMovers.map((m) => {
            const { status } = currentUser
              ? getConnectionStatus(currentUser, m)
              : { status: "none" };

            const moverPhoto = m.photoUrl || getUserDetailedProfile(m.id)?.photoUrl;

            return (
              <Link
                key={m.id}
                href={`/people?id=${m.id}`}
                className="people-list-card"
                style={status === "received" ? { borderColor: "var(--navy)", boxShadow: "0 0 0 1px var(--navy)" } : {}}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                  <div className="people-avatar-circle" style={{ width: 52, height: 52, fontSize: "1.125rem", overflow: "hidden" }}>
                    {moverPhoto ? (
                      <img
                        src={moverPhoto}
                        alt={m.name}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      m.initials
                    )}
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "1.125rem", color: "var(--navy)", fontWeight: 600 }}>
                      {m.name}{m.age ? `, ${m.age}` : ""}
                      <VerifiedBadge verified={m.identityVerified} compact />
                    </h3>
                    <span style={{ fontSize: "0.8125rem", color: "var(--text-muted)" }}>
                      {m.occupation || "Relocator"}
                    </span>
                  </div>
                </div>

                <div style={{ fontSize: "0.8125rem", color: "var(--navy)", lineHeight: 1.5 }}>
                  <strong>Corridor:</strong> {m.location} · {m.timeline}
                  <br />
                  <strong>Budget:</strong> {m.budget}
                </div>

                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                  {m.habits.slice(0, 3).join(" · ")}
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.5rem", paddingTop: "0.75rem", borderTop: "1px solid var(--border-light)" }}>
                  {status === "received" ? (
                    <span style={{ fontSize: "0.8125rem", color: "var(--navy)", fontWeight: 600, textDecoration: "underline" }}>
                      Respond to Request &rarr;
                    </span>
                  ) : (
                    <span style={{ fontSize: "0.8125rem", color: "var(--navy)", textDecoration: "underline" }}>
                      View Full Profile &rarr;
                    </span>
                  )}

                  {status === "connected" && (
                    <span className="people-status-pill connected">✓ Connected</span>
                  )}
                  {status === "sent" && (
                    <span className="people-status-pill pending">● Request Sent</span>
                  )}
                  {status === "received" && (
                    <span className="people-status-pill pending" style={{ backgroundColor: "var(--navy)", color: "#ffffff", border: "1px solid var(--navy)" }}>
                      ● Wants to Connect
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    );
  }

  // View 2: Full Detailed Profile View for a specific Person
  const displayName = person.name;
  const displayAge = person.age || profileDetails?.age || 22;
  const occupation = person.occupation || profileDetails?.occupation || "Relocator";
  const initials = person.initials;
  const photoUrl = person.photoUrl || profileDetails?.photoUrl;
  const hometown = profileDetails?.hometown || "Delhi NCR";
  const bio = profileDetails?.bio || "Active relocator looking for peaceful accommodation.";
  const languages = profileDetails?.languages?.length ? profileDetails.languages : ["Hindi", "English"];
  const studyWork = profileDetails?.studyWorkHours || "Early";
  const smoking = profileDetails?.smoking || "Never";
  const drinking = profileDetails?.drinking || "Never";
  const pets = profileDetails?.pets || "No pets";
  const noise = profileDetails?.noiseLevel || "Needs silence";
  const cooking = profileDetails?.cooking || "Daily";
  const roommateGender = profileDetails?.roommateGenderPref || "Same gender only";
  const roommateType = profileDetails?.roommateType || "Students & Exam Aspirants";
  const roommateVibe = profileDetails?.roommateVibe || "Quiet & studious (focus hours respected)";
  const roommateAge = profileDetails?.roommateAgeRange || "18-25";
  const roommateNotes = profileDetails?.roommateNotes || "";
  const houseFormat = profileDetails?.houseFormat || "Private room in 2BHK/3BHK shared flat";
  const leaseLength = profileDetails?.leaseLength || "11+ months";
  const amenities = profileDetails?.amenities?.length
    ? profileDetails.amenities
    : ["Air Conditioning (AC)", "Attached washroom", "High-speed Wi-Fi", "Power backup"];

  return (
    <div className="people-container">
      <Link href="/dashboard" className="people-back-link">
        &larr; Back to Dashboard
      </Link>

      {/* Profile Header */}
      <div className="people-header-card">
        <div className="people-header-left">
          <div className="people-avatar-circle">
            {photoUrl ? (
              <img src={photoUrl} alt={displayName} className="people-avatar-img" />
            ) : (
              initials
            )}
          </div>

          <div className="people-identity-block">
            <h1 className="people-name-title">
              {displayName}, {displayAge}
            </h1>
            <span className="people-occ-sub">{occupation}</span>

            <div className="people-tags-row">
              <span className="people-meta-tag">From {hometown}</span>
              <span className="people-meta-tag">Target: {person.location}</span>
              <span className="people-meta-tag">Move-in: {person.timeline}</span>
              <span className="people-meta-tag">Budget: {person.budget}</span>
            </div>
          </div>
        </div>

        <div>
          {connStatus === "connected" && (
            <span className="people-status-pill connected">✓ Connected</span>
          )}
          {connStatus === "sent" && (
            <span className="people-status-pill pending">● Request Pending</span>
          )}
          {connStatus === "received" && (
            <span className="people-status-pill pending">● Sent you a request</span>
          )}
        </div>
      </div>

      {/* Main Two-Column Layout */}
      <div className="people-layout-grid">
        {/* Left Column: Comprehensive Details */}
        <div className="people-details-column">
          {/* 01 About & Daily Routine */}
          <section className="people-section">
            <div className="people-section-title-wrap">
              <span className="people-section-num">01</span>
              <h2 className="people-section-title">About and Daily Routine</h2>
            </div>
            <p className="people-bio-text">{bio}</p>
          </section>

          {/* 02 Why They're Moving */}
          <section className="people-section">
            <div className="people-section-title-wrap">
              <span className="people-section-num">02</span>
              <h2 className="people-section-title">Why They&apos;re Moving</h2>
            </div>
            <div className="people-data-table">
              <div className="people-data-row">
                <span className="people-data-label">Primary Reason</span>
                <span className="people-data-val">{profileDetails?.movingReason || "UPSC & Civil Services Coaching"}</span>
              </div>
              <div className="people-data-row">
                <span className="people-data-label">Home State / Origin</span>
                <span className="people-data-val">{hometown}</span>
              </div>
              <div className="people-data-row">
                <span className="people-data-label">Languages Spoken</span>
                <span className="people-data-val">{languages.join(", ")}</span>
              </div>
            </div>
          </section>

          {/* 03 Move Logistics */}
          <section className="people-section">
            <div className="people-section-title-wrap">
              <span className="people-section-num">03</span>
              <h2 className="people-section-title">Move Logistics &amp; Budget</h2>
            </div>
            <div className="people-data-table">
              <div className="people-data-row">
                <span className="people-data-label">Destination Corridor</span>
                <span className="people-data-val">{person.location}</span>
              </div>
              <div className="people-data-row">
                <span className="people-data-label">Target Timeline</span>
                <span className="people-data-val">{person.timeline}</span>
              </div>
              <div className="people-data-row">
                <span className="people-data-label">Monthly Accommodation Budget</span>
                <span className="people-data-val">{person.budget}</span>
              </div>
            </div>
          </section>

          {/* 04 Daily Habits */}
          <section className="people-section">
            <div className="people-section-title-wrap">
              <span className="people-section-num">04</span>
              <h2 className="people-section-title">Daily Habits &amp; Living Rhythm</h2>
            </div>
            <div className="people-data-table">
              <div className="people-data-row">
                <span className="people-data-label">Study / Work Rhythm</span>
                <span className="people-data-val">{studyWork}</span>
              </div>
              <div className="people-data-row">
                <span className="people-data-label">Cooking &amp; Kitchen Routine</span>
                <span className="people-data-val">{cooking}</span>
              </div>
              <div className="people-data-row">
                <span className="people-data-label">Noise Level</span>
                <span className="people-data-val">{noise}</span>
              </div>
              <div className="people-data-row">
                <span className="people-data-label">Smoking Habit</span>
                <span className="people-data-val">{smoking}</span>
              </div>
              <div className="people-data-row">
                <span className="people-data-label">Drinking Habit</span>
                <span className="people-data-val">{drinking}</span>
              </div>
              <div className="people-data-row">
                <span className="people-data-label">Pets Preference</span>
                <span className="people-data-val">{pets}</span>
              </div>
            </div>
          </section>

          {/* 05 Ideal Roommate */}
          <section className="people-section">
            <div className="people-section-title-wrap">
              <span className="people-section-num">05</span>
              <h2 className="people-section-title">What They Seek in a Roommate</h2>
            </div>
            <div className="people-data-table">
              <div className="people-data-row">
                <span className="people-data-label">Gender Preference</span>
                <span className="people-data-val">{roommateGender}</span>
              </div>
              <div className="people-data-row">
                <span className="people-data-label">Preferred Background</span>
                <span className="people-data-val">{roommateType}</span>
              </div>
              <div className="people-data-row">
                <span className="people-data-label">Personality &amp; Vibe</span>
                <span className="people-data-val">{roommateVibe}</span>
              </div>
              <div className="people-data-row">
                <span className="people-data-label">Age Preference</span>
                <span className="people-data-val">{roommateAge}</span>
              </div>
            </div>
            {roommateNotes && (
              <p className="people-bio-text" style={{ fontStyle: "italic", marginTop: "0.5rem" }}>
                &ldquo;{roommateNotes}&rdquo;
              </p>
            )}
          </section>

          {/* 06 Ideal Home */}
          <section className="people-section">
            <div className="people-section-title-wrap">
              <span className="people-section-num">06</span>
              <h2 className="people-section-title">Preferred Home &amp; Amenities</h2>
            </div>
            <div className="people-data-table">
              <div className="people-data-row">
                <span className="people-data-label">Housing Format</span>
                <span className="people-data-val">{houseFormat}</span>
              </div>
              <div className="people-data-row">
                <span className="people-data-label">Lease Length</span>
                <span className="people-data-val">{leaseLength}</span>
              </div>
            </div>

            <div>
              <span style={{ fontSize: "0.8125rem", color: "var(--text-muted)", display: "block", marginBottom: "0.5rem" }}>
                Must-Have Amenities:
              </span>
              <div className="people-chips-display">
                {amenities.map((a) => (
                  <span key={a} className="people-chip-item">
                    {a}
                  </span>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Sticky Mutual Consent Action Card */}
        <div className="people-action-column">
          <aside className="people-action-card" aria-label="Connection and message actions">
            <div className="people-consent-banner">
              <span className="people-consent-title">Mutual Consent Required</span>
              <p className="people-consent-desc">
                Chat requires mutual connection. You can message each other only after both express interest.
              </p>
            </div>

            {/* State A: Not connected, no request yet */}
            {connStatus === "none" && (
              <>
                <h3 className="people-action-title">Connect with {displayName}</h3>
                <p className="people-action-desc">
                  Show interest in sharing a flat or coordinating your move to {person.location}.
                </p>

                <textarea
                  className="people-note-textarea"
                  placeholder="Introduce yourself or mention your target move date (optional)..."
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                />

                <button
                  type="button"
                  className="people-primary-btn"
                  onClick={handleSendRequest}
                >
                  Send Connection Request &rarr;
                </button>
              </>
            )}

            {/* State B: Current user sent request, waiting for other person */}
            {connStatus === "sent" && (
              <>
                <span className="people-status-pill pending">● Connection Request Sent</span>
                <h3 className="people-action-title">Waiting for response</h3>
                <p className="people-action-desc">
                  You sent a connection request to {displayName}. A notification has been placed on their profile. When they review and accept, direct messaging will unlock immediately.
                </p>
                <div style={{ fontSize: "0.8125rem", color: "var(--text-muted)" }}>
                  Sent on {activeRequest?.createdAt || "Today"}
                </div>
              </>
            )}

            {/* State C: Other person sent request to current user */}
            {connStatus === "received" && (
              <>
                <span className="people-status-pill pending">● Incoming Request</span>
                <h3 className="people-action-title">{displayName} wants to connect!</h3>

                {activeRequest?.note && (
                  <div className="people-incoming-note-box">
                    &ldquo;{activeRequest.note}&rdquo;
                  </div>
                )}

                <p className="people-action-desc">
                  {displayName} reviewed your profile and expressed interest. Accepting connects both accounts and opens your private chat.
                </p>

                <button
                  type="button"
                  className="people-primary-btn"
                  onClick={handleAcceptRequest}
                >
                  Accept Connection Request &rarr;
                </button>

                <button
                  type="button"
                  className="people-secondary-btn"
                  onClick={handleDeclineRequest}
                >
                  Decline
                </button>
              </>
            )}

            {/* State D: Connected! Mutual interest confirmed */}
            {connStatus === "connected" && (
              <>
                <span className="people-status-pill connected">✓ Mutual Connection Active</span>
                <h3 className="people-action-title">You and {displayName} are connected</h3>
                <p className="people-action-desc">
                  Both of you have confirmed compatibility. You can now chat directly to coordinate flat visits, rent splits, and roommate agreements.
                </p>

                <Link
                  href={`/messages?with=${person.id}`}
                  className="people-primary-btn"
                >
                  Message {displayName} &rarr;
                </Link>
              </>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}

export default function PeoplePage() {
  return (
    <Suspense fallback={<div style={{ padding: "2rem" }}>Loading profile...</div>}>
      <PeopleContent />
    </Suspense>
  );
}
