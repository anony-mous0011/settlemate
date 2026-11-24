"use client";

import {
  isApiMode,
  apiLogin,
  apiSignup,
  setAuthToken,
  getAuthToken,
  isTokenValid,
  apiUpdateProfile,
  apiUpdateMovePreferences,
  ProviderProfile,
} from "./api";

export type UserRole = "relocator" | "owner" | "broker" | "admin";

export interface UserSession {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  locality?: string;
  /** Owner/broker business details saved on the backend during onboarding */
  providerProfile?: ProviderProfile | null;
  /** unverified | submitted | verified | rejected */
  identityStatus?: string;
}

const STORAGE_KEY = "settlemate_user_session";
const PREFS_STORAGE_KEY = "settlemate_move_preferences";
const REGISTERED_MOVERS_KEY = "settlemate_registered_movers";
const DETAILED_PROFILE_KEY = "settlemate_detailed_profile";

export interface DetailedUserProfile {
  age?: number;
  gender?: string;
  occupation?: string;
  photoUrl?: string;
  bio?: string;
  movingReason?: string;
  hometown?: string;
  languages?: string[];
  // Section 04: Daily habits
  studyWorkHours?: string; // Early / Daytime / Night / Mixed
  smoking?: string; // Never / Occasionally / Regularly
  drinking?: string; // Never / Occasionally / Socially
  pets?: string; // No pets / Have a pet / Okay with pets
  noiseLevel?: string; // Needs silence / Moderate / Easygoing
  cooking?: string; // Daily / Sometimes / Order in
  // Section 05: Your ideal roommate
  roommateGenderPref?: string; // Same gender only / Open to any / No preference
  roommateType?: string; // background
  roommateVibe?: string; // personality
  roommateAgeRange?: string; // 18-25 / 25-35 / No preference
  smokingDrinkingTolerance?: string; // OK / Prefer not / Strictly no
  roommateNotes?: string; // Anything else we should know?
  // Section 06: Your ideal home
  houseFormat?: string; // housing format
  leaseLength?: string; // 3 months / 6 months / 11+ months
  amenities?: string[];
  amenitiesComfort?: string[];
  amenitiesUtilities?: string[];
  amenitiesSafety?: string[];
  // Legacy backward compatibility
  roommatePreference?: string;
  housePreference?: string;
  isComplete: boolean;
}

