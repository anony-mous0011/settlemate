"use client";

import { apiRequest } from "./api";

export type PaperRole = "tenant" | "owner" | "broker";

export interface Citation {
  source_id: string;
  title: string;
  url: string;
  department: string | null;
  jurisdiction: string;
  jurisdiction_name: string;
  official: boolean;
  source_type: string;
  section: string | null;
  effective_date: string | null;
  last_verified_at: string | null;
}

export interface Faq {
  id: string;
  question: string;
  answer: string;
  topic: string | null;
  audience: string;
  quote: string | null;
  citation: Citation;
}

export interface Passage {
  id: string;
  excerpt: string;
  highlight: string | null;
  citation: Citation;
}

export interface SearchResult {
  question: string;
  jurisdiction: string;
  jurisdiction_name: string;
  verified: boolean;
  message: string | null;
  faqs: Faq[];
  passages: Passage[];
  disclaimer: string;
}

export interface Jurisdiction {
  code: string;
  name: string;
  sources: number;
  faqs: number;
  checklists: number;
}

export interface ChecklistItem {
  key: string;
  label: string;
  detail: string | null;
  citation: Citation | null;
  done?: boolean;
  done_by?: string | null;
  done_at?: string | null;
}

export interface ChecklistTemplateView {
  id: string;
  title: string;
  role: PaperRole;
  jurisdiction: string;
  jurisdiction_name: string;
  version: number;
  approved_at: string | null;
  items: ChecklistItem[];
}

export interface MyChecklist {
  id: string;
  template: Omit<ChecklistTemplateView, "items" | "approved_at">;
  shared: boolean;
  tenancy: { id: string; title: string | null; status: string } | null;
  mine: boolean;
  items: ChecklistItem[];
  done: number;
  total: number;
  updated_at: string;
}

export const SOURCE_TYPE_LABELS: Record<string, string> = {
  act: "Act",
  rules: "Rules",
  notification: "Government notification",
  official_portal: "Official portal",
  official_faq: "Official FAQ",
  guidance: "General guidance",
};

export const TOPIC_LABELS: Record<string, string> = {
  rent_agreement: "Rent agreement",
  registration: "Registration",
  stamp_duty: "Stamp duty",
  security_deposit: "Security deposit",
  police_verification: "Police verification",
  rent_increase: "Rent increase",
  eviction: "Eviction",
  maintenance: "Maintenance & repairs",
  notice_period: "Notice period",
  brokerage: "Brokerage",
  move_in: "Move-in",
  move_out: "Move-out",
};

export const apiJurisdictions = () =>
  apiRequest<{ my_role: PaperRole; jurisdictions: Jurisdiction[]; disclaimer: string }>("/paperwork/jurisdictions");
export const apiPaperSearch = (q: string, jurisdiction: string, role?: PaperRole) =>
  apiRequest<SearchResult>(
    `/paperwork/search?q=${encodeURIComponent(q)}&jurisdiction=${jurisdiction}${role ? `&role=${role}` : ""}`
  );
export const apiPaperFaqs = (jurisdiction: string, role?: PaperRole) =>
  apiRequest<{ faqs: Faq[]; disclaimer: string }>(`/paperwork/faqs?jurisdiction=${jurisdiction}${role ? `&role=${role}` : ""}`);
export const apiPaperSources = (jurisdiction: string) => apiRequest<Citation[]>(`/paperwork/sources?jurisdiction=${jurisdiction}`);
export const apiChecklistTemplate = (jurisdiction: string, role?: PaperRole) =>
  apiRequest<{ template: ChecklistTemplateView | null }>(`/paperwork/checklist?jurisdiction=${jurisdiction}${role ? `&role=${role}` : ""}`);
export const apiMyChecklists = () => apiRequest<MyChecklist[]>("/paperwork/checklists/mine");
export const apiStartChecklist = (template_id: string, tenancy_id?: string) =>
  apiRequest<MyChecklist>("/paperwork/checklists", { method: "POST", body: JSON.stringify({ template_id, tenancy_id }) });
export const apiTickItem = (id: string, key: string, done: boolean) =>
  apiRequest<MyChecklist>(`/paperwork/checklists/${id}/items/${key}`, { method: "PUT", body: JSON.stringify({ done }) });
export const apiDeleteChecklist = (id: string) => apiRequest<{ id: string }>(`/paperwork/checklists/${id}`, { method: "DELETE" });
