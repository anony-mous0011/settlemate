"use client";

import React, { useState, useEffect } from "react";
import VerifiedBadge from "@/components/verification/VerifiedBadge";
import Link from "next/link";
import { getCurrentUser, UserSession, RegisteredMover } from "@/lib/auth";
import {
  getIncomingPendingRequests,
  getOutgoingPendingRequests,
  getConnectedMovers,
  acceptConnectionRequest,
  rejectConnectionRequest,
  syncConnectionsFromApi,
  ConnectionRequest,
} from "@/lib/connections";
import "./connections.css";

export default function ConnectionsPage() {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [incoming, setIncoming] = useState<ConnectionRequest[]>([]);
  const [outgoing, setOutgoing] = useState<ConnectionRequest[]>([]);
  const [connected, setConnected] = useState<RegisteredMover[]>([]);
  const [loading, setLoading] = useState(false);

  const loadData = async (isBackground = false) => {
    const user = getCurrentUser();
    setCurrentUser(user);
    if (user) {
      if (!isBackground) setLoading(true);
      try {
        await syncConnectionsFromApi();
      } catch {
        // fallback
      } finally {
        if (!isBackground) setLoading(false);
      }
      setIncoming(getIncomingPendingRequests(user));
      setOutgoing(getOutgoingPendingRequests(user));
      setConnected(getConnectedMovers(user.id));
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(() => {
      loadData(true);
    }, 3500);
    return () => clearInterval(interval);
  }, []);

  const handleAccept = async (reqId: string) => {
    try {
      await acceptConnectionRequest(reqId);
    } catch (err: any) {
      alert(err?.message || "Could not accept the request.");
    }
    loadData();
  };

  const handleDecline = async (reqId: string) => {
    try {
      await rejectConnectionRequest(reqId);
    } catch (err: any) {
      alert(err?.message || "Could not decline the request.");
    }
    loadData();
  };

  return (
    <div className="conn-container">
      <div className="conn-header-area">
        <h1 className="conn-title">Connections &amp; Matches</h1>
        <p className="conn-sub">
          Chat opens as soon as a request is accepted, whether it's from a flatmate, a property owner or a broker. Review pending requests and open chats with your connections.
        </p>
      </div>

      <div className="conn-sections-stack">
        {/* Section 1: Received Requests */}
        <section className="conn-group" aria-labelledby="heading-received">
          <div className="conn-group-header">
            <h2 id="heading-received" className="conn-group-title">
              Received Requests
            </h2>
            <span className="conn-group-count">
              {incoming.length} {incoming.length === 1 ? "person waiting" : "people waiting"}
            </span>
          </div>

          {incoming.length > 0 ? (
            <div className="conn-cards-grid">
              {incoming.map((req) => (
                <div key={req.id} className="conn-card">
                  <div className="conn-card-header">
                    <div className="conn-card-avatar">{req.fromUserInitials}</div>
                    <div className="conn-card-identity">
                      <span className="conn-card-name">{req.fromUserName}<VerifiedBadge verified={req.fromUserIdentityVerified} compact /></span>
                      <span className="conn-card-occ">{req.fromUserOccupation}</span>
                    </div>
                  </div>

                  <div className="conn-card-meta">
                    <strong>Corridor:</strong> {req.fromUserLocation}
                    <br />
                    <span style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>
                      Requested on {req.createdAt}
                    </span>
                  </div>

                  {req.note && (
                    <p className="conn-card-note">&ldquo;{req.note}&rdquo;</p>
                  )}

                  <div className="conn-card-actions">
                    <button
                      type="button"
                      className="conn-btn-primary"
                      onClick={() => handleAccept(req.id)}
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      className="conn-btn-secondary"
                      onClick={() => handleDecline(req.id)}
                    >
                      Decline
                    </button>
                    <Link
                      href={`/people?id=${req.fromUserId}`}
                      className="conn-link-view"
                    >
                      View Profile &rarr;
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="conn-empty-note">
              No pending connection requests right now. When someone in your corridor likes your profile, their request will appear here for you to accept or decline.
            </div>
          )}
        </section>

        {/* Section 2: Active Connections (Mutual Interest Confirmed) */}
        <section className="conn-group" aria-labelledby="heading-connected">
          <div className="conn-group-header">
            <h2 id="heading-connected" className="conn-group-title">
              Active Connections
            </h2>
            <span className="conn-group-count">
              {connected.length} {connected.length === 1 ? "connection" : "connections"}
            </span>
          </div>

          {connected.length > 0 ? (
            <div className="conn-cards-grid">
              {connected.map((mover) => (
                <div key={mover.id} className="conn-card">
                  <div className="conn-card-header">
                    <div className="conn-card-avatar">{mover.initials}</div>
                    <div className="conn-card-identity">
                      <span className="conn-card-name">{mover.name}{mover.age ? `, ${mover.age}` : ""}<VerifiedBadge verified={mover.identityVerified} compact /></span>
                      <span className="conn-card-occ">{mover.occupation || "Relocator"}</span>
                    </div>
                  </div>

                  <div className="conn-card-meta">
                    <strong>{mover.role === "relocator" ? "Corridor:" : "Operates in:"}</strong> {mover.location}
                    {mover.timeline ? ` · ${mover.timeline}` : ""}
                    {mover.budget && (
                      <>
                        <br />
                        <strong>Budget:</strong> {mover.budget}
                      </>
                    )}
                  </div>

                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    {mover.habits.slice(0, 3).join(" · ")}
                  </div>

                  <div className="conn-card-actions">
                    <Link
                      href={`/messages?with=${mover.id}`}
                      className="conn-btn-primary"
                    >
                      Open Chat &rarr;
                    </Link>
                    <Link
                      href={`/people?id=${mover.id}`}
                      className="conn-link-view"
                    >
                      View Profile &rarr;
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="conn-empty-note">
              No active connections yet. Browse relocators on your{" "}
              <Link href="/dashboard" style={{ color: "var(--navy)", textDecoration: "underline" }}>
                Dashboard
              </Link>{" "}
              or{" "}
              <Link href="/people" style={{ color: "var(--navy)", textDecoration: "underline" }}>
                Explore Movers
              </Link>{" "}
              and send connection requests to start chatting.
            </div>
          )}
        </section>

        {/* Section 3: Sent Requests (Pending Partner's Response) */}
        <section className="conn-group" aria-labelledby="heading-sent">
          <div className="conn-group-header">
            <h2 id="heading-sent" className="conn-group-title">
              Sent Requests
            </h2>
            <span className="conn-group-count">
              {outgoing.length} {outgoing.length === 1 ? "awaiting response" : "awaiting response"}
            </span>
          </div>

          {outgoing.length > 0 ? (
            <div className="conn-cards-grid">
              {outgoing.map((req) => (
                <div key={req.id} className="conn-card">
                  <div className="conn-card-header">
                    <div className="conn-card-avatar">{req.toUserInitials}</div>
                    <div className="conn-card-identity">
                      <span className="conn-card-name">{req.toUserName}</span>
                      <span className="conn-card-occ">{req.toUserOccupation}</span>
                    </div>
                  </div>

                  <div className="conn-card-meta">
                    <strong>Corridor:</strong> {req.toUserLocation}
                    <br />
                    <span style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>
                      Sent on {req.createdAt} · Waiting for their approval
                    </span>
                  </div>

                  {req.note && (
                    <p className="conn-card-note">&ldquo;{req.note}&rdquo;</p>
                  )}

                  <div className="conn-card-actions">
                    <span style={{ fontSize: "0.8125rem", color: "var(--text-muted)", fontStyle: "italic" }}>
                      ● Request Pending
                    </span>
                    <Link
                      href={`/people?id=${req.toUserId}`}
                      className="conn-link-view"
                    >
                      View Profile &rarr;
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="conn-empty-note">
              You have no pending outgoing requests.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
