import type { Metadata } from "next";
import Link from "next/link";
import { ContentPage } from "@/components/layout/Navbar";

export const metadata: Metadata = {
  title: "List your property — SettleMate",
  description: "List a flat on SettleMate as a direct owner or a broker and reach relocators actively moving to your area.",
};

export default function ListPropertyPage() {
  return (
    <ContentPage
      eyebrow="For owners & brokers"
      title="List your flat where relocators are already looking"
      lead="SettleMate relocators arrive with a corridor, budget and move-in month already set, often as a matched flatmate pair. Your listing goes in front of exactly those people."
    >
      <section className="content-section">
        <div className="content-grid-2">
          <div className="content-card">
            <h2 className="content-h3">Direct owner</h2>
            <p style={{ marginBottom: "1rem" }}>
              You own the flat and want to rent it yourself, with zero brokerage for tenants and direct conversations.
            </p>
            <Link href="/signup?role=owner" className="btn-primary">List as owner →</Link>
          </div>
          <div className="content-card">
            <h2 className="content-h3">Broker / property manager</h2>
            <p style={{ marginBottom: "1rem" }}>
              You manage listings on behalf of owners. Add your agency and RERA details, then publish your inventory.
            </p>
            <Link href="/signup?role=broker" className="btn-primary">List as broker →</Link>
          </div>
        </div>
      </section>

      <section className="content-section">
        <h2 className="content-h2">How it works</h2>
        <div className="content-grid-4">
          {[
            ["01", "Create your account", "Sign up as an owner or broker. Brokers add agency details during onboarding."],
            ["02", "Publish a listing", "Add photos, rent, deposit, furnishing, tenant preference and amenities."],
            ["03", "Receive enquiries", "Relocators request a visit from the Places page, or you introduce your flat to them."],
            ["04", "Chat once connected", "Accept an enquiry and messaging opens for both of you. Phone numbers are shared only then."],
          ].map(([n, t, d]) => (
            <div key={n} className="content-card">
              <span className="content-num">{n}</span>
              <h3 className="content-h3">{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="content-section">
        <h2 className="content-h2">What you can manage from your portal</h2>
        <div className="content-prose">
          <ul>
            <li>Add, edit, mark occupied or delete listings. Active listings appear on Places straight away.</li>
            <li>See every enquiry with the listing it&rsquo;s about, and accept or decline it.</li>
            <li>Browse relocator demand by corridor and send introductions.</li>
            <li>Message connected relocators in one inbox.</li>
          </ul>
        </div>
      </section>

      <div className="content-cta">
        <div>
          <h2>Already have an account?</h2>
          <p>Log in to open your owner or broker portal.</p>
        </div>
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
          <Link href="/login" className="btn-primary">Log in →</Link>
          <Link href="/get-started" className="btn-secondary">Create an account</Link>
        </div>
      </div>
    </ContentPage>
  );
}
