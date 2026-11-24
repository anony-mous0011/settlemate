import type { Metadata } from "next";
import Link from "next/link";
import { ContentPage } from "@/components/layout/Navbar";

export const metadata: Metadata = {
  title: "How matching works — SettleMate",
  description: "How SettleMate ranks compatible flatmates: location first, lifestyle second.",
};

// Mirrors the scoring in backend/app/api/v1/matches.py
const SCORING = [
  { factor: "Same destination corridor", rule: "Required. Movers heading elsewhere are not shown.", points: "Base 65" },
  { factor: "Overlapping budget", rule: "Your rent range overlaps theirs", points: "+12" },
  { factor: "Same move-in month", rule: "You plan to move in the same month", points: "+10" },
  { factor: "Compatible food habits", rule: "Same kitchen preference, or either side is flexible", points: "+5" },
  { factor: "Compatible daily schedule", rule: "Same rhythm (early riser, night owl…), or flexible", points: "+5" },
];

export default function MatchingPage() {
  return (
    <ContentPage
      eyebrow="Matching"
      title="Location first. Lifestyle second."
      lead="Logistics decide who you could realistically live with. Lifestyle decides who you'd actually enjoy living with. SettleMate ranks matches in exactly that order."
    >
      <section className="content-section">
        <div className="content-grid-2">
          <div className="content-card">
            <h2 className="content-h3">01 / Logistics</h2>
            <p>
              Locality, move-in timeline and budget come first. A great personality match is no use if you&rsquo;re
              moving to different corridors or months apart.
            </p>
          </div>
          <div className="content-card">
            <h2 className="content-h3">02 / Lifestyle</h2>
            <p>
              Once the logistics fit, food habits, daily schedule, cleanliness and guest preferences decide how well
              you&rsquo;ll share a home.
            </p>
          </div>
        </div>
      </section>

      <section className="content-section">
        <h2 className="content-h2">How your match score is calculated</h2>
        <p className="content-prose" style={{ marginBottom: "1rem" }}>
          Every match shows a percentage. It&rsquo;s built from these rules and capped at 98%, because no algorithm can
          promise a perfect flatmate.
        </p>
        <table className="content-table">
          <thead>
            <tr>
              <th scope="col">Factor</th>
              <th scope="col">When it counts</th>
              <th scope="col">Score</th>
            </tr>
          </thead>
          <tbody>
            {SCORING.map((s) => (
              <tr key={s.factor}>
                <td><strong>{s.factor}</strong></td>
                <td>{s.rule}</td>
                <td>{s.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="content-section">
        <h2 className="content-h2">From match to move-in</h2>
        <div className="content-grid-4">
          {[
            ["01", "Set your move", "Choose your corridor, budget and move-in month."],
            ["02", "Match", "See movers heading to the same area, ranked by compatibility."],
            ["03", "Connect", "Send a request. Chat opens only when the other person accepts."],
            ["04", "Settle in", "Visit flats together, then split the rent and deposit."],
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
        <h2 className="content-h2">Mutual consent, always</h2>
        <div className="content-prose">
          <ul>
            <li>Nobody can message you until you accept their request, or they accept yours.</li>
            <li>Your phone number is only shared with people you&rsquo;re connected with.</li>
            <li>The same rule applies to property owners and brokers who contact you.</li>
          </ul>
        </div>
      </section>

      <div className="content-cta">
        <div>
          <h2>Find people moving where you are</h2>
          <p>Takes about two minutes to set up your move.</p>
        </div>
        <Link href="/get-started" className="btn-primary">Start your move →</Link>
      </div>
    </ContentPage>
  );
}
