import Link from "next/link";
import Image from "next/image";

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Start move", href: "/get-started" },
      { label: "Matching", href: "/matching" },
      { label: "Localities", href: "/localities" },
      { label: "About", href: "/about" },
    ],
  },
  {
    title: "Owners",
    links: [
      { label: "List property", href: "/list-property" },
      { label: "Owner portal", href: "/owner/dashboard" },
      { label: "Broker portal", href: "/broker/dashboard" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
      { label: "Contact", href: "/contact" },
    ],
  },
];

/** Site-wide footer, rendered once from the root layout so it appears on every page. */
export default function Footer() {
  return (
    <footer className="site-footer" role="contentinfo">
      <div className="site-container">
        <div className="footer-grid">
          <div className="footer-brand-col">
            <Link href="/" className="header-brand" aria-label="SettleMate Home">
              <Image src="/logo -bg.png" alt="SettleMate Logo" width={32} height={24} className="brand-logo-img" />
              <span className="brand-name">
                Settle<span className="brand-dot">·</span>Mate
              </span>
            </Link>
            <p className="footer-tagline">Location-first roommate matching and shared living in Delhi NCR.</p>
          </div>

          {COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h4 className="footer-col-title">{col.title}</h4>
              <ul className="footer-links">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="footer-link">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="footer-bottom-bar">
          <div className="footer-bottom-inner">
            <span>© {new Date().getFullYear()} SettleMate. All rights reserved.</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