export function getUserDetailedProfile(userId?: string): DetailedUserProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const key = userId ? `${DETAILED_PROFILE_KEY}_${userId}` : DETAILED_PROFILE_KEY;
    let raw = localStorage.getItem(key);
    if (!raw && userId) {
      // Check fallback generic key
      raw = localStorage.getItem(DETAILED_PROFILE_KEY);
    }
    if (raw) {
      const parsed = JSON.parse(raw) as DetailedUserProfile;
      // If photoUrl is missing in detailed profile, check registered movers store
      if (!parsed.photoUrl && userId) {
        const movers = getRegisteredMovers();
        const m = movers.find((item) => item.id === userId || (item.email && userId.includes(item.email)));
        if (m?.photoUrl) {
          parsed.photoUrl = m.photoUrl;
        }
      }
      return parsed;
    }
    // If no detailed profile yet, check registered movers for photoUrl
    if (userId) {
      const movers = getRegisteredMovers();
      const m = movers.find((item) => item.id === userId || (item.email && userId.includes(item.email)));
      if (m?.photoUrl) {
        return {
          photoUrl: m.photoUrl,
          isComplete: false,
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function saveUserDetailedProfile(profile: DetailedUserProfile, userId?: string): void {
  if (typeof window === "undefined") return;
  const key = userId ? `${DETAILED_PROFILE_KEY}_${userId}` : DETAILED_PROFILE_KEY;
  localStorage.setItem(key, JSON.stringify(profile));
  localStorage.setItem(DETAILED_PROFILE_KEY, JSON.stringify(profile));

  // Notify listeners (like topbar avatar) that profile/photo has been updated
  try {
    window.dispatchEvent(new CustomEvent("settlemate_profile_updated", {
      detail: { userId, photoUrl: profile.photoUrl }
    }));
  } catch {
    // ignore
  }

  // Update current user's profile in registered movers store
  const currentUser = getCurrentUser();
  if (currentUser) {
    const initials = currentUser.name
      .split(" ")
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();

    const prefs = getMovePreferences();

    // Build representative habit tags from detailed habits or move preferences
    const habitTags: string[] = [];
    if (profile.studyWorkHours) habitTags.push(`${profile.studyWorkHours} rhythm`);
    if (profile.cooking) habitTags.push(`${profile.cooking} cooking`);
    if (profile.smoking === "Never") habitTags.push("Non-smoker");
    else if (profile.smoking) habitTags.push(`Smoking: ${profile.smoking}`);
    if (profile.noiseLevel) habitTags.push(profile.noiseLevel);

    if (habitTags.length === 0) {
      if (prefs?.foodPreference) habitTags.push(prefs.foodPreference);
      if (prefs?.schedulePreference) habitTags.push(prefs.schedulePreference);
      if (prefs?.cleanlinessPreference) habitTags.push(prefs.cleanlinessPreference);
    }

    saveRegisteredMover({
      id: currentUser.id,
      name: currentUser.name,
      email: currentUser.email,
      role: currentUser.role,
      phone: currentUser.phone,
      location: prefs?.locality || "Old Rajinder Nagar",
      timeline: prefs?.moveInMonth || "Dec 2026",
      budget: prefs?.budgetRange || "₹12k–18k / mo",
      habits: habitTags.slice(0, 3),
      initials: initials || "SM",
      age: profile.age || 22,
      occupation: profile.occupation || "Active Relocator",
      photoUrl: profile.photoUrl,
    });

    if (isApiMode()) {
      apiUpdateProfile({
        bio: profile.bio,
        occupation: profile.occupation,
        age: profile.age,
        gender: profile.gender,
        reason: profile.movingReason,
        roommate_preferences: {
          roommateGenderPref: profile.roommateGenderPref,
          roommateType: profile.roommateType,
          roommateVibe: profile.roommateVibe,
          roommateAgeRange: profile.roommateAgeRange,
          smokingDrinkingTolerance: profile.smokingDrinkingTolerance,
          roommateNotes: profile.roommateNotes,
        },
        housing_preferences: {
          houseFormat: profile.houseFormat,
          leaseLength: profile.leaseLength,
        },
        amenities: {
          comfort: profile.amenitiesComfort || [],
          utilities: profile.amenitiesUtilities || [],
          safety: profile.amenitiesSafety || [],
        },
      }).catch(console.error);
    }
  }
}

export interface RegisteredMover {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  age?: number;
  occupation?: string;
  location: string;
  timeline: string;
  budget: string;
  habits: string[];
  initials: string;
  photoUrl?: string;
  /** Identity checked by a SettleMate reviewer (from the backend) */
  identityVerified?: boolean;
}

export const INITIAL_REAL_MOVERS: RegisteredMover[] = [
  {
    id: "usr-kajal",
    name: "Kajal Jha",
    email: "jhakajal2004@gmail.com",
    role: "relocator",
    age: 21,
    occupation: "UPSC & Higher Studies Aspirant",
    location: "Old Rajinder Nagar",
    timeline: "Dec 2026",
    budget: "₹12k–18k / mo",
    habits: ["Vegetarian kitchen", "Early riser", "Quiet & studious"],
    initials: "KJ",
  },
  {
    id: "usr-kartik",
    name: "Kartik Sharma",
    email: "kartik2004@gmail.com",
    role: "relocator",
    age: 23,
    occupation: "Software Engineer & Relocator",
    location: "Old Rajinder Nagar",
    timeline: "Dec 2026",
    budget: "₹12k–18k / mo",
    habits: ["Flexible kitchen", "Regular daytime", "Shared weekly cleaning"],
    initials: "KS",
  },
  {
    id: "usr-sakshi",
    name: "Sakshi Jha",
    email: "sakshi.jha@example.com",
    role: "relocator",
    age: 20,
    occupation: "UPSC & Civil Services Aspirant",
    location: "Old Rajinder Nagar",
    timeline: "Dec 2026",
    budget: "₹12k–18k / mo",
    habits: ["Vegetarian kitchen", "Early riser", "Quiet & studious"],
    initials: "SJ",
  },
];

export function getRegisteredMovers(): RegisteredMover[] {
  if (typeof window === "undefined") return INITIAL_REAL_MOVERS;
  try {
    const raw = localStorage.getItem(REGISTERED_MOVERS_KEY);
    let list: RegisteredMover[] = [];
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          list = parsed.filter(
            (m) =>
              m &&
              !m.name?.includes("Arjun") &&
              !m.name?.includes("Neha") &&
              !m.email?.includes("tester_")
          );
        }
      } catch {
        list = [];
      }
    }

    // Always ensure INITIAL_REAL_MOVERS (Kajal, Kartik, Sakshi) are present
    let hasChanged = false;
    INITIAL_REAL_MOVERS.forEach((initialMover) => {
      const existingIdx = list.findIndex(
        (m) =>
          (m.email && initialMover.email && m.email.toLowerCase() === initialMover.email.toLowerCase()) ||
          (m.name && initialMover.name && m.name.toLowerCase() === initialMover.name.toLowerCase()) ||
          m.id === initialMover.id
      );
      if (existingIdx === -1) {
        list.push(initialMover);
        hasChanged = true;
      }
    });

    if (hasChanged || !raw) {
      localStorage.setItem(REGISTERED_MOVERS_KEY, JSON.stringify(list));
    }
    return list;
  } catch {
    return INITIAL_REAL_MOVERS;
  }
}

