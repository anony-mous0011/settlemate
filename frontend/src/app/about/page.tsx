import type { Metadata } from "next";
import Link from "next/link";
import { ContentPage } from "@/components/layout/Navbar";

export const metadata: Metadata = {
  title: "About — SettleMate",
  description: "Why SettleMate exists and how it helps people moving to a new city find flatmates and homes.",
};

export default function AboutPage() {
  return (
    <ContentPage
      eyebrow="About SettleMate"
      title="Moving cities is hard. Finding your people shouldn't be."
      lead="SettleMate helps students and young professionals moving to Delhi NCR find compatible flatmates heading to the same area, then find a home together."
    >
      <section className="content-section">
        <div className="content-prose">
          <h2 className="content-h2">The problem</h2>
          <p>
            Most people moving for coaching, college or a new job arrive knowing nobody. They end up choosing flatmates
            from random groups and listings from whoever replies first, often paying brokerage along the way.
          </p>
          <p>
            We start from the logistics that really matter (where you&rsquo;re moving, when, and on what budget), then
            match on lifestyle, so the people you meet are actually realistic flatmates.
          </p>
        </div>
      </section>

      <section className="content-section">
        <h2 className="content-h2">What we believe</h2>
        <div className="content-grid-3">
          <div className="content-card">
            <h3 className="content-h3">Consent before contact</h3>
            <p>No one can message you, and no one sees your phone number, until a connection request is accepted.</p>
          </div>
          <div className="content-card">
            <h3 className="content-h3">Honest matching</h3>
            <p>Every match score comes from clear rules you can read on our <Link href="/matching">matching page</Link>.</p>
          </div>
          <div className="content-card">
            <h3 className="content-h3">Fair for everyone</h3>
            <p>Relocators, direct owners and brokers all follow the same rules for connecting and messaging.</p>
          </div>
        </div>
      </section>

      <section className="content-section">
        <h2 className="content-h2">Who uses SettleMate</h2>
        <div className="content-grid-3">
          <div className="content-card">
            <h3 className="content-h3">Relocators</h3>
            <p>Set your move, match with flatmates, browse places and request visits.</p>
          </div>
          <div className="content-card">
            <h3 className="content-h3">Property owners</h3>
            <p>List flats directly to relocators with zero brokerage.</p>
          </div>
          <div className="content-card">
            <h3 className="content-h3">Brokers</h3>
            <p>Publish managed inventory and connect with high-intent relocators.</p>
          </div>
        </div>
      </section>

      <div className="content-cta">
        <div>
          <h2>Ready to plan your move?</h2>
          <p>Start with your corridor, budget and move-in month.</p>
        </div>
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
          <Link href="/get-started" className="btn-primary">Get started →</Link>
          <Link href="/contact" className="btn-secondary">Contact us</Link>
        </div>
      </div>
    </ContentPage>
  );
}
