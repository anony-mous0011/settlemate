"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useAuthGuard } from "@/lib/useAuthGuard";
import { getCurrentUser, logout, loginUser, getUserDetailedProfile, UserSession } from "@/lib/auth";
import { getIncomingPendingRequests, syncConnectionsFromApi, CONNECTIONS_CHANGED_EVENT } from "@/lib/connections";
import { isApiMode } from "@/lib/api";
import "./tenant-layout.css";

const TENANT_NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "People", href: "/people" },
  { label: "Places", href: "/places" },
  { label: "Connections", href: "/connections" },
  { label: "Messages", href: "/messages" },
  { label: "My Move", href: "/my-move" },
  { label: "Verify ID", href: "/verification" },
];

const OWNER_NAV_ITEMS = [
  { label: "Dashboard", href: "/owner/dashboard" },
  { label: "Listings", href: "/owner/listings" },
  { label: "Enquiries", href: "/owner/enquiries" },
  { label: "Relocator Demand", href: "/owner/people" },
  { label: "Messages", href: "/owner/messages" },
  { label: "Public Places", href: "/places" },
];

export default function TenantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const authorized = useAuthGuard();
  const router = useRouter();
  const [user, setUser] = useState<UserSession | null>(null);
  const [userPhoto, setUserPhoto] = useState<string | null>(null);
  const [profileComplete, setProfileComplete] = useState(true);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);

  useEffect(() => {
    const refreshProfile = () => {
      const session = getCurrentUser();
      setUser(session);
      if (session) {
        const detailed = getUserDetailedProfile(session.id) || getUserDetailedProfile();
        if (detailed?.photoUrl) {
          setUserPhoto(detailed.photoUrl);
        } else {
          setUserPhoto(null);
        }
        if (session.role === "relocator") {
          setProfileComplete(Boolean(detailed?.isComplete));
          const incoming = getIncomingPendingRequests(session);
          setPendingRequestsCount(incoming.length);
        }
      }
    };

    refreshProfile();
    // Pull the latest requests from the server so the nav badge is accurate
    if (isApiMode() && getCurrentUser()) {
      syncConnectionsFromApi().catch(() => {});
    }

    window.addEventListener("settlemate_profile_updated", refreshProfile);
    window.addEventListener(CONNECTIONS_CHANGED_EVENT, refreshProfile);
    return () => {
      window.removeEventListener("settlemate_profile_updated", refreshProfile);
      window.removeEventListener(CONNECTIONS_CHANGED_EVENT, refreshProfile);
    };
  }, [pathname]);

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  const isOwner = user?.role === "owner" || user?.role === "broker";
  const navItems = isOwner ? OWNER_NAV_ITEMS : TENANT_NAV_ITEMS;
  const brandHref = isOwner ? "/owner/dashboard" : "/dashboard";
  const profileHref = isOwner ? "/owner/profile" : "/profile";
  const displayName = user?.name || (isOwner ? "Property Owner" : "Mover");
  const userInitials = displayName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (!authorized) return null;

  return (
    <div className="tenant-shell">
      {/* Top Navbar */}
      <header className="tenant-header" role="banner">
        <div className="site-container">
          <div className="tenant-header-inner">
            <Link href={brandHref} className="tenant-brand" aria-label="SettleMate Home">
              <Image
                src="/logo -bg.png"
                alt="SettleMate Logo"
                width={32}
                height={24}
                className="tenant-logo-img"
                priority
              />
              <span className="tenant-brand-name">
                Settle<span className="tenant-brand-dot">·</span>Mate
              </span>
              {isOwner && (
                <span
                  style={{
                    display: "inline-block",
                    padding: "0.2rem 0.5rem",
                    backgroundColor: "#f0ede4",
                    border: "1px solid #ddd9ce",
                    borderRadius: "3px",
                    fontSize: "0.7rem",
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "#555146",
                    marginLeft: "0.5rem",
                  }}
                >
                  Owner Portal
                </span>
              )}
            </Link>

            <nav className="tenant-nav" aria-label="Navigation">
              {navItems.map((item) => {
                const isActive = pathname === item.href;
                const hasBadge = !isOwner && item.label === "Connections" && pendingRequestsCount > 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`tenant-nav-link ${isActive ? "active" : ""}`}
                  >
                    {item.label}
                    {hasBadge && (
                      <span className="tenant-nav-badge" aria-label={`${pendingRequestsCount} pending requests`}>
                        {pendingRequestsCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            <div className="tenant-user-area">
              <Link href={profileHref} className="tenant-user-profile" title={isOwner ? "View owner profile" : (profileComplete ? "View your profile" : "Profile incomplete — click to fill your details")}>
                <div className="profile-avatar-wrap">
                  {userPhoto ? (
                    <img
                      src={userPhoto}
                      alt={displayName}
                      className="tenant-avatar"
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
                    <div className="tenant-avatar">{userInitials || "SM"}</div>
                  )}
                  {!isOwner && !profileComplete && <span className="profile-blinking-dot" aria-label="Profile incomplete" />}
                </div>
                <span className="tenant-user-name">{displayName}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="tenant-logout-btn"
                title="Log out of SettleMate"
              >
                Log out
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Page Body */}
      <main className={`tenant-main ${pathname.startsWith("/messages") ? "tenant-main-messages" : ""}`}>
        <div className={pathname.startsWith("/messages") ? "site-container-messages" : "site-container"}>{children}</div>
      </main>
    </div>
  );
}
