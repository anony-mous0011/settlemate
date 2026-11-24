"use client";

import {
  UserSession,
  UserRole,
  getRegisteredMovers,
  RegisteredMover,
  DetailedUserProfile,
  getUserDetailedProfile,
  getCurrentUser,
} from "./auth";
import {
  isApiMode,
  apiGetConnections,
  apiSendConnection,
  apiRespondConnection,
  apiGetMessages,
  apiSendMessage,
  ApiConnection,
} from "./api";

export interface ConnectionRequest {
  id: string;
  fromUserId: string;
  fromUserName: string;
  fromUserEmail?: string;
  fromUserInitials: string;
  fromUserOccupation: string;
  fromUserLocation: string;
  toUserId: string;
  toUserName: string;
  toUserEmail?: string;
  toUserInitials: string;
  toUserOccupation: string;
  toUserLocation: string;
  status: "pending" | "accepted" | "rejected";
  createdAt: string;
  note?: string;
  fromUserRole?: UserRole;
  toUserRole?: UserRole;
  propertyId?: string | null;
  propertyTitle?: string | null;
  fromUserIdentityVerified?: boolean;
  toUserIdentityVerified?: boolean;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  receiverId: string;
  text: string;
  timestamp: string;
}

const CONNECTIONS_STORAGE_KEY = "settlemate_connections";
const MESSAGES_STORAGE_KEY = "settlemate_chat_messages";

export function apiConnectionToRequest(ac: ApiConnection): ConnectionRequest {
  return {
    id: ac.id,
    fromUserId: ac.from_user_id,
    fromUserName: ac.from_user_name,
    fromUserEmail: ac.from_user_email,
    fromUserInitials: ac.from_user_initials,
    fromUserOccupation: ac.from_user_occupation || "Relocator",
    fromUserLocation: ac.from_user_location || "Old Rajinder Nagar",
    toUserId: ac.to_user_id,
    toUserName: ac.to_user_name,
    toUserEmail: ac.to_user_email,
    toUserInitials: ac.to_user_initials,
    toUserOccupation: ac.to_user_occupation || "Relocator",
    toUserLocation: ac.to_user_location || "Old Rajinder Nagar",
    status: ac.status === "declined" ? "rejected" : (ac.status as any),
    // Backend timestamps are UTC without a "Z"; mark them so the browser converts to local time
    createdAt: new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(ac.created_at) ? ac.created_at : `${ac.created_at}Z`).toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
    note: ac.note,
    fromUserRole: ac.from_user_role as UserRole | undefined,
    toUserRole: ac.to_user_role as UserRole | undefined,
    propertyId: ac.property_id,
    propertyTitle: ac.property_title,
    fromUserIdentityVerified: Boolean(ac.from_user_identity_verified),
    toUserIdentityVerified: Boolean(ac.to_user_identity_verified),
  };
}

/** Event fired whenever the cached connection list changes (pages listen to refresh). */
export const CONNECTIONS_CHANGED_EVENT = "settlemate_connections_changed";

function notifyConnectionsChanged(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(CONNECTIONS_CHANGED_EVENT));
  } catch {
    // ignore
  }
}

export async function syncConnectionsFromApi(): Promise<ConnectionRequest[]> {
  if (!isApiMode()) return getAllConnectionRequests();
  const res = await apiGetConnections();
  if (res.data) {
    const list = res.data.map(apiConnectionToRequest);
    saveAllConnectionRequests(list);
    notifyConnectionsChanged();
    return list;
  }
  return getAllConnectionRequests();
}

export const INITIAL_CONNECTION_REQUESTS: ConnectionRequest[] = [
  {
    id: "req-kajal-kartik",
    fromUserId: "usr-kajal",
    fromUserName: "Kajal Jha",
    fromUserEmail: "jhakajal2004@gmail.com",
    fromUserInitials: "KJ",
    fromUserOccupation: "UPSC & Higher Studies Aspirant",
    fromUserLocation: "Old Rajinder Nagar",
    toUserId: "usr-kartik",
    toUserName: "Kartik Sharma",
    toUserEmail: "kartik.sharma@example.com",
    toUserInitials: "KS",
    toUserOccupation: "Software Engineer & Relocator",
    toUserLocation: "Old Rajinder Nagar",
    status: "accepted",
    createdAt: "22 Nov 2026",
    note: "Hi Kartik, I saw we are both moving to Old Rajinder Nagar in Dec 2026. Would love to connect and coordinate 2BHK/3BHK flat hunting!",
  },
];