export function saveRegisteredMover(mover: RegisteredMover): void {
  if (typeof window === "undefined") return;
  const current = getRegisteredMovers();
  const existingIndex = current.findIndex(
    (m) => m.email.toLowerCase() === mover.email.toLowerCase() || m.id === mover.id
  );
  if (existingIndex >= 0) {
    current[existingIndex] = { ...current[existingIndex], ...mover };
  } else {
    current.push(mover);
  }
  localStorage.setItem(REGISTERED_MOVERS_KEY, JSON.stringify(current));
}

export interface MovePreferences {
  city: string;
  locality: string;
  budgetRange: string;
  moveInMonth: string;
  foodPreference: string;
  schedulePreference: string;
  cleanlinessPreference: string;
  guestPreference?: string;
}

export function getMovePreferences(): MovePreferences | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as MovePreferences;
  } catch {
    return null;
  }
}

export function saveMovePreferences(prefs: MovePreferences): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));

  // Update current user's entry in registered movers list with their real preferences
  const currentUser = getCurrentUser();
  if (currentUser) {
    const initials = currentUser.name
      .split(" ")
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();

    saveRegisteredMover({
      id: currentUser.id,
      name: currentUser.name,
      email: currentUser.email,
      role: currentUser.role,
      phone: currentUser.phone,
      location: prefs.locality,
      timeline: prefs.moveInMonth,
      budget: prefs.budgetRange,
      habits: [prefs.foodPreference, prefs.schedulePreference, prefs.cleanlinessPreference],
      initials: initials || "SM",
      age: 22,
      occupation: "Active Relocator",
    });

    if (isApiMode()) {
      let bmin = 12000;
      let bmax = 18000;
      if (prefs.budgetRange) {
        const nums = prefs.budgetRange.replace(/[^0-9–-]/g, "").split(/[–-]/).map((n) => parseInt(n, 10));
        if (nums[0]) bmin = nums[0] < 100 ? nums[0] * 1000 : nums[0];
        if (nums[1]) bmax = nums[1] < 100 ? nums[1] * 1000 : nums[1];
      }
      apiUpdateMovePreferences({
        city: prefs.city || "Delhi NCR",
        corridor: prefs.locality || "Old Rajinder Nagar",
        budget_min: bmin,
        budget_max: bmax,
        move_in_month: prefs.moveInMonth || "Dec 2026",
        habits: {
          food: prefs.foodPreference,
          schedule: prefs.schedulePreference,
          cleanliness: prefs.cleanlinessPreference,
        },
      }).catch(console.error);
    }
  }
}

