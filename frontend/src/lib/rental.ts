"use client";

import { API_BASE_URL, apiRequest } from "./api";

export type SubjectType = "property" | "locality" | "owner" | "broker";

export interface TenancyParty {
  id: string;
  name: string;
  confirmed?: boolean;
  role?: string;
}

export interface ReviewEligibility {
  can_review: boolean;
  reason: string | null;
  subjects: { subject_type: SubjectType; subject_id: string; review_id: string | null; review_status: string | null }[];
}

export interface TenancyData {
  id: string;
  property_id: string | null;
  property: { title: string; property_type?: string; locality?: string | null; city?: string };
  locality_id: string | null;
  status: "proposed" | "active" | "ended" | "disputed" | "cancelled";
  move_in_month: string;
  move_out_month: string | null;
  my_role: "provider" | "tenant";
  provider: TenancyParty & { role: "owner" | "broker" };
  provider_confirmed: boolean;
  tenants: TenancyParty[];
  needs_my_confirmation: boolean;
  admin_verified: boolean;
  proposed_by_me: boolean;
  review?: ReviewEligibility;
  my_evidence?: { id: string; filename: string | null; shared_at: string } | null;
}

export interface PublicReview {
  id: string;
  subject_type: SubjectType;
  overall_rating: number;
  category_ratings: Record<string, number>;
  body: string;
  move_in_note?: string | null;
  move_out_note?: string | null;
  display_name: string;
  verified_tenancy: boolean;
  stayed: { from: string | null; to: string | null };
  edited: boolean;
  published_at: string | null;
  response: { body: string; created_at: string; edited: boolean } | null;
  photos?: { id: string }[];
}

export interface AuthorReview extends Omit<PublicReview, "photos"> {
  tenancy_id: string;
  subject_id: string;
  status: "pending" | "published" | "hidden" | "removed" | "withdrawn";
  hold_reason: string | null;
  display_name_mode: "anonymous" | "first_name";
  can_edit: boolean;
  edit_deadline: string;
  photos: { id: string; status: "pending" | "approved" | "rejected" }[];
}

export interface ReviewSummary {
  count: number;
  overall?: number;
  categories?: Record<string, number>;
}

export const CATEGORY_LABELS: Record<SubjectType, Record<string, string>> = {
  property: {
    condition: "Room / property condition",
    cleanliness: "Cleanliness",
    water: "Water availability",
    electricity: "Electricity reliability",
    ventilation_light: "Ventilation & natural light",
    maintenance: "Maintenance & repairs",
    internet: "Internet connectivity",
    deposit_refund: "Deposit refund",
    owner_responsiveness: "Owner responsiveness",
    listing_accuracy: "Listing accuracy",
  },
  locality: {
    safety: "Perceived safety",
    transport: "Public transport",
    groceries: "Groceries & markets",
    healthcare: "Hospitals & pharmacies",
    noise: "Noise levels (5 = quiet)",
    internet: "Internet connectivity",
    roads: "Road conditions",
    water: "Water availability",
    daily_convenience: "Daily convenience",
  },
  owner: {
    communication: "Communication",
    maintenance_responsiveness: "Maintenance responsiveness",
    transparency: "Transparency",
    deposit_settlement: "Deposit settlement",
    agreement_clarity: "Agreement clarity",
    privacy_respect: "Respect for privacy",
  },
  broker: {
    communication: "Communication",
    rent_deposit_transparency: "Rent & deposit transparency",
    listing_accuracy: "Accuracy of property info",
    hidden_charges: "No hidden charges",
    professionalism: "Professionalism",
    process_assistance: "Help during the process",
  },
};

export const SUBJECT_LABELS: Record<SubjectType, string> = {
  property: "The flat",
  locality: "The area",
  owner: "The owner",
  broker: "The broker",
};

export function monthLabel(value?: string | null) {
  if (!value) return "";
  const [y, m] = value.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}

export function currentMonth(offset = 0) {
  const d = new Date();
  d.setMonth(d.getMonth() + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// ---- tenancies ----
export const apiMyTenancies = () => apiRequest<TenancyData[]>("/tenancies/mine");
export const apiProposeTenancy = (body: { property_id: string; move_in_month: string; tenant_ids?: string[] }) =>
  apiRequest<TenancyData>("/tenancies", { method: "POST", body: JSON.stringify(body) });
export const apiTenancyAction = (id: string, action: "confirm" | "decline") =>
  apiRequest<TenancyData>(`/tenancies/${id}/${action}`, { method: "POST" });
export const apiEndTenancy = (id: string, move_out_month: string) =>
  apiRequest<TenancyData>(`/tenancies/${id}/end`, { method: "POST", body: JSON.stringify({ move_out_month }) });
export const apiDisputeTenancy = (id: string, reason: string) =>
  apiRequest<TenancyData>(`/tenancies/${id}/dispute`, { method: "POST", body: JSON.stringify({ reason }) });

// ---- reviews ----
export const apiReviews = (subject_type: SubjectType, subject_id: string) =>
  apiRequest<{ summary: ReviewSummary; reviews: PublicReview[] }>(
    `/reviews?subject_type=${subject_type}&subject_id=${encodeURIComponent(subject_id)}`
  );
export const apiReviewSummaries = (propertyIds: string[]) =>
  apiRequest<Record<string, ReviewSummary>>(`/reviews/summaries?property_ids=${propertyIds.map(encodeURIComponent).join(",")}`);
export const apiMyReviews = () => apiRequest<AuthorReview[]>("/reviews/mine");
export const apiCreateReview = (body: Record<string, unknown>) =>
  apiRequest<AuthorReview>("/reviews", { method: "POST", body: JSON.stringify(body) });
export const apiEditReview = (id: string, body: Record<string, unknown>) =>
  apiRequest<AuthorReview>(`/reviews/${id}`, { method: "PUT", body: JSON.stringify(body) });
export const apiWithdrawReview = (id: string) => apiRequest<{ id: string; status: string }>(`/reviews/${id}`, { method: "DELETE" });
export const MAX_REVIEW_PHOTOS = 3;
/** Approved photos are public, so a plain URL works for <img>. */
export const reviewPhotoUrl = (id: string) => `${API_BASE_URL}/review-photos/${id}`;
export const apiUploadReviewPhoto = (reviewId: string, filename: string, content_base64: string) =>
  apiRequest<AuthorReview>(`/reviews/${reviewId}/photos`, { method: "POST", body: JSON.stringify({ filename, content_base64 }) });
export const apiDeleteReviewPhoto = (reviewId: string, photoId: string) =>
  apiRequest<AuthorReview>(`/reviews/${reviewId}/photos/${photoId}`, { method: "DELETE" });
export const apiReviewsAboutMe = () =>
  apiRequest<(PublicReview & { about: string; my_response: { body: string; status: string } | null })[]>("/reviews/about-me");
export const apiRespond = (id: string, body: string, edit = false) =>
  apiRequest<PublicReview>(`/reviews/${id}/response`, { method: edit ? "PUT" : "POST", body: JSON.stringify({ body }) });
export const apiLocality = (slug: string) =>
  apiRequest<{ locality: { id: string; name: string; slug: string }; summary: ReviewSummary; reviews: PublicReview[] }>(
    `/localities/${slug}`
  );