export const DEFAULT_DETAILED_PROFILES: Record<string, DetailedUserProfile> = {
  "usr-kajal": {
    age: 21,
    gender: "Female",
    occupation: "UPSC & Higher Studies Aspirant",
    bio: "Preparing full-time for civil services examinations. I follow an early morning routine and spend daytime hours studying at reading rooms in Old Rajinder Nagar. Value silence, personal space, and an organized, peaceful kitchen.",
    movingReason: "UPSC & Civil Services Coaching",
    hometown: "Patna, Bihar",
    languages: ["Hindi", "English"],
    studyWorkHours: "Early",
    smoking: "Never",
    drinking: "Never",
    pets: "No pets",
    noiseLevel: "Needs silence",
    cooking: "Daily",
    roommateGenderPref: "Same gender only",
    roommateType: "Students & Exam Aspirants",
    roommateVibe: "Quiet & studious (focus hours respected)",
    roommateAgeRange: "18-25",
    smokingDrinkingTolerance: "Strictly no",
    roommateNotes: "Dedicated study hours between 6 AM - 10 PM. Looking for a flatmate who maintains quiet hours and cleans up right after cooking.",
    houseFormat: "Private room in 2BHK/3BHK shared flat",
    leaseLength: "11+ months",
    amenities: ["Air Conditioning (AC)", "Attached washroom", "High-speed Wi-Fi", "Power backup"],
    isComplete: true,
  },
  "usr-kartik": {
    age: 23,
    gender: "Male",
    occupation: "Software Engineer & Relocator",
    bio: "Backend developer working hybrid for a corporate tech firm. Enjoy exploring weekend coffee spots and keeping common areas tidy. Relaxed weekday evenings, usually working on personal coding projects.",
    movingReason: "New Job / Corporate Relocation",
    hometown: "Jaipur, Rajasthan",
    languages: ["English", "Hindi", "Punjabi"],
    studyWorkHours: "Daytime",
    smoking: "Never",
    drinking: "Socially",
    pets: "Okay with pets",
    noiseLevel: "Moderate",
    cooking: "Sometimes",
    roommateGenderPref: "Open to any",
    roommateType: "Working Professionals",
    roommateVibe: "Independent (respects personal space)",
    roommateAgeRange: "18-25",
    smokingDrinkingTolerance: "OK",
    roommateNotes: "Respectful of privacy, comfortable splitting utilities 50-50 promptly.",
    houseFormat: "Private room in 2BHK/3BHK shared flat",
    leaseLength: "11+ months",
    amenities: ["High-speed Wi-Fi", "Air Conditioning (AC)", "Power backup", "Furnished kitchen / Refrigerator"],
    isComplete: true,
  },
  "usr-sakshi": {
    age: 20,
    gender: "Female",
    occupation: "UPSC & Civil Services Aspirant",
    bio: "Relocating to Delhi for GS foundation classes. Disciplined daily rhythm, vegetarian cooking, looking for a calm flatmate who shares similar academic or professional goals.",
    movingReason: "UPSC & Civil Services Coaching",
    hometown: "Ranchi, Jharkhand",
    languages: ["Hindi", "English"],
    studyWorkHours: "Early",
    smoking: "Never",
    drinking: "Never",
    pets: "No pets",
    noiseLevel: "Needs silence",
    cooking: "Daily",
    roommateGenderPref: "Same gender only",
    roommateType: "Students & Exam Aspirants",
    roommateVibe: "Quiet & studious (focus hours respected)",
    roommateAgeRange: "18-25",
    smokingDrinkingTolerance: "Strictly no",
    roommateNotes: "Non-smoker, clean hygiene in kitchen and washroom.",
    houseFormat: "Private room in 2BHK/3BHK shared flat",
    leaseLength: "11+ months",
    amenities: ["Air Conditioning (AC)", "Attached washroom", "High-speed Wi-Fi", "Power backup"],
    isComplete: true,
  },
};

