"use client";

import { apiRequest } from "./api";

export interface AgreementMessage {
  role: "user" | "assistant";
  text: string;
  at: string;
  revised?: boolean;
}

export interface AgreementAnalysis {
  is_rent_agreement?: boolean;
  document_type?: string;
  summary?: string;
  key_terms?: { label: string; value: string }[];
  clauses?: { title: string; plain_english: string; attention: "ok" | "check" | "unclear"; note?: string }[];
  questions_to_ask?: string[];
  missing_items?: string[];
  parties?: { owner_names?: string[]; tenant_names?: string[] };
  area?: string;
  start_date?: string | null;
  end_date?: string | null;
  blanks_to_fill?: string[];
  points_to_check?: string[];
}

export interface AgreementCase {
  id: string;
  kind: "review" | "draft";
  title: string;
  jurisdiction: string | null;
  original_filename: string | null;
  has_file: boolean;
  created_at: string;
  updated_at: string;
  delete_after: string | null;
  tenancy_id: string | null;
  shared_with_admin_at: string | null;
  tenancy_verified: boolean;
  turns_left: number;
  disclaimer: string;
  analysis?: AgreementAnalysis | null;
  draft_inputs?: Record<string, unknown> | null;
  draft_text?: string | null;
  messages?: AgreementMessage[];
}

export interface AssistantStatus {
  enabled: boolean;
  calls_left_today: number;
  retention_days: number;
  consent_version: string;
  disclaimer: string;
}

export const apiAgreementStatus = () => apiRequest<AssistantStatus>("/agreements/status");
export const apiMyAgreements = () => apiRequest<AgreementCase[]>("/agreements/mine");
export const apiAgreement = (id: string) => apiRequest<AgreementCase>(`/agreements/${id}`);
export const apiReviewAgreement = (body: { filename: string; content_base64: string; jurisdiction?: string; consent: boolean }) =>
  apiRequest<AgreementCase>("/agreements/reviews", { method: "POST", body: JSON.stringify(body) });
export const apiDraftAgreement = (body: Record<string, unknown>) =>
  apiRequest<AgreementCase>("/agreements/drafts", { method: "POST", body: JSON.stringify(body) });
export const apiSaveDraft = (id: string, draft_text: string) =>
  apiRequest<AgreementCase>(`/agreements/${id}/draft`, { method: "PUT", body: JSON.stringify({ draft_text }) });
export const apiAskAgreement = (id: string, text: string) =>
  apiRequest<AgreementCase>(`/agreements/${id}/messages`, { method: "POST", body: JSON.stringify({ text }) });
export const apiDeleteAgreement = (id: string) => apiRequest<{ id: string }>(`/agreements/${id}`, { method: "DELETE" });
export const apiShareEvidence = (id: string, tenancy_id: string) =>
  apiRequest<AgreementCase>(`/agreements/${id}/evidence`, { method: "POST", body: JSON.stringify({ tenancy_id }) });
export const apiWithdrawEvidence = (id: string) => apiRequest<AgreementCase>(`/agreements/${id}/evidence`, { method: "DELETE" });
