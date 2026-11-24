"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";

const COPY: Record<string, { text: string; cta: string; tone: string }> = {
  unverified: {
    text: "Verify your ID so flatmates, owners and brokers can see a checked identity on your profile.",
    cta: "Verify my ID →",
    tone: "var(--accent-soft, #e9f2ee)",
  },
  submitted: {
    text: "Your ID is with our reviewers. We'll update your profile once it's checked.",
    cta: "View status",
    tone: "#eef2f8",
  },
  rejected: {
    text: "Your ID verification needs attention. See the reviewer's note and resubmit.",
    cta: "Fix and resubmit →",
    tone: "#fef6e7",
  },
};

/** Dashboard prompt for relocators to verify their identity. Hidden once verified. */
export default function IdentityNudge({ href = "/verification" }: { href?: string }) {
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    const read = () => setStatus(getCurrentUser()?.identityStatus || "unverified");
    read();
    window.addEventListener("settlemate_profile_updated", read);
    return () => window.removeEventListener("settlemate_profile_updated", read);
  }, []);

  const copy = status ? COPY[status] : undefined;
  if (!copy) return null;

  return (
    <div
      role="status"
      style={{
        display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap",
        background: copy.tone, border: "1px solid var(--border-light, #ece8de)", borderRadius: 4,
        padding: "0.85rem 1.1rem", marginBottom: "1.5rem", fontSize: "0.875rem", color: "var(--text, #191d24)",
      }}
    >
      <span>
        <strong style={{ color: "var(--navy, #172541)" }}>ID verification · </strong>
        {copy.text}
      </span>
      <Link
        href={href}
        style={{
          padding: "0.45rem 0.9rem", borderRadius: 4, background: "var(--navy, #172541)", color: "#fff",
          fontSize: "0.8125rem", fontWeight: 600, textDecoration: "none", whiteSpace: "nowrap",
        }}
      >
        {copy.cta}
      </Link>
    </div>
  );
}