/**
 * Robust identity matcher across IDs, Names, and Emails to prevent session mismatches
 */
export function isUserMatch(
  requestUserId: string,
  requestUserName?: string,
  requestUserEmail?: string,
  user?: UserSession | RegisteredMover | null
): boolean {
  if (!user) return false;
  if (requestUserId && user.id && requestUserId === user.id) return true;
  // With the real backend every user has a unique id: never guess by name/email.
  if (isApiMode()) return false;

  const reqName = requestUserName?.trim().toLowerCase();
  const userName = user.name?.trim().toLowerCase();
  if (reqName && userName && (reqName === userName || reqName.includes(userName) || userName.includes(reqName))) return true;

  const reqEmail = requestUserEmail?.trim().toLowerCase();
  const userEmail = user.email?.trim().toLowerCase();
  if (reqEmail && userEmail && (reqEmail === userEmail || reqEmail.includes(userEmail) || userEmail.includes(reqEmail))) return true;

  // Canonical account alias resolver
  const canonicalAliases: Record<string, string[]> = {
    "usr-kajal": ["kajal jha", "kajal", "jhakajal2004@gmail.com", "3df3f8eb-21f2-43b0-b7cb-7072fbc7ccca"],
    "usr-kartik": ["kartik sharma", "kartik", "kartik.sharma@example.com", "kartik2004@gmail.com", "7b195f13-618e-499c-82f1-c74673597118"],
    "usr-sakshi": ["sakshi jha", "sakshi", "sakshi.jha@example.com"],
    "usr-neha": ["neha", "neha2004@gmail.com", "c1f840be-3677-4038-bf28-35bcf0fd8b4a", "0612321b-5218-4e15-ab3c-47054c9a5d74", "own-neha"],
    "own-neha": ["neha", "neha2004@gmail.com", "c1f840be-3677-4038-bf28-35bcf0fd8b4a", "0612321b-5218-4e15-ab3c-47054c9a5d74", "usr-neha"],
    "own-kriti": ["kriti", "kriti2004@gmail.com", "usr-kriti"],
    "usr-kriti": ["kriti", "kriti2004@gmail.com", "own-kriti"],
    "own-01": ["rajesh sharma", "rajesh", "rajesh.k@example.com"],
  };

  for (const [canonicalId, aliases] of Object.entries(canonicalAliases)) {
    const isTarget =
      requestUserId === canonicalId ||
      aliases.some((a) => reqName?.includes(a) || reqEmail?.includes(a));
    const isCurrent =
      user.id === canonicalId ||
      aliases.some((a) => userName?.includes(a) || userEmail?.includes(a));
    if (isTarget && isCurrent) return true;
  }

  return false;
}

export function getFullProfile(moverId: string): {
  mover: RegisteredMover | null;
  details: DetailedUserProfile;
} {
  const allMovers = getRegisteredMovers();
  const mover =
    allMovers.find((m) => m.id === moverId || m.email?.toLowerCase() === moverId?.toLowerCase()) ||
    null;

  const savedDetails = getUserDetailedProfile(moverId);
  const fallbackDetails = DEFAULT_DETAILED_PROFILES[moverId] ||
    DEFAULT_DETAILED_PROFILES[mover?.id || ""] || {
      age: mover?.age || 22,
      gender: "Not specified",
      occupation: mover?.occupation || "Relocator",
      bio: "Active relocator looking for compatible flatmates in Old Rajinder Nagar.",
      movingReason: "Independent Living & Relocation",
      hometown: "Delhi NCR",
      languages: ["English", "Hindi"],
      studyWorkHours: "Daytime",
      smoking: "Never",
      drinking: "Never",
      pets: "No pets",
      noiseLevel: "Moderate",
      cooking: "Daily",
      roommateGenderPref: "No preference",
      roommateType: "Working Professionals",
      roommateVibe: "Quiet & studious (focus hours respected)",
      roommateAgeRange: "18-25",
      smokingDrinkingTolerance: "Strictly no",
      houseFormat: "Private room in 2BHK/3BHK shared flat",
      leaseLength: "11+ months",
      amenities: ["Air Conditioning (AC)", "High-speed Wi-Fi"],
      isComplete: true,
    };

  return {
    mover,
    details: {
      ...fallbackDetails,
      ...savedDetails,
      occupation: mover?.occupation || savedDetails?.occupation || fallbackDetails.occupation,
      age: mover?.age || savedDetails?.age || fallbackDetails.age,
    },
  };
}

