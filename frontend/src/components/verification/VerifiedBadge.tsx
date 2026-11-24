import React from "react";

/**
 * Shown next to a person's name ONLY when a SettleMate reviewer approved their identity.
 * Deliberately says "ID verified", not a vaguer "Verified".
 */
export default function VerifiedBadge({ verified, compact }: { verified?: boolean; compact?: boolean }) {
  if (!verified) return null;
  return (
    <span
      title="A SettleMate reviewer checked this person's government ID against their account"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "0.2rem",
        marginLeft: "0.4rem",
        padding: compact ? "0.05rem 0.35rem" : "0.1rem 0.45rem",
        borderRadius: 3,
        fontSize: compact ? "0.625rem" : "0.6875rem",
        fontWeight: 600,
        letterSpacing: "0.02em",
        verticalAlign: "middle",
        whiteSpace: "nowrap",
        background: "var(--accent-soft, #e9f2ee)",
        color: "var(--accent, #2d6b59)",
        border: "1px solid #c7ddd4",
      }}
    >
      ✓ ID verified
    </span>
  );
}
