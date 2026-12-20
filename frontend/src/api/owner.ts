import type { Session } from "@supabase/supabase-js";
import { request } from "./client";

export type BusinessProfile = { id: string; name: string; timezone: string };
export type OwnerSession = {
  owner: { id: string; email: string | null };
  business: BusinessProfile | null;
};
export const getOwnerSession = (session: Session, signal?: AbortSignal) =>
  request<OwnerSession>("/auth/session", { credential: session.access_token, signal });
export const createBusiness = (session: Session, body: { name: string; timezone: string }) =>
  request<BusinessProfile>("/business", { credential: session.access_token, method: "POST", body });
export const updateBusiness = (session: Session, body: { name: string; timezone: string }) =>
  request<BusinessProfile>("/business", {
    credential: session.access_token,
    method: "PATCH",
    body,
  });

export type QueueSettings = {
  name: string;
  default_service_minutes: number;
  arrival_buffer_minutes: number;
  flexturn_enabled: boolean;
};
export type QueueSummary = QueueSettings & {
  queue_id: string;
  intake_status: "open" | "closed" | "paused";
  join_code: string;
  cast_code: string;
};
export type ServiceTicket = {
  ticket_id: string;
  token: string;
  status: string;
  flexturn: { request_id: string; status: string } | null;
};
export type QueueSnapshot = {
  queue_id: string;
  name: string;
  intake_status: QueueSummary["intake_status"];
  settings: QueueSettings;
  links: { join_path: string; cast_path: string };
  active_ticket: ServiceTicket | null;
  waiting_count: number;
  waiting_tickets: { items: ServiceTicket[]; next_cursor: number | null };
  missed_tickets: ServiceTicket[];
};
export type Analytics = {
  customers_served: number;
  issued_count: number;
  average_wait_to_call_seconds: string | number | null;
  average_service_seconds: string | number | null;
  completion_rate: number | null;
};