export function getAllConnectionRequests(): ConnectionRequest[] {
  if (typeof window === "undefined") return INITIAL_CONNECTION_REQUESTS;
  try {
    const raw = localStorage.getItem(CONNECTIONS_STORAGE_KEY);
    let list: ConnectionRequest[] = [];
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          list = parsed;
        }
      } catch {
        list = [];
      }
    }

    if (isApiMode()) return list; // server is the source of truth

    // Guarantee Kajal -> Kartik request exists if neither has responded or created another request
    const hasKajalKartik = list.some(
      (c) =>
        (isUserMatch(c.fromUserId, c.fromUserName, c.fromUserEmail, { id: "usr-kajal", name: "Kajal Jha", email: "jhakajal2004@gmail.com", role: "relocator" }) &&
         isUserMatch(c.toUserId, c.toUserName, c.toUserEmail, { id: "usr-kartik", name: "Kartik Sharma", email: "kartik.sharma@example.com", role: "relocator" })) ||
        (isUserMatch(c.fromUserId, c.fromUserName, c.fromUserEmail, { id: "usr-kartik", name: "Kartik Sharma", email: "kartik.sharma@example.com", role: "relocator" }) &&
         isUserMatch(c.toUserId, c.toUserName, c.toUserEmail, { id: "usr-kajal", name: "Kajal Jha", email: "jhakajal2004@gmail.com", role: "relocator" }))
    );

    if (!hasKajalKartik) {
      list.push(INITIAL_CONNECTION_REQUESTS[0]);
      localStorage.setItem(CONNECTIONS_STORAGE_KEY, JSON.stringify(list));
    }

    return list;
  } catch {
    return INITIAL_CONNECTION_REQUESTS;
  }
}

