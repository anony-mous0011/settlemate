"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import "./portal-nav.css";

export interface PortalNavItem {
  label: string;
  href: string;
  badge?: number;
}

/**
 * Shared top navigation for the relocator, owner and broker portals.
 * Desktop: the first `primary` links are shown, the rest live under "More".
 * Below 1024px: everything moves into a ☰ panel (with the profile link and Log out).
 */
export default function PortalNav({
  items,
  primary,
  pathname,
  profileHref,
  displayName,
  avatar,
  subtitle,
  onLogout,
  ariaLabel = "Navigation",
}: {
  items: PortalNavItem[];
  primary: number;
  pathname: string;
  profileHref?: string;
  displayName: string;
  avatar: React.ReactNode;
  subtitle?: string;
  onLogout: () => void;
  ariaLabel?: string;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  const isActive = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
  const main = items.slice(0, primary);
  const more = items.slice(primary);
  const moreActive = more.some((i) => isActive(i.href));
  const moreBadge = more.reduce((n, i) => n + (i.badge || 0), 0);
  const anyBadge = items.some((i) => (i.badge || 0) > 0);

  // Close menus on navigation, outside click and Escape
  useEffect(() => {
    setMoreOpen(false);
    setMenuOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!moreOpen && !menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMoreOpen(false);
        setMenuOpen(false);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (moreOpen && moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [moreOpen, menuOpen]);

  const badge = (n?: number) => (n ? <span className="pn-badge" aria-label={`${n} pending`}>{n}</span> : null);

  return (
    <>
      <nav className="pn-nav" aria-label={ariaLabel}>
        {main.map((i) => (
          <Link key={i.href} href={i.href} className={`pn-link ${isActive(i.href) ? "active" : ""}`} aria-current={isActive(i.href) ? "page" : undefined}>
            {i.label}
            {badge(i.badge)}
          </Link>
        ))}
        {more.length > 0 && (
          <div className="pn-more" ref={moreRef}>
            <button type="button" className={`pn-link pn-more-btn ${moreActive ? "active" : ""}`} aria-haspopup="true"
              aria-expanded={moreOpen} onClick={() => setMoreOpen((o) => !o)}>
              More{badge(moreBadge)} <span aria-hidden="true" className="pn-caret">▾</span>
            </button>
            {moreOpen && (
              <div className="pn-dropdown" role="menu">
                {more.map((i) => (
                  <Link key={i.href} href={i.href} role="menuitem" className={`pn-drop-link ${isActive(i.href) ? "active" : ""}`}>
                    {i.label}
                    {badge(i.badge)}
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </nav>

      <div className="pn-user">
        {profileHref ? (
          <Link href={profileHref} className="pn-profile" title="Your profile">{avatar}<span className="pn-name">{displayName}</span></Link>
        ) : (
          <span className="pn-profile">{avatar}<span className="pn-name">{displayName}</span></span>
        )}
        <button type="button" className="pn-logout" onClick={onLogout}>Log out</button>
      </div>

      <button type="button" className="pn-burger" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen}
        aria-controls="pn-mobile" onClick={() => setMenuOpen((o) => !o)}>
        <span className={`pn-burger-icon ${menuOpen ? "open" : ""}`} aria-hidden="true"><span /><span /><span /></span>
        {!menuOpen && anyBadge && <span className="pn-dot" aria-hidden="true" />}
      </button>

      {menuOpen && (
        <>
          <nav id="pn-mobile" className="pn-mobile" aria-label="Menu">
            {(profileHref ? (
              <Link href={profileHref} className="pn-mobile-profile">
                {avatar}
                <span><strong>{displayName}</strong>{subtitle && <small>{subtitle}</small>}</span>
              </Link>
            ) : (
              <div className="pn-mobile-profile">{avatar}<span><strong>{displayName}</strong>{subtitle && <small>{subtitle}</small>}</span></div>
            ))}
            {items.map((i) => (
              <Link key={i.href} href={i.href} className={`pn-mobile-link ${isActive(i.href) ? "active" : ""}`} aria-current={isActive(i.href) ? "page" : undefined}>
                {i.label}
                {badge(i.badge)}
              </Link>
            ))}
            <button type="button" className="pn-mobile-link pn-mobile-logout" onClick={onLogout}>Log out</button>
          </nav>
          <div className="pn-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />
        </>
      )}
    </>
  );
}
