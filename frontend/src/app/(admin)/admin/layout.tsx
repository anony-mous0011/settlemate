"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuthGuard } from "@/lib/useAuthGuard";
import { getCurrentUser, logout, UserSession } from "@/lib/auth";
import "@/components/admin/admin.css";

const NAV = [
  { label: "Overview", href: "/admin/dashboard" },
  { label: "Verifications", href: "/admin/verifications" },
  { label: "Properties", href: "/admin/properties" },
  { label: "Users", href: "/admin/users" },
  { label: "Rental Trust", href: "/admin/rental" },
  { label: "Paperwork library", href: "/admin/paperwork" },
  { label: "Reports", href: "/admin/reports" },
  { label: "Audit log", href: "/admin/audit-log" },
];

/**
 * Admin shell. The guard is a UX convenience only: every /api/v1/admin endpoint
 * enforces the admin role on the backend.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const authorized = useAuthGuard(["admin"]);
  const [user, setUser] = useState<UserSession | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => setUser(getCurrentUser()), [pathname]);
  useEffect(() => setMoreOpen(false), [pathname]);
  useEffect(() => {
    if (!moreOpen) return;
    const close = (e: MouseEvent) => { if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMoreOpen(false);
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("mousedown", close); window.removeEventListener("keydown", esc); };
  }, [moreOpen]);
  const main = NAV.slice(0, 5);
  const more = NAV.slice(5);
  const active = (href: string) => pathname.startsWith(href);

  if (!authorized) return null;

  return (
    <div className="adm-shell">
      <header className="adm-header">
        <div className="site-container adm-header-inner">
          <Link href="/admin/dashboard" className="adm-brand">
            Settle·Mate <span className="adm-badge">Admin</span>
          </Link>
          <nav className="adm-nav" aria-label="Admin navigation">
            {main.map((n) => (
              <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined}>
                {n.label}
              </Link>
            ))}
            <div className="adm-more" ref={moreRef}>
              <button type="button" className={more.some((n) => active(n.href)) ? "on" : ""} aria-haspopup="true"
                aria-expanded={moreOpen} onClick={() => setMoreOpen((o) => !o)}>
                More <span aria-hidden="true">▾</span>
              </button>
              {moreOpen && (
                <div className="adm-more-menu" role="menu">
                  {more.map((n) => (
                    <Link key={n.href} href={n.href} role="menuitem" aria-current={active(n.href) ? "page" : undefined}>{n.label}</Link>
                  ))}
                </div>
              )}
            </div>
          </nav>
          <div className="adm-user">
            <span>{user?.email}</span>
            <button
              type="button"
              onClick={() => {
                logout();
                router.push("/login");
              }}
            >
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="adm-main">
        <div className="site-container">{children}</div>
      </main>
    </div>
  );
}