export function saveAllConnectionRequests(requests: ConnectionRequest[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(CONNECTIONS_STORAGE_KEY, JSON.stringify(requests));
}

export function getConnectionStatus(
  u1: UserSession | RegisteredMover | string,
  u2: UserSession | RegisteredMover | string
): {
  status: "none" | "sent" | "received" | "connected";
  request?: ConnectionRequest;
} {
  const all = getAllConnectionRequests();
  const allMovers = getRegisteredMovers();

  const user1: UserSession | RegisteredMover =
    typeof u1 === "object"
      ? u1
      : allMovers.find((m) => m.id === u1) ||
        getCurrentUser() || { id: u1, name: u1, email: "", role: "relocator", location: "", timeline: "", budget: "", habits: [], initials: "SM" };

  const user2: UserSession | RegisteredMover =
    typeof u2 === "object"
      ? u2
      : allMovers.find((m) => m.id === u2) || { id: u2, name: u2, email: "", role: "relocator", location: "", timeline: "", budget: "", habits: [], initials: "SM" };

  const conn = all.find((c) => {
    const fromIs1 = isUserMatch(c.fromUserId, c.fromUserName, c.fromUserEmail, user1);
    const toIs2 = isUserMatch(c.toUserId, c.toUserName, c.toUserEmail, user2);
    const fromIs2 = isUserMatch(c.fromUserId, c.fromUserName, c.fromUserEmail, user2);
    const toIs1 = isUserMatch(c.toUserId, c.toUserName, c.toUserEmail, user1);

    return (fromIs1 && toIs2) || (fromIs2 && toIs1);
  });

  if (!conn) return { status: "none" };

  if (conn.status === "accepted") {
    return { status: "connected", request: conn };
  }

  if (conn.status === "pending") {
    if (isUserMatch(conn.fromUserId, conn.fromUserName, conn.fromUserEmail, user1)) {
      return { status: "sent", request: conn };
    } else {
      return { status: "received", request: conn };
    }
  }

  return { status: "none", request: conn };
}

/**
 * Send a connection request (or an enquiry about a listing when `propertyId` is given).
 * In API mode the server decides the result; errors are thrown with the server's message.
 */
export async function sendConnectionRequest(
  fromUser: UserSession,
  targetMover: Pick<RegisteredMover, "id" | "name" | "email"> &
    Partial<Pick<RegisteredMover, "initials" | "occupation" | "location" | "role">>,
  note?: string,
  propertyId?: string
): Promise<ConnectionRequest> {
  if (isApiMode()) {
    const res = await apiSendConnection(targetMover.id, note?.trim() || undefined, propertyId);
    if (!res.data) throw new Error(res.error || "Could not send the request. Please try again.");
    const created = apiConnectionToRequest(res.data);
    const others = getAllConnectionRequests().filter((c) => c.id !== created.id);
    saveAllConnectionRequests([created, ...others]);
    notifyConnectionsChanged();
    return created;
  }

  // ---- offline/localStorage demo mode ----
  const all = getAllConnectionRequests();
  const fromInitials =
    fromUser.name
      .split(" ")
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "SM";

  const newRequest: ConnectionRequest = {
    id: `req-${Date.now()}`,
    fromUserId: fromUser.id,
    fromUserName: fromUser.name,
    fromUserEmail: fromUser.email,
    fromUserInitials: fromInitials,
    fromUserOccupation: fromUser.role === "owner" ? "Property Owner" : fromUser.role === "broker" ? "Verified Broker" : (fromUser.locality || "Relocator"),
    fromUserLocation: fromUser.locality || "Old Rajinder Nagar",
    fromUserRole: fromUser.role,
    toUserId: targetMover.id,
    toUserName: targetMover.name,
    toUserEmail: targetMover.email,
    toUserInitials: targetMover.initials || "SM",
    toUserOccupation: targetMover.occupation || "Relocator",
    toUserLocation: targetMover.location || "Old Rajinder Nagar",
    toUserRole: targetMover.role,
    status: "pending",
    createdAt: new Date().toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
    note: note?.trim(),
    propertyId: propertyId ?? null,
  };

  const filtered = all.filter((c) => {
    const isSamePair =
      (isUserMatch(c.fromUserId, c.fromUserName, c.fromUserEmail, fromUser) &&
        isUserMatch(c.toUserId, c.toUserName, c.toUserEmail, targetMover as RegisteredMover)) ||
      (isUserMatch(c.fromUserId, c.fromUserName, c.fromUserEmail, targetMover as RegisteredMover) &&
        isUserMatch(c.toUserId, c.toUserName, c.toUserEmail, fromUser));
    return !isSamePair;
  });

  filtered.push(newRequest);
  saveAllConnectionRequests(filtered);
  notifyConnectionsChanged();
  return newRequest;
}

async function respondToRequest(requestId: string, apiStatus: "accepted" | "declined"): Promise<void> {
  if (isApiMode()) {
    const res = await apiRespondConnection(requestId, apiStatus);
    if (!res.data) throw new Error(res.error || "Could not update the request. Please try again.");
    const updated = apiConnectionToRequest(res.data);
    saveAllConnectionRequests(getAllConnectionRequests().map((c) => (c.id === updated.id ? updated : c)));
    notifyConnectionsChanged();
    return;
  }
  const localStatus = apiStatus === "accepted" ? "accepted" : "rejected";
  saveAllConnectionRequests(
    getAllConnectionRequests().map((c) => (c.id === requestId ? { ...c, status: localStatus } : c))
  );
  notifyConnectionsChanged();
}

/** Accept an incoming request. Once accepted, both sides can message each other. */
export function acceptConnectionRequest(requestId: string): Promise<void> {
  return respondToRequest(requestId, "accepted");
}

export function rejectConnectionRequest(requestId: string): Promise<void> {
  return respondToRequest(requestId, "declined");
}

export function getIncomingPendingRequests(userOrId: UserSession | RegisteredMover | string): ConnectionRequest[] {
  if (!userOrId) return [];
  const all = getAllConnectionRequests();
  const user = typeof userOrId === "object" ? userOrId : getCurrentUser();

  return all.filter((c) => {
    if (c.status !== "pending") return false;
    if (typeof userOrId === "string" && c.toUserId === userOrId) return true;
    if (user) {
      return isUserMatch(c.toUserId, c.toUserName, c.toUserEmail, user);
    }
    return false;
  });
}

export function getOutgoingPendingRequests(userOrId: UserSession | RegisteredMover | string): ConnectionRequest[] {
  if (!userOrId) return [];
  const all = getAllConnectionRequests();
  const user = typeof userOrId === "object" ? userOrId : getCurrentUser();

  return all.filter((c) => {
    if (c.status !== "pending") return false;
    if (typeof userOrId === "string" && c.fromUserId === userOrId) return true;
    if (user) {
      return isUserMatch(c.fromUserId, c.fromUserName, c.fromUserEmail, user);
    }
    return false;
  });
}

export function getConnectedMovers(currentUserId: string): RegisteredMover[] {
  if (!currentUserId) return [];
  const allRequests = getAllConnectionRequests();
  const allMovers = getRegisteredMovers();
  const currentUser = getCurrentUser();

  const userObj = currentUser || { id: currentUserId, name: "", email: "", role: "relocator" as const };

  const result: RegisteredMover[] = [];

  allRequests.forEach((c) => {
    if (c.status !== "accepted") return;
    const isFromMe = isUserMatch(c.fromUserId, c.fromUserName, c.fromUserEmail, userObj);
    const isToMe = isUserMatch(c.toUserId, c.toUserName, c.toUserEmail, userObj);
    if (!isFromMe && !isToMe) return;

    const partnerId = isFromMe ? c.toUserId : c.fromUserId;
    const partnerName = isFromMe ? c.toUserName : c.fromUserName;
    const partnerEmail = isFromMe ? c.toUserEmail : c.fromUserEmail;
    const partnerInitials = isFromMe ? c.toUserInitials : c.fromUserInitials;
    const partnerOcc = isFromMe ? c.toUserOccupation : c.fromUserOccupation;
    const partnerLoc = isFromMe ? c.toUserLocation : c.fromUserLocation;
    const partnerRole = (isFromMe ? c.toUserRole : c.fromUserRole) || "relocator";
    const partnerVerified = Boolean(isFromMe ? c.toUserIdentityVerified : c.fromUserIdentityVerified);

    // Check if partner exists in allMovers (by id only when using the real backend)
    const matched = allMovers.find((m) =>
      m.id === partnerId ||
      (!isApiMode() && m.email && partnerEmail && m.email.toLowerCase() === partnerEmail.toLowerCase()) ||
      (!isApiMode() && m.name && partnerName && m.name.toLowerCase() === partnerName.toLowerCase())
    );

    if (matched && !isApiMode()) {
      if (!result.some((r) => r.id === matched.id)) {
        result.push(matched);
      }
    } else {
      if (!result.some((r) => r.id === partnerId)) {
        result.push({
          id: partnerId,
          name: partnerName || "Relocator",
          email: partnerEmail || "",
          role: partnerRole,
          phone: undefined,
          location: partnerLoc || "Old Rajinder Nagar",
          timeline: partnerRole === "relocator" ? "Dec 2026" : "",
          budget: partnerRole === "relocator" ? "₹12k–18k / mo" : "",
          habits:
            partnerRole === "broker"
              ? ["Verified Broker"]
              : partnerRole === "owner"
              ? ["Direct Owner • Zero brokerage"]
              : ["Active relocator", "Compatible flatmate"],
          initials: partnerInitials || "SM",
          occupation: partnerOcc || (partnerRole === "broker" ? "Verified Broker" : partnerRole === "owner" ? "Property Owner" : "Relocator"),
          // server data is authoritative; only reuse a locally saved profile photo
          photoUrl: matched?.photoUrl,
          identityVerified: partnerVerified,
        });
      }
    }
  });

  return result;
}

// Conversation & Chat Storage
export function getConversationId(u1: string, u2: string): string {
  return [u1, u2].sort().join("_");
}

export function getAllChatMessages(): ChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(MESSAGES_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as ChatMessage[];
  } catch {
    return [];
  }
}

