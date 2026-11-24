import type { Metadata } from "next";
import Link from "next/link";
import { ContentPage } from "@/components/layout/Navbar";
import { SUPPORT_EMAIL } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Terms of Service — SettleMate",
  description: "The rules for using SettleMate as a relocator, property owner or broker.",
};

export default function TermsPage() {
  return (
    <ContentPage
      eyebrow="Legal"
      title="Terms of Service"
      lead="These terms explain the rules for using SettleMate. By creating an account you agree to them."
      meta="Last updated: 25 November 2026"
    >
      <div className="content-prose">
        <section className="content-section">
          <h2 className="content-h2">1. What SettleMate is</h2>
          <p>
            SettleMate helps people moving to a new city find compatible flatmates and homes, and helps property owners
            and brokers reach those people. We are a platform for introductions. We are not a party to any rental
            agreement, and we don&rsquo;t collect rent or deposits.
          </p>
        </section>

        <section className="content-section">
          <h2 className="content-h2">2. Your account</h2>
          <ul>
            <li>Give accurate information and keep your password private.</li>
            <li>Choose the right role. Owners must own the property they list. Brokers must be authorised by the owner to advertise it.</li>
            <li>You&rsquo;re responsible for activity on your account.</li>
          </ul>
        </section>

        <section className="content-section">
          <h2 className="content-h2">3. Connections and messaging</h2>
          <ul>
            <li>Messaging opens only after a connection request is accepted. Don&rsquo;t use requests or messages to spam, harass or pressure anyone.</li>
            <li>Contact details shared after connecting may only be used to arrange your move or tenancy.</li>
          </ul>
        </section>

        <section className="content-section">
          <h2 className="content-h2">4. Listings</h2>
          <ul>
            <li>Listings must describe a real, available property accurately, including rent, deposit, photos and rules.</li>
            <li>Mark a listing occupied or remove it once it&rsquo;s no longer available.</li>
            <li>Don&rsquo;t charge relocators fees that weren&rsquo;t clearly stated in the listing.</li>
          </ul>
        </section>

        <section className="content-section">
          <h2 className="content-h2">5. Stay safe</h2>
          <ul>
            <li>Visit a property in person and check the owner&rsquo;s or broker&rsquo;s identity before paying anything.</li>
            <li>Never send a deposit or &ldquo;token amount&rdquo; for a flat you haven&rsquo;t seen.</li>
            <li>SettleMate doesn&rsquo;t guarantee any user, flatmate or listing. Use your own judgement and report anything suspicious through our <Link href="/contact">contact page</Link>.</li>
          </ul>
        </section>

        <section className="content-section">
          <h2 className="content-h2">6. Prohibited use</h2>
          <p>
            Fake listings or profiles, discrimination, harassment, scraping, and attempts to access other people&rsquo;s
            accounts or data are not allowed. We may suspend or remove accounts and listings that break these rules.
          </p>
        </section>

        <section className="content-section">
          <h2 className="content-h2">7. Liability</h2>
          <p>
            SettleMate is provided &ldquo;as is&rdquo;. To the extent the law allows, we&rsquo;re not liable for agreements,
            payments or disputes between users, or for losses arising from information other users provide.
          </p>
        </section>

        <section className="content-section">
          <h2 className="content-h2">8. Changes and contact</h2>
          <p>
            We may update these terms and will change the date above when we do. Questions? Email{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. See also our <Link href="/privacy">Privacy Policy</Link>.
          </p>
        </section>
      </div>
    </ContentPage>
  );
}