export const DEFAULT_USERS: Record<Exclude<UserRole, "admin">, UserSession> = {
  relocator: {
    id: "usr-sakshi",
    name: "Sakshi Jha",
    email: "sakshi.jha@example.com",
    role: "relocator",
    phone: "+91 98765 43210",
    locality: "Old Rajinder Nagar, Delhi",
  },
  owner: {
    id: "own-01",
    name: "Rajesh Sharma",
    email: "rajesh.k@example.com",
    role: "owner",
    phone: "+91 98230 11223",
    locality: "Old Rajinder Nagar & Karol Bagh, Delhi",
  },
  broker: {
    id: "brk-01",
    name: "Vikram Mehta",
    email: "vikram.m@settlemate.in",
    role: "broker",
    phone: "+91 99887 76655",
    locality: "Gurugram & South Delhi Properties",
  },
};

export function getDashboardUrl(role?: UserRole): string {
  if (role === "admin") {
    return "/admin/dashboard";
  }
  if (role === "broker") {
    return "/broker/dashboard";
  }
  if (role === "owner") {
    return "/owner/dashboard";
  }
  return "/dashboard";
}

export function getCurrentUser(): UserSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const user = JSON.parse(raw) as UserSession;
    if (!user || !user.id || !user.email) return null;
    // In API mode a session is only valid together with a live JWT for the same user.
    if (isApiMode() && !isTokenValid(getAuthToken())) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return user;
  } catch {
    return null;
  }
}

export function setCurrentUser(user: UserSession): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
}