export function getConversationMessages(u1: string, u2: string): ChatMessage[] {
  const convId = getConversationId(u1, u2);
  const all = getAllChatMessages();
  return all.filter((m) => m.conversationId === convId);
}

export function sendChatMessage(
  senderId: string,
  senderName: string,
  receiverId: string,
  text: string
): ChatMessage {
  const convId = getConversationId(senderId, receiverId);
  const all = getAllChatMessages();

  const newMsg: ChatMessage = {
    id: `msg-${Date.now()}`,
    conversationId: convId,
    senderId,
    senderName,
    receiverId,
    text: text.trim(),
    timestamp: new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };

  all.push(newMsg);
  if (typeof window !== "undefined") {
    localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(all));
  }
  return newMsg;
}

export async function syncMessagesFromApi(partnerId: string): Promise<ChatMessage[]> {
  const currentUser = getCurrentUser();
  const currentUserId = currentUser?.id || "";
  const convId = currentUserId ? getConversationId(currentUserId, partnerId) : "";

  if (isApiMode()) {
    try {
      const res = await apiGetMessages(partnerId);
      if (res.data) {
        const mapped: ChatMessage[] = res.data.map((m) => {
          const iso = m.created_at.endsWith("Z") || m.created_at.includes("+")
            ? m.created_at
            : `${m.created_at}Z`;
          const dateObj = new Date(iso);
          const formattedTime = !isNaN(dateObj.getTime())
            ? dateObj.toLocaleTimeString("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
              })
            : new Date().toLocaleTimeString("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
              });

          return {
            id: m.id,
            conversationId: convId,
            senderId: m.sender_id,
            senderName: m.sender_name,
            receiverId: m.receiver_id,
            text: m.content,
            timestamp: formattedTime,
          };
        });

        if (typeof window !== "undefined") {
          const all = getAllChatMessages().filter((m) => m.conversationId !== convId);
          all.push(...mapped);
          localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(all));
        }
        return mapped;
      }
    } catch {
      // fallback to local messages
    }
  }

  return currentUserId ? getConversationMessages(currentUserId, partnerId) : [];
}

export async function sendChatMessageAsync(
  senderId: string,
  senderName: string,
  receiverId: string,
  text: string
): Promise<ChatMessage> {
  if (isApiMode()) {
    const res = await apiSendMessage(receiverId, text);
    if (res.error) {
      throw new Error(res.error);
    }
    if (res.data) {
      const convId = getConversationId(senderId, receiverId);
      const iso = res.data.created_at.endsWith("Z") || res.data.created_at.includes("+")
        ? res.data.created_at
        : `${res.data.created_at}Z`;
      const dateObj = new Date(iso);
      const formattedTime = !isNaN(dateObj.getTime())
        ? dateObj.toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          })
        : new Date().toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          });

      const newMsg: ChatMessage = {
        id: res.data.id,
        conversationId: convId,
        senderId: res.data.sender_id,
        senderName: res.data.sender_name || senderName,
        receiverId: res.data.receiver_id,
        text: res.data.content,
        timestamp: formattedTime,
      };

      const all = getAllChatMessages();
      all.push(newMsg);
      if (typeof window !== "undefined") {
        localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(all));
      }
      return newMsg;
    }
  }

  return sendChatMessage(senderId, senderName, receiverId, text);
}
