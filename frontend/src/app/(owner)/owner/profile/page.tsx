"use client";

import React, { useState, useEffect } from "react";
import { getCurrentUser, UserSession } from "@/lib/auth";

export default function OwnerProfilePage() {
  const [user, setUser] = useState<UserSession | null>(null);

  useEffect(() => {
    setUser(getCurrentUser());
  }, []);

  return (
    <div className="owner-container">
      <div className="owner-hero-header">
        <div>
          <span className="owner-eyebrow">Account Settings</span>
          <h1 className="owner-title">Owner Profile</h1>
          <p className="owner-subtitle">
            Manage your property provider identity, contact preferences, and verified status.
          </p>
        </div>
      </div>

      <div className="owner-card" style={{ maxWidth: "600px" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div>
            <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, textTransform: "uppercase", color: "#555146" }}>
              Full Name
            </label>
            <div style={{ fontSize: "1rem", fontWeight: 500, color: "var(--navy)" }}>{user?.name || "Rajesh Sharma"}</div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, textTransform: "uppercase", color: "#555146" }}>
              Email Address
            </label>
            <div style={{ fontSize: "1rem", fontWeight: 500, color: "var(--navy)" }}>{user?.email || "rajesh.k@example.com"}</div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, textTransform: "uppercase", color: "#555146" }}>
              Account Role
            </label>
            <div style={{ fontSize: "1rem", fontWeight: 500, color: "var(--navy)" }}>Property Owner (Individual)</div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, textTransform: "uppercase", color: "#555146" }}>
              Primary Property Corridor
            </label>
            <div style={{ fontSize: "1rem", fontWeight: 500, color: "var(--navy)" }}>Old Rajinder Nagar & Karol Bagh, Delhi</div>
          </div>
        </div>
      </div>
    </div>
  );
}