export function logout(): void {
  if (typeof window === "undefined") return;
  setAuthToken(null);
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * Authentication helper ready for backend FastAPI integration:
 * POST /api/v1/auth/login or fallback client storage.
 */
export interface AuthResult {
  success: boolean;
  user: UserSession | null;
  redirectUrl: string;
  error?: string;
}

const VALID_ROLES: UserRole[] = ["relocator", "owner", "broker", "admin"];

/** A broker has finished onboarding once their business profile is saved. */
export function isBrokerOnboarded(user: UserSession): boolean {
  if (user.providerProfile && Object.keys(user.providerProfile).length > 0) return true;
  // Offline/localStorage mode fallback
  if (typeof window === "undefined" || isApiMode()) return false;
  return Boolean(localStorage.getItem(`settlemate_broker_profile_${user.id}`));
}

/** Keep the cached session in sync after the profile is saved on the server. */
export function updateSessionProviderProfile(profile: ProviderProfile | null): void {
  const current = getCurrentUser();
  if (!current) return;
  setCurrentUser({ ...current, providerProfile: profile });
}

/** Where a freshly authenticated user should land. */
export function getPostLoginUrl(user: UserSession): string {
  if (user.role === "broker" && !isBrokerOnboarded(user)) {
    return "/broker/onboarding";
  }
  return getDashboardUrl(user.role);
}

function storeApiSession(
  token: string,
  apiU: {
    id: string;
    name: string;
    email: string;
    role: string;
    phone?: string;
    provider_profile?: ProviderProfile | null;
    identity_status?: string;
  }
): UserSession {
  setAuthToken(token);
  const role = VALID_ROLES.includes(apiU.role as UserRole) ? (apiU.role as UserRole) : "relocator";
  const userSession: UserSession = {
    id: apiU.id,
    name: apiU.name,
    email: apiU.email,
    role,
    phone: apiU.phone,
    locality: "Old Rajinder Nagar",
    providerProfile: apiU.provider_profile ?? null,
    identityStatus: apiU.identity_status,
  };
  setCurrentUser(userSession);
  return userSession;
}

export async function loginUser(
  email: string,
  password: string,
  preferredRole?: UserRole
): Promise<AuthResult> {
  if (isApiMode()) {
    // Never reuse a previous user's token/session for a new login.
    logout();
    const res = await apiLogin(email.trim(), password);
    if (!res.data || res.error) {
      return {
        success: false,
        user: null,
        redirectUrl: "",
        error: res.error || "Invalid email or password",
      };
    }
    const userSession = storeApiSession(res.data.access_token, res.data.user);
    return {
      success: true,
      user: userSession,
      redirectUrl: getPostLoginUrl(userSession),
    };
  }

  const cleanEmail = email.trim().toLowerCase();

  let role: UserRole = preferredRole || "relocator";
  if (!preferredRole) {
    if (cleanEmail.includes("owner") || cleanEmail.includes("rajesh")) {
      role = "owner";
    } else if (cleanEmail.includes("broker") || cleanEmail.includes("vikram")) {
      role = "broker";
    }
  }

  let user: UserSession;
  if (role === "owner") {
    user = DEFAULT_USERS.owner;
  } else if (role === "broker") {
    user = DEFAULT_USERS.broker;
  } else {
    // Relocator perspective matching
    const allMovers = getRegisteredMovers();
    const matchedMover = allMovers.find(
      (m) =>
        (m.email && m.email.toLowerCase() === cleanEmail) ||
        (cleanEmail.includes("kajal") && m.name.toLowerCase().includes("kajal")) ||
        (cleanEmail.includes("kartik") && m.name.toLowerCase().includes("kartik")) ||
        (cleanEmail.includes("sakshi") && m.name.toLowerCase().includes("sakshi"))
    );

    if (matchedMover) {
      user = {
        id: matchedMover.id,
        name: matchedMover.name,
        email: matchedMover.email,
        role: "relocator",
        phone: matchedMover.phone || "+91 98765 43210",
        locality: matchedMover.location,
      };
    } else {
      let detectedName = "Relocator";
      if (cleanEmail.includes("kartik")) detectedName = "Kartik Sharma";
      else if (cleanEmail.includes("kajal")) detectedName = "Kajal Jha";
      else if (cleanEmail.includes("sakshi")) detectedName = "Sakshi Jha";
      else if (email.includes("@")) {
        const part = email.split("@")[0].replace(/[._-]/g, " ");
        detectedName = part.charAt(0).toUpperCase() + part.slice(1);
      }

      user = {
        id: `usr-${Date.now()}`,
        name: detectedName,
        email: email.trim() || "user@example.com",
        role: "relocator",
        phone: "+91 98765 43210",
        locality: "Old Rajinder Nagar, Delhi",
      };

      saveRegisteredMover({
        id: user.id,
        name: user.name,
        email: user.email,
        role: "relocator",
        phone: user.phone,
        location: "Old Rajinder Nagar",
        timeline: "Dec 2026",
        budget: "₹12k–18k / mo",
        habits: ["Vegetarian kitchen", "Early riser", "Quiet & studious"],
        initials: user.name
          .split(" ")
          .map((p) => p[0])
          .join("")
          .slice(0, 2)
          .toUpperCase() || "SM",
        age: 22,
        occupation: "Active Relocator",
      });
    }
  }

  setCurrentUser(user);
  return {
    success: true,
    user,
    redirectUrl: getDashboardUrl(role),
  };
}

/**
 * Signup helper ready for backend FastAPI integration:
 * POST /api/v1/auth/register or fallback client storage.
 */
export async function registerUser(payload: {
  name: string;
  email: string;
  password?: string;
  role: UserRole;
  phone?: string;
}): Promise<AuthResult> {
  if (isApiMode()) {
    if (!payload.password) {
      return { success: false, user: null, redirectUrl: "", error: "Please choose a password." };
    }
    logout();
    const res = await apiSignup({
      name: payload.name.trim(),
      email: payload.email.trim(),
      password: payload.password,
      role: payload.role,
      phone: payload.phone?.trim() || undefined,
    });
    if (!res.data || res.error) {
      return {
        success: false,
        user: null,
        redirectUrl: "",
        error: res.error || "Could not create your account. Please try again.",
      };
    }
    const userSession = storeApiSession(res.data.access_token, res.data.user);
    return {
      success: true,
      user: userSession,
      redirectUrl: getPostLoginUrl(userSession),
    };
  }

  const user: UserSession = {
    id: `usr-${Date.now()}`,
    name: payload.name.trim() || DEFAULT_USERS[payload.role === "admin" ? "relocator" : payload.role].name,
    email: payload.email.trim() || DEFAULT_USERS[payload.role === "admin" ? "relocator" : payload.role].email,
    role: payload.role,
    phone: payload.phone?.trim(),
    locality: "Delhi NCR",
  };

  setCurrentUser(user);

  if (payload.role === "relocator") {
    const initials = user.name
      .split(" ")
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();

    saveRegisteredMover({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      location: "Old Rajinder Nagar",
      timeline: "Dec 2026",
      budget: "₹12k–18k / mo",
      habits: ["Active relocator", "Profile created"],
      initials: initials || "SM",
      age: 23,
      occupation: "Relocator",
    });
  }

  return {
    success: true,
    user,
    redirectUrl: getDashboardUrl(payload.role),
  };
}
