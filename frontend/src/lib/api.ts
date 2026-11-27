/**
 * SettleMate API Client
 * Seamless dual-mode: interacts with FastAPI backend when NEXT_PUBLIC_USE_API=true.
 * 
 * Token Storage Note:
 * Tokens are held in memory with localStorage persistence for client navigation.
 * In a hardened production architecture, httpOnly cookies set directly by the
 * backend Set-Cookie header are recommended for XSS mitigation.
 */

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

export function isApiMode(): boolean {
  if (typeof window === "undefined") return false;
  return process.env.NEXT_PUBLIC_USE_API === "true";
}

let inMemoryToken: string | null = null;
const TOKEN_KEY = "settlemate_access_token";

function parseJwtPayload(token: string): any {
  try {
    const base64Url = token.split(".")[1];
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  const stored = localStorage.getItem(TOKEN_KEY);
  if (!stored) return null;

  // Verify the stored token actually matches the currently logged in session
  try {
    const rawUser = localStorage.getItem("settlemate_user_session");
    if (rawUser) {
      const user = JSON.parse(rawUser);
      const payload = parseJwtPayload(stored);
      if (payload && user && user.email) {
        const payloadEmail = (payload.email || "").toLowerCase();
        const userEmail = (user.email || "").toLowerCase();
        if (payloadEmail && userEmail && payloadEmail !== userEmail) {
          // Token is for a different user - invalidate
          localStorage.removeItem(TOKEN_KEY);
          inMemoryToken = null;
          return null;
        }
      }
    }
  } catch {
    // ignore
  }

  return stored;
}

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
  if (typeof window === "undefined") return;
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

/**
 * Returns true if the JWT is present and not past its `exp` claim.
 */
export function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  const payload = parseJwtPayload(token);
  if (!payload) return false;
  if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) return false;
  return true;
}

/**
 * Clears the stored session + token. Called when the backend rejects our token
 * so the user is sent back to the login page instead of seeing broken data.
 */
function clearSessionAndRedirect(): void {
  if (typeof window === "undefined") return;
  setAuthToken(null);
  localStorage.removeItem("settlemate_user_session");
  if (!window.location.pathname.startsWith("/login")) {
    window.location.href = "/login?expired=1";
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ data: T | null; error: string | null; status: number }> {
  const url = `${API_BASE_URL}${endpoint}`;
  const token = getAuthToken();

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers,
    });

    // Token missing/expired/invalid on a protected endpoint -> force a fresh login.
    if (res.status === 401 && !endpoint.startsWith("/auth/")) {
      clearSessionAndRedirect();
    }

    if (!res.ok) {
      let errorMsg = `Request failed (${res.status})`;
      try {
        const errorJson = await res.json();
        const detail = errorJson.detail ?? errorJson.message;
        if (typeof detail === "string") {
          errorMsg = detail;
        } else if (Array.isArray(detail)) {
          errorMsg = detail.map((d: any) => d?.msg || String(d)).join("; ");
        }
      } catch {
        // fallback to status text
      }
      return { data: null, error: errorMsg, status: res.status };
    }

    if (res.status === 204) {
      return { data: null, error: null, status: res.status };
    }
    const data = (await res.json()) as T;
    return { data, error: null, status: res.status };
  } catch {
    // fetch() only throws on network failure (server down, CORS, wrong URL)
    return {
      data: null,
      error: `Cannot reach the SettleMate server at ${API_BASE_URL}. Make sure the backend is running.`,
      status: 0,
    };
  }
}

