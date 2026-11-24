"use client";

import React, { useState } from "react";
import VerifiedBadge from "@/components/verification/VerifiedBadge";
import Link from "next/link";
import type { UserSession } from "@/lib/auth";
import type { ConnectionRequest } from "@/lib/connections";
import { partnerOf, relativeDate } from "@/lib/providerInbox";

interface Props {
  me: UserSession;
  basePath: "/owner" | "/broker";
  pending: ConnectionRequest[];
  connected?: ConnectionRequest[];
  onAccept: (id: string) => Promise<void>;
  onDecline: (id: string) => Promise<void>;
  limit?: number;
  emptyText?: string;
}

/**
 * Incoming relocator enquiries. Accepting opens messaging for BOTH sides,
 * because the backend only allows chat between accepted connections.
 */
export default function EnquiryList({ me, basePath, pending, connected = [], onAccept, onDecline, limit, emptyText }: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const run = async (id: string, fn: (id: string) => Promise<void>) => {
    setBusyId(id);
    setError("");
    try {
      await fn(id);
    } catch (err: any) {
      setError(err?.message || "Something went wrong. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const rows = [
    ...pending.map((c) => ({ c, accepted: false })),
    ...connected.map((c) => ({ c, accepted: true })),
  ].slice(0, limit ?? Infinity);

  if (rows.length === 0) {
    return (
      <div className="owner-empty-state">
        <div className="owner-empty-icon">📨</div>
        <h3 className="owner-empty-title">No enquiries yet</h3>
        <p className="owner-empty-desc">
          {emptyText ||
            "When relocators enquire about your listings or accept your introductions, they'll appear here."}
        </p>
        <Link href={`${basePath}/people`} className="owner-btn-primary" style={{ textDecoration: "none" }}>
          Browse Relocator Demand →
        </Link>
      </div>
    );
  }

  return (
    <div className="owner-enquiries-list">
      {error && (
        <div role="alert" style={{ color: "#b91c1c", fontSize: "0.85rem", marginBottom: "0.5rem" }}>
          {error}
        </div>
      )}
      {rows.map(({ c, accepted }) => {
        const p = partnerOf(c, me);
        const busy = busyId === c.id;
        return (
          <div key={c.id} className="owner-enquiry-card">
            <div className="owner-enquiry-header">
              <div>
                <h4 className="owner-enquiry-pair">
                  {p.name}
                  <VerifiedBadge verified={p.identityVerified} compact />
                  {accepted ? (
                    <span className="owner-status-pill" style={{ marginLeft: "0.5rem", fontSize: "0.6875rem" }}>Connected</span>
                  ) : (
                    <span className="owner-type-pill" style={{ marginLeft: "0.5rem", fontSize: "0.6875rem" }}>New</span>
                  )}
                </h4>
                <div className="owner-enquiry-meta">
                  <span>{p.occupation || "Relocator"}</span> • <span>📍 {p.location || "Delhi NCR"}</span>
                  {c.propertyTitle && (
                    <>
                      {" "}• <span>For: <strong>{c.propertyTitle}</strong></span>
                    </>
                  )}
                </div>
              </div>
              <span className="owner-enquiry-date">{relativeDate(c.createdAt)}</span>
            </div>
            {c.note && <p className="owner-enquiry-note">&ldquo;{c.note}&rdquo;</p>}
            <div className="owner-enquiry-actions">
              {accepted ? (
                <Link
                  href={`${basePath}/messages?with=${encodeURIComponent(p.id)}`}
                  className="owner-btn-primary"
                  style={{ padding: "0.45rem 1rem", fontSize: "0.8125rem", textDecoration: "none" }}
                >
                  Open Chat →
                </Link>
              ) : (
                <>
                  <button
                    onClick={() => run(c.id, onAccept)}
                    disabled={busy}
                    className="owner-btn-primary"
                    style={{ padding: "0.45rem 1rem", fontSize: "0.8125rem" }}
                  >
                    {busy ? "Accepting..." : "Accept & Open Chat"}
                  </button>
                  <button
                    onClick={() => run(c.id, onDecline)}
                    disabled={busy}
                    className="owner-btn-secondary"
                    style={{ padding: "0.45rem 1rem", fontSize: "0.8125rem" }}
                  >
                    Decline
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
