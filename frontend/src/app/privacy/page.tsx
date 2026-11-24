import type { Metadata } from "next";
import Link from "next/link";
import { ContentPage } from "@/components/layout/Navbar";
import { SUPPORT_EMAIL } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Privacy Policy — SettleMate",
  description: "What data SettleMate collects, why, who can see it, and how to delete it.",
};

export default function PrivacyPage() {
  return (
    <ContentPage
      eyebrow="Legal"
      title="Privacy Policy"
      lead="In short: we collect what's needed to match you and help you move, we only share contact details after mutual consent, and we never sell your data."
      meta="Last updated: 25 November 2026"
    >
      <div className="content-prose">
        <section className="content-section">
          <h2 className="content-h2">1. What we collect</h2>
          <ul>
            <li><strong>Account details:</strong> name, email, optional phone number and your role (relocator, owner or broker). Passwords are stored only as a secure one-way hash; nobody at SettleMate can read them.</li>
            <li><strong>Move preferences:</strong> destination corridor, budget, move-in month and lifestyle habits (food, schedule, cleanliness, guests).</li>
            <li><strong>Profile details</strong> you choose to add, such as age, occupation, bio and roommate preferences.</li>
            <li><strong>Owner and broker details:</strong> agency name, RERA number, operating corridors and your property listings, including photos you upload.</li>
            <li><strong>Activity:</strong> connection requests, enquiries and the messages you send to connected users.</li>
          </ul>
        </section>

        <section className="content-section">
          <h2 className="content-h2">2. How we use it</h2>
          <ul>
            <li>To show you compatible flatmates and relevant listings (see <Link href="/matching">how matching works</Link>).</li>
            <li>To deliver connection requests, enquiries and messages.</li>
            <li>To keep the platform safe, for example by investigating reported listings or accounts.</li>
          </ul>
        </section>

        <section className="content-section">
          <h2 className="content-h2">3. Who can see what</h2>
          <ul>
            <li>Other users see your name, occupation, corridor, budget range, move-in month and habits so they can decide whether to connect.</li>
            <li><strong>Your phone number is only visible to people you&rsquo;re connected with</strong>, meaning a request one of you sent and the other accepted.</li>
            <li>Messages can only be exchanged between connected users and are visible only to the two of you.</li>
            <li>Active property listings are public on the Places page. Owner and broker contact details are not shown until you connect.</li>
            <li>We don&rsquo;t sell personal data or share it with advertisers.</li>
          </ul>
        </section>

        <section className="content-section">
          <h2 className="content-h2">4. Data stored in your browser</h2>
          <p>
            When you log in, your browser stores a sign-in token and a copy of your basic profile so you stay logged in
            between visits. Logging out removes them. We don&rsquo;t use advertising or tracking cookies.
          </p>
        </section>

        <section className="content-section">
          <h2 className="content-h2">5. Keeping and deleting data</h2>
          <p>
            We keep your data while your account is active. You can ask us to correct or delete your account and data at
            any time by emailing <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with the subject &ldquo;Privacy
            request&rdquo;. Some records, such as reports about abuse, may be kept where needed for safety.
          </p>
        </section>

        <section className="content-section">
          <h2 className="content-h2">6. Security</h2>
          <p>
            Passwords are hashed, access to your data requires your sign-in token, and messaging is restricted to
            accepted connections. No system is perfectly secure, so please use a password you don&rsquo;t use elsewhere.
          </p>
        </section>

        <section className="content-section">
          <h2 className="content-h2">7. Contact</h2>
          <p>
            Questions about this policy? <Link href="/contact">Contact us</Link> or email{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
          </p>
        </section>
      </div>
    </ContentPage>
  );
}
