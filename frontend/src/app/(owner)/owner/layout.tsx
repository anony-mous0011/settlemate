"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useAuthGuard } from "@/lib/useAuthGuard";
import { getCurrentUser, logout, getUserDetailedProfile, UserSession } from "@/lib/auth";
import "./owner-layout.css";
import "@/components/provider/provider-portal.css";

const OWNER_NAV = [
  { label: "Dashboard", href: "/owner/dashboard" },
  { label: "Listings", href: "/owner/listings" },
  { label: "Enquiries", href: "/owner/enquiries" },
  { label: "Relocator Demand", href: "/owner/people" },
  { label: "Messages", href: "/owner/messages" },
  { label: "Verification", href: "/owner/verification" },
];

export default function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const authorized = useAuthGuard(["owner"]);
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

  const displayName = user?.name || "Property Owner";
  const userInitials = displayName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (!authorized) return null;

  return (
    <div className="owner-shell">
      {/* Top Navbar */}
      <header className="owner-header" role="banner">
        <div className="site-container">
          <div className="owner-header-inner">
            <Link href="/owner/dashboard" className="owner-brand" aria-label="SettleMate Owner Portal">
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
              <span className="owner-role-badge">Owner Portal</span>
            </Link>

            <nav className="owner-nav" aria-label="Owner navigation">
              {OWNER_NAV.map((item) => {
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
              <div className="owner-user-profile">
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
                      display: "block",
                      padding: 0,
                    }}
                  />
                ) : (
                  <div className="owner-avatar">{userInitials || "RS"}</div>
                )}
                <span className="owner-user-name">{displayName}</span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="owner-logout-btn"
                title="Log out of SettleMate"
              >
                Log out
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Page Area */}
      <main className="owner-main">
        <div className="site-container">{children}</div>
      </main>
    </div>
  );
}
