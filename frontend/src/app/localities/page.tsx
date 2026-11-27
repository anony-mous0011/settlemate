"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ContentPage } from "@/components/layout/Navbar";
import { DELHI_CORRIDORS, LOCALITY_DATA } from "@/lib/localities";
import { ReviewsPanel } from "@/components/rental/RentalUI";
import { apiLocality } from "@/lib/rental";

export default function LocalitiesPage() {
  const [active, setActive] = useState(DELHI_CORRIDORS[0]);
  const loc = LOCALITY_DATA[active];
  const [localityId, setLocalityId] = useState<string | null>(null);
  const [reviewsUnavailable, setReviewsUnavailable] = useState(false);

  useEffect(() => {
    setLocalityId(null);
    setReviewsUnavailable(false);
    apiLocality(loc.slug).then((r) => (r.data ? setLocalityId(r.data.locality.id) : setReviewsUnavailable(true)));
  }, [loc.slug]);

  return (
    <ContentPage
      eyebrow="Localities"
      title="Popular Delhi NCR areas for movers"
      lead="Transit, typical rent per person and the hubs nearby for the corridors most SettleMate relocators move to. Rents are indicative ranges for shared flats, not quotes."
    >
      <section className="content-section">
        <div className="content-tabs" role="tablist" aria-label="Choose a locality">
          {DELHI_CORRIDORS.map((c) => (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={active === c}
              className="content-tab"
              onClick={() => setActive(c)}
            >
              {c}
            </button>
          ))}
        </div>

        {loc && (
          <div className="content-grid-2" role="tabpanel" aria-label={loc.name} style={{ alignItems: "start" }}>
            <div className="content-card">
              <h2 className="content-h2" style={{ marginBottom: "0.25rem" }}>{loc.name}</h2>
              <p style={{ fontWeight: 600, color: "var(--accent)", marginBottom: "1.25rem" }}>{loc.rent}</p>
              {[
                ["Transit", loc.transit],
                ["Living environment", loc.vibe],
                ["Key hubs", loc.hubs],
              ].map(([label, text]) => (
                <div key={label} style={{ marginBottom: "1rem" }}>
                  <h3 className="content-h3" style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)" }}>
                    {label}
                  </h3>
                  <p style={{ color: "var(--text)" }}>{text}</p>
                </div>
              ))}
            </div>
            {loc.photo && (
              <Image
                key={loc.photo.src}
                src={loc.photo.src}
                alt={loc.photo.alt}
                width={loc.photo.width}
                height={loc.photo.height}
                style={{ width: "100%", height: "auto", borderRadius: "var(--radius-sm)", border: "1px solid var(--border-light)" }}
              />
            )}
          </div>
        )}
      </section>

      <section className="content-section">
        <h2 className="content-h2">What tenants say about {loc.name}</h2>
        <p className="content-prose" style={{ marginBottom: "1rem" }}>
          Reviews come only from people whose tenancy in this area was confirmed by both them and their owner or broker.
          Exact addresses are never shown.
        </p>
        {localityId ? (
          <ReviewsPanel subjectType="locality" subjectId={localityId} />
        ) : (
          <p style={{ color: "var(--text-muted)" }}>{reviewsUnavailable ? "Tenant reviews aren't available right now." : "Loading reviews…"}</p>
        )}
      </section>

      <section className="content-section">
        <h2 className="content-h2">Compare at a glance</h2>
        <table className="content-table">
          <thead>
            <tr>
              <th scope="col">Locality</th>
              <th scope="col">Rent / person</th>
              <th scope="col">Transit</th>
              <th scope="col">Best for</th>
            </tr>
          </thead>
          <tbody>
            {DELHI_CORRIDORS.map((c) => {
              const l = LOCALITY_DATA[c];
              return (
                <tr key={c}>
                  <td><strong>{l.name}</strong></td>
                  <td>{l.rent}</td>
                  <td>{l.transit}</td>
                  <td>{l.hubs}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <div className="content-cta">
        <div>
          <h2>See who else is moving to {active}</h2>
          <p>Set your move to get matched with flatmates and browse places there.</p>
        </div>
        <Link href="/get-started" className="btn-primary">Start your move →</Link>
      </div>
    </ContentPage>
  );
}