// Auth API
export async function apiLogin(email: string, password: string) {
  return apiRequest<{
    access_token: string;
    token_type: string;
    user: {
      id: string;
      email: string;
      name: string;
      role: string;
      phone?: string;
      provider_profile?: ProviderProfile | null;
      created_at: string;
    };
  }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function apiSignup(payload: {
  email: string;
  password: string;
  name: string;
  role?: string;
  phone?: string;
}) {
  return apiRequest<{
    access_token: string;
    token_type: string;
    user: {
      id: string;
      email: string;
      name: string;
      role: string;
      phone?: string;
      provider_profile?: ProviderProfile | null;
      created_at: string;
    };
  }>("/auth/signup", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function apiGetMe() {
  return apiRequest<{
    id: string;
    email: string;
    name: string;
    role: string;
    phone?: string;
    provider_profile?: ProviderProfile | null;
    identity_status?: string;
    created_at: string;
  }>("/auth/me");
}

// Move Preferences API
export async function apiGetMovePreferences() {
  return apiRequest<{
    id: string;
    user_id: string;
    city: string;
    corridor: string;
    budget_min: number;
    budget_max: number;
    move_in_month: string;
    habits: Record<string, any>;
  }>("/me/move-preferences");
}

export async function apiUpdateMovePreferences(payload: {
  city?: string;
  corridor: string;
  budget_min?: number;
  budget_max?: number;
  move_in_month?: string;
  habits?: Record<string, any>;
}) {
  return apiRequest("/me/move-preferences", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

// Detailed Profile API
export async function apiGetProfile() {
  return apiRequest<{
    id: string;
    user_id: string;
    bio?: string;
    occupation?: string;
    age?: number;
    gender?: string;
    reason?: string;
    roommate_preferences: Record<string, any>;
    housing_preferences: Record<string, any>;
    amenities: Record<string, any>;
  }>("/me/profile");
}

export async function apiUpdateProfile(payload: {
  bio?: string;
  occupation?: string;
  age?: number;
  gender?: string;
  reason?: string;
  roommate_preferences?: Record<string, any>;
  housing_preferences?: Record<string, any>;
  amenities?: Record<string, any>;
}) {
  return apiRequest("/me/profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

// Matches API
export interface ApiMatch {
  id: string;
  name: string;
  email: string;
  initials: string;
  age?: number;
  occupation?: string;
  location: string;
  timeline: string;
  budget: string;
  habits: string[];
  match_percentage: number;
  match_reasons: string[];
  bio?: string;
  phone?: string;
  connection_status?: string | null;
  connection_id?: string | null;
  identity_verified?: boolean;
}

export async function apiGetMatches() {
  return apiRequest<ApiMatch[]>("/matches");
}

// Connections API
export interface ApiConnection {
  id: string;
  from_user_id: string;
  from_user_name: string;
  from_user_email?: string;
  from_user_initials: string;
  from_user_occupation?: string;
  from_user_location?: string;
  from_user_phone?: string;
  to_user_id: string;
  to_user_name: string;
  to_user_email?: string;
  to_user_initials: string;
  to_user_occupation?: string;
  to_user_location?: string;
  to_user_phone?: string;
  from_user_role?: string;
  to_user_role?: string;
  from_user_identity_verified?: boolean;
  to_user_identity_verified?: boolean;
  property_id?: string | null;
  property_title?: string | null;
  status: string;
  note?: string;
  created_at: string;
}

export async function apiGetConnections() {
  return apiRequest<ApiConnection[]>("/connections");
}

export async function apiSendConnection(toUserId: string, note?: string, propertyId?: string) {
  return apiRequest<ApiConnection>("/connections", {
    method: "POST",
    body: JSON.stringify({ to_user_id: toUserId, note, property_id: propertyId }),
  });
}

export async function apiRespondConnection(connectionId: string, status: "accepted" | "declined") {
  return apiRequest<ApiConnection>(`/connections/${connectionId}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

// Messages API
export interface ApiMessage {
  id: string;
  sender_id: string;
  sender_name: string;
  receiver_id: string;
  content: string;
  created_at: string;
}

export async function apiGetMessages(userId: string) {
  return apiRequest<ApiMessage[]>(`/messages/${userId}`);
}

export async function apiSendMessage(receiverId: string, content: string) {
  return apiRequest<ApiMessage>("/messages", {
    method: "POST",
    body: JSON.stringify({ receiver_id: receiverId, content }),
  });
}

// Properties API
export interface ApiProperty {
  id: string;
  owner_id: string;
  title: string;
  property_type: string;
  price_per_month: number;
  deposit: number;
  location: string;
  city: string;
  amenities: string[];
  available_date: string;
  owner_name: string;
  owner_type: string;
  description?: string;
  image_src?: string;
  roommates_needed: number;
  status: "Active" | "Occupied";
  furnishing?: string | null;
  preferred_tenant?: string | null;
  food_policy?: string | null;
  lease_term?: string | null;
  photos: string[];
  enquiries_count: number;
  verification_status?: string;
  moderation_status?: string;
  verification?: PublicVerification | null;
  created_at: string;
}

/** What relocators may see about a listing's checks: only checks that actually passed. */
export interface PublicVerification {
  status: "approved" | "not_fully_reviewed";
  labels: string[];
  checks: { type: string; label: string; completed: boolean; explanation: string }[];
}

export interface ApiPropertyInput {
  title: string;
  property_type?: string;
  price_per_month: number;
  deposit?: number;
  location: string;
  city?: string;
  amenities?: string[];
  available_date?: string;
  description?: string;
  roommates_needed?: number;
  status?: "Active" | "Occupied";
  furnishing?: string;
  preferred_tenant?: string;
  food_policy?: string;
  lease_term?: string;
  photos?: string[];
}

export interface ProviderProfile {
  agencyName?: string;
  reraNumber?: string;
  phone?: string;
  corridors?: string[];
  inventorySize?: string;
  visitHours?: string;
  [key: string]: unknown;
}

export async function apiGetMyProperties() {
  return apiRequest<ApiProperty[]>("/properties/mine");
}

export async function apiCreateProperty(payload: ApiPropertyInput) {
  return apiRequest<ApiProperty>("/properties", { method: "POST", body: JSON.stringify(payload) });
}

export async function apiUpdateProperty(id: string, payload: Partial<ApiPropertyInput>) {
  return apiRequest<ApiProperty>(`/properties/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function apiDeleteProperty(id: string) {
  return apiRequest<null>(`/properties/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function apiUpdateProviderProfile(profile: ProviderProfile) {
  return apiRequest<{
    id: string;
    email: string;
    name: string;
    role: string;
    phone?: string;
    provider_profile?: ProviderProfile | null;
  }>("/me/provider-profile", { method: "PUT", body: JSON.stringify(profile) });
}

export async function apiGetProperties(corridor?: string) {
  const query = corridor ? `?corridor=${encodeURIComponent(corridor)}` : "";
  return apiRequest<ApiProperty[]>(`/properties${query}`);
}

// ---------------------------------------------------------------------------
// Verification (applicant side)
// ---------------------------------------------------------------------------
export interface VerificationDoc {
  id: string;
  doc_type: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  round: number;
  review_status: "pending" | "accepted" | "rejected";
  reviewer_note?: string | null;
  uploaded_at: string;
}

export interface VerificationCheckSummary {
  check_type: string;
  label: string;
  result: "not_started" | "passed" | "failed" | "not_applicable";
  required: boolean;
}

export interface VerificationRequestData {
  id: string;
  kind: "identity" | "property";
  property_id?: string | null;
  property_title?: string | null;
  applicant_role: string;
  status: string;
  round: number;
  declared_full_name?: string | null;
  declared_owner_name?: string | null;
  declared_address?: string | null;
  relationship_to_property?: string | null;
  applicant_notes?: string | null;
  submitted_at?: string | null;
  decided_at?: string | null;
  decision_reason?: string | null;
  info_requested?: string | null;
  can_edit: boolean;
  documents: VerificationDoc[];
  checks: VerificationCheckSummary[];
  allowed_doc_types: string[];
}

export interface VerificationOverview {
  identity_status: string;
  identity?: VerificationRequestData | null;
  properties: {
    property_id: string;
    title: string;
    location: string;
    verification_status: string;
    moderation_status: string;
    request_id?: string | null;
  }[];
}

export const apiVerificationOverview = () => apiRequest<VerificationOverview>("/verification/me");
export const apiStartIdentityVerification = () =>
  apiRequest<VerificationRequestData>("/verification/identity", { method: "POST" });
export const apiStartPropertyVerification = (propertyId: string) =>
  apiRequest<VerificationRequestData>(`/verification/properties/${encodeURIComponent(propertyId)}`, { method: "POST" });
export const apiUpdateVerificationDeclarations = (id: string, body: Record<string, string | null>) =>
  apiRequest<VerificationRequestData>(`/verification/requests/${id}`, { method: "PUT", body: JSON.stringify(body) });
export const apiUploadVerificationDocument = (id: string, doc_type: string, filename: string, content_base64: string) =>
  apiRequest<VerificationRequestData>(`/verification/requests/${id}/documents`, {
    method: "POST",
    body: JSON.stringify({ doc_type, filename, content_base64 }),
  });
export const apiDeleteVerificationDocument = (id: string, docId: string) =>
  apiRequest<VerificationRequestData>(`/verification/requests/${id}/documents/${docId}`, { method: "DELETE" });
export const apiSubmitVerification = (id: string) =>
  apiRequest<VerificationRequestData>(`/verification/requests/${id}/submit`, { method: "POST" });

/**
 * Fetch a private document with the auth header and return a temporary blob URL.
 * Documents are never reachable by a plain URL, so <img src> / links can't be used directly.
 */
export async function fetchPrivateDocument(path: string): Promise<{ url: string; type: string } | { error: string }> {
  const token = getAuthToken();
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
    });
    if (!res.ok) return { error: res.status === 404 ? "Document not found." : `Could not open document (${res.status}).` };
    const blob = await res.blob();
    return { url: URL.createObjectURL(blob), type: blob.type };
  } catch {
    return { error: "Cannot reach the server." };
  }
}

/** Read a File as base64 (without the data: prefix) for upload. */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] || "");
    reader.readAsDataURL(file);
  });
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------
export const apiCreateReport = (body: {
  target_type: "property" | "user" | "review" | "review_response";
  target_id: string;
  category: string;
  details?: string;
}) => apiRequest<{ id: string; status: string; message: string }>("/reports", { method: "POST", body: JSON.stringify(body) });

// ---------------------------------------------------------------------------
// Admin (every endpoint is admin-only on the backend)
// ---------------------------------------------------------------------------
export const adminGet = <T,>(path: string) => apiRequest<T>(`/admin${path}`);
export const adminPost = <T,>(path: string, body: unknown = {}) =>
  apiRequest<T>(`/admin${path}`, { method: "POST", body: JSON.stringify(body) });
export const adminPut = <T,>(path: string, body: unknown) =>
  apiRequest<T>(`/admin${path}`, { method: "PUT", body: JSON.stringify(body) });
