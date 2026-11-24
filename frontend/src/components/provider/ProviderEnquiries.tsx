"use client";

import React, { useEffect, useState } from "react";
import { getCurrentUser, UserSession } from "@/lib/auth";
import { useProviderInbox, partnerOf, relativeDate } from "@/lib/providerInbox";
import EnquiryList from "./EnquiryList";

export default function ProviderEnquiries({ basePath }: { basePath: "/owner" | "/broker" }) {
  const [user, setUser] = useState<UserSession | null>(null);
  useEffect(() => setUser(getCurrentUser()), []);
  const { enquiries, sent, connected, loading, accept, decline } = useProviderInbox(user);

  if (!user) return null;

  return (
    <div className="owner-container">
      <div className="owner-hero-header">
        <div>
          <span className="owner-eyebrow">Direct Tenant Pipeline</span>
          <h1 className="owner-title">Tenant Enquiries</h1>
          <p className="owner-subtitle">
            Relocators who enquired about your listings or accepted your introduction. Accept a request to open a
            direct chat.
          </p>
        </div>
        <span className="owner-badge-count">{enquiries.length} awaiting reply</span>
      </div>

      {loading ? (
        <div className="owner-card" style={{ padding: "2rem", textAlign: "center", color: "#888" }}>Loading enquiries...</div>
      ) : (
        <div className="owner-card" style={{ padding: "1.25rem" }}>
          <EnquiryList
            me={user}
            basePath={basePath}
            pending={enquiries}
            connected={connected}
            onAccept={accept}
            onDecline={decline}
          />
        </div>
      )}

      {sent.length > 0 && (
        <div style={{ marginTop: "2rem" }}>
          <div className="owner-section-header">
            <div>
              <h2 className="owner-section-title">Introductions you sent</h2>
              <p className="owner-section-desc">Waiting for the relocator to accept. Chat opens once they do.</p>
            </div>
            <span className="owner-badge-count">{sent.length} pending</span>
          </div>
          <div className="owner-card" style={{ padding: 0 }}>
            {sent.map((c, i) => {
              const p = partnerOf(c, user);
              return (
                <div
                  key={c.id}
                  style={{
                    padding: "1rem 1.25rem",
                    borderBottom: i < sent.length - 1 ? "1px solid var(--border-hairline)" : "none",
                    display: "flex",
                    justifyContent: "space-between",
                    gap: "1rem",
                  }}
                >
                  <div>
                    <strong style={{ color: "var(--navy)" }}>{p.name}</strong>
                    <div style={{ fontSize: "0.8125rem", color: "#666" }}>
                      {p.location}
                      {c.propertyTitle ? ` • ${c.propertyTitle}` : ""}
                    </div>
                  </div>
                  <span style={{ fontSize: "0.8125rem", color: "#888", fontStyle: "italic" }}>
                    Sent {relativeDate(c.createdAt).toLowerCase()} • awaiting reply
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
