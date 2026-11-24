"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getCurrentUser, setCurrentUser, getDashboardUrl, UserRole } from "./auth";
import { isApiMode, apiGetMe } from "./api";

/**
 * Protects a portal layout.
 *  - Not logged in (or token expired)  -> /login
 *  - Logged in with a role not allowed -> that user's own dashboard
 * Returns true once the current user is allowed to see the page; render nothing until then
 * so protected content never flashes for the wrong person.
 */
export function useAuthGuard(allowedRoles?: UserRole[]): boolean {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);
  const rolesKey = allowedRoles?.join(",") ?? "";

  useEffect(() => {
    const session = getCurrentUser();
    if (!session) {
      setAllowed(false);
      router.replace("/login");
      return;
    }
    if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(session.role)) {
      setAllowed(false);
      router.replace(getDashboardUrl(session.role));
      return;
    }
    setAllowed(true);

    // The cached session can be stale (e.g. saved by an older build or another login in this
    // browser). Confirm the role with the server and refresh the cached session.
    if (!isApiMode()) return;
    let cancelled = false;
    apiGetMe().then((res) => {
      if (cancelled || !res.data) return; // 401 is handled by apiRequest (redirects to /login)
      const role = res.data.role as UserRole;
      const fresh = {
        ...session,
        id: res.data.id,
        name: res.data.name,
        email: res.data.email,
        role,
        phone: res.data.phone,
        providerProfile: res.data.provider_profile ?? null,
        identityStatus: res.data.identity_status,
      };
      const changed = JSON.stringify(fresh) !== JSON.stringify(session);
      if (changed) {
        setCurrentUser(fresh);
        window.dispatchEvent(new CustomEvent("settlemate_profile_updated"));
      }
      if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(role)) {
        setAllowed(false);
        router.replace(getDashboardUrl(role));
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, rolesKey]);

  return allowed;
}
