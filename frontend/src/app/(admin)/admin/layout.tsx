"use client";

import React, { useEffect, useState } from "react";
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
  useEffect(() => setUser(getCurrentUser()), [pathname]);

  if (!authorized) return null;

  return (
    <div className="adm-shell">
      <header className="adm-header">
        <div className="site-container adm-header-inner">
          <Link href="/admin/dashboard" className="adm-brand">
            Settle·Mate <span className="adm-badge">Admin</span>
          </Link>
          <nav className="adm-nav" aria-label="Admin navigation">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={pathname.startsWith(n.href) ? "page" : undefined}>
                {n.label}
              </Link>
            ))}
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
