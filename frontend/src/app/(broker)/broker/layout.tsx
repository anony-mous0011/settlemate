"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useAuthGuard } from "@/lib/useAuthGuard";
import { getCurrentUser, logout, getUserDetailedProfile, UserSession } from "@/lib/auth";
import "@/components/provider/provider-portal.css";
import "./broker-layout.css";

const BROKER_NAV = [
  { label: "Dashboard", href: "/broker/dashboard" },
  { label: "Listings", href: "/broker/listings" },
  { label: "Enquiries", href: "/broker/enquiries" },
  { label: "Relocator Demand", href: "/broker/people" },
  { label: "Messages", href: "/broker/messages" },
  { label: "Verification", href: "/broker/verification" },
];

export default function BrokerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const authorized = useAuthGuard(["broker"]);
  const router = useRouter();
  const [user, setUser] = useState<UserSession | null>(null);
  const [userPhoto, setUserPhoto] = useState<string | null>(null);

  useEffect(() => {
    const refreshProfile = () => {
      const session = getCurrentUser();
      setUser(session);
      if (session) {
        const detailed = getUserDetailedProfile(session.id) || getUserDetailedProfile();
        setUserPhoto(detailed?.photoUrl || null);
      }
    };
    refreshProfile();
    window.addEventListener("settlemate_profile_updated", refreshProfile);
    return () => {
      window.removeEventListener("settlemate_profile_updated", refreshProfile);
    };
  }, [pathname]);

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  const displayName = user?.name || "Licensed Broker";
  const userInitials = displayName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (!authorized) return null;

  // If on broker onboarding flow, render without top dashboard navigation
  if (pathname === "/broker/onboarding") {
    return <>{children}</>;
  }

  return (
    <div className="owner-shell">
      {/* Top Navbar */}
      <header className="owner-header" role="banner">
        <div className="site-container">
          <div className="owner-header-inner">
            <Link href="/broker/dashboard" className="owner-brand" aria-label="SettleMate Broker Portal">
              <Image
                src="/logo -bg.png"
                alt="SettleMate Logo"
                width={32}
                height={24}
                className="owner-logo-img"
                priority
              />
              <span className="owner-brand-name">
                Settle<span className="owner-brand-dot">·</span>Mate
              </span>
              <span className="broker-role-badge">Broker Portal</span>
            </Link>

            <nav className="owner-nav" aria-label="Broker navigation">
              {BROKER_NAV.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`owner-nav-link ${isActive ? "active" : ""}`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="owner-user-area">
              <Link href="/broker/profile" className="owner-user-profile" style={{ textDecoration: "none" }}>
                {userPhoto ? (
                  <img
                    src={userPhoto}
                    alt={displayName}
                    className="owner-avatar"
                    style={{
                      width: "32px",
                      height: "32px",
                      borderRadius: "50%",
                      objectFit: "cover",
                    }}
                  />
                ) : (
                  <div className="owner-avatar">{userInitials}</div>
                )}
                <span className="owner-user-name">{displayName}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="owner-logout-btn"
                aria-label="Log out of broker portal"
              >
                Log out
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="owner-main" role="main">
        <div className="site-container">{children}</div>
      </main>
    </div>
  );
}
