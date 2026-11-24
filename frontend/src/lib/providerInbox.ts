"use client";

import { useCallback, useEffect, useState } from "react";
import type { UserSession, RegisteredMover } from "./auth";
import { getRegisteredMovers } from "./auth";
import { isApiMode, apiGetMatches, ApiMatch } from "./api";
import {
  ConnectionRequest,
  CONNECTIONS_CHANGED_EVENT,
  getAllConnectionRequests,
  syncConnectionsFromApi,
  acceptConnectionRequest,
  rejectConnectionRequest,
} from "./connections";

/** A relocator as seen by owners/brokers (from the backend's /matches). */
export interface Relocator extends RegisteredMover {
  bio?: string;
  connectionStatus?: string | null;
  connectionId?: string | null;
}

function matchToRelocator(m: ApiMatch): Relocator {
  return {
    id: m.id,
    name: m.name,
    email: m.email,
    role: "relocator",
    phone: m.phone,
    age: m.age,
    occupation: m.occupation,
    location: m.location,
    timeline: m.timeline,
    budget: m.budget,
    habits: m.habits || [],
    initials: m.initials,
    bio: m.bio,
    connectionStatus: m.connection_status,
    connectionId: m.connection_id,
    identityVerified: Boolean(m.identity_verified),
  };
}

/** Partner of a connection from the viewer's point of view. */
export function partnerOf(c: ConnectionRequest, me: UserSession) {
  const iSent = c.fromUserId === me.id;
  return {
    id: iSent ? c.toUserId : c.fromUserId,
    name: iSent ? c.toUserName : c.fromUserName,
    initials: iSent ? c.toUserInitials : c.fromUserInitials,
    occupation: iSent ? c.toUserOccupation : c.fromUserOccupation,
    location: iSent ? c.toUserLocation : c.fromUserLocation,
    role: iSent ? c.toUserRole : c.fromUserRole,
    identityVerified: Boolean(iSent ? c.toUserIdentityVerified : c.fromUserIdentityVerified),
    iSent,
  };
}

/**
 * Connections for an owner/broker, kept fresh from the server.
 *  - `enquiries`: requests relocators sent to me that I haven't answered
 *  - `sent`: introductions I sent that are still pending
 *  - `connected`: accepted connections -> chat is open
 */
export function useProviderInbox(user: UserSession | null, pollMs = 5000) {
  const [all, setAll] = useState<ConnectionRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const readCache = useCallback(() => {
    if (!user) return;
    setAll(
      getAllConnectionRequests().filter((c) => c.fromUserId === user.id || c.toUserId === user.id)
    );
  }, [user]);

  const refresh = useCallback(async () => {
    if (!user) return;
    if (isApiMode()) {
      try {
        await syncConnectionsFromApi();
      } catch {
        // keep showing cached data
      }
    }
    readCache();
    setLoading(false);
  }, [user, readCache]);

  useEffect(() => {
    refresh();
    window.addEventListener(CONNECTIONS_CHANGED_EVENT, readCache);
    const id = pollMs > 0 ? window.setInterval(refresh, pollMs) : undefined;
    return () => {
      window.removeEventListener(CONNECTIONS_CHANGED_EVENT, readCache);
      if (id) window.clearInterval(id);
    };
  }, [refresh, readCache, pollMs]);

  const me = user;
  const enquiries = me ? all.filter((c) => c.status === "pending" && c.toUserId === me.id) : [];
  const sent = me ? all.filter((c) => c.status === "pending" && c.fromUserId === me.id) : [];
  const connected = all.filter((c) => c.status === "accepted");

  const accept = useCallback(async (id: string) => {
    await acceptConnectionRequest(id);
    readCache();
  }, [readCache]);

  const decline = useCallback(async (id: string) => {
    await rejectConnectionRequest(id);
    readCache();
  }, [readCache]);

  return { all, enquiries, sent, connected, loading, refresh, accept, decline };
}

/** All relocators an owner/broker can introduce listings to. */
export function useRelocatorDemand(user: UserSession | null) {
  const [relocators, setRelocators] = useState<Relocator[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!user) return;
    if (!isApiMode()) {
      setRelocators(getRegisteredMovers().filter((m) => m.role === "relocator" && m.id !== user.id));
      setLoading(false);
      return;
    }
    const res = await apiGetMatches();
    if (res.data) {
      setRelocators(res.data.map(matchToRelocator));
      setError("");
    } else {
      setError(res.error || "Could not load relocators.");
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { relocators, loading, error, refresh };
}

/** Group relocator demand by corridor for the dashboard sidebar. */
export function summariseDemand(relocators: Relocator[]) {
  const map = new Map<string, { corridor: string; count: number; budgets: string[]; timelines: Set<string> }>();
  relocators.forEach((r) => {
    const key = r.location || "Delhi NCR";
    const entry = map.get(key) || { corridor: key, count: 0, budgets: [], timelines: new Set<string>() };
    entry.count += 1;
    if (r.budget) entry.budgets.push(r.budget);
    if (r.timeline) entry.timelines.add(r.timeline);
    map.set(key, entry);
  });
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

/** "2 hours ago" style label for an ISO/locale date string. */
export function relativeDate(value: string): string {
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  const diff = Date.now() - d.getTime();
  const day = 86400000;
  if (diff < day) return "Today";
  if (diff < 2 * day) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
