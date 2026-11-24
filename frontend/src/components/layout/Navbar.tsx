"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { getCurrentUser, getDashboardUrl, UserSession } from "@/lib/auth";

const NAV = [
  { label: "Matching", href: "/matching" },
  { label: "Localities", href: "/localities" },
  { label: "List property", href: "/list-property" },
  { label: "About", href: "/about" },
];

/** Header for public content pages (About, Matching, Localities, Legal, Contact...). */
export default function Navbar() {
  const pathname = usePathname();
  const [user, setUser] = useState<UserSession | null>(null);
  useEffect(() => setUser(getCurrentUser()), []);

  return (
    <header className="site-header" role="banner">
      <div className="site-container">
        <div className="header-inner">
          <Link href="/" className="header-brand" aria-label="SettleMate Home">
            <Image src="/logo -bg.png" alt="SettleMate Logo" width={32} height={24} className="brand-logo-img" priority />
            <span className="brand-name">
              Settle<span className="brand-dot">·</span>Mate
            </span>
          </Link>

          <nav className="header-nav public-header-nav" aria-label="Main navigation">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className="header-nav-link"
                aria-current={pathname === n.href ? "page" : undefined}
              >
                {n.label}
              </Link>
            ))}
          </nav>

          <div className="header-actions" style={{ marginLeft: "auto" }}>
            {user ? (
              <Link href={getDashboardUrl(user.role)} className="btn-primary">
                Go to dashboard →
              </Link>
            ) : (
              <>
                <Link href="/login" className="header-login-link">
                  Log in
                </Link>
                <Link href="/get-started" className="btn-primary">
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

/** Standard layout for a public content page: header + hero + body. The footer comes from the root layout. */
export function ContentPage({
  eyebrow,
  title,
  lead,
  meta,
  children,
}: {
  eyebrow: string;
  title: string;
  lead?: React.ReactNode;
  meta?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="content-page">
      <Navbar />
      <main className="content-main">
        <div className="site-container">
          <div className="content-hero">
            <span className="content-eyebrow">{eyebrow}</span>
            <h1 className="content-title">{title}</h1>
            {lead && <p className="content-lead">{lead}</p>}
            {meta && <p className="content-meta">{meta}</p>}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
