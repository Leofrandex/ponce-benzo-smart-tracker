export type StageKind = "open" | "won" | "lost";
export interface Stage { stage_id: string; name: string; position: number; kind: StageKind }

export const DEAL_TYPES = ["cliente_nuevo", "linea_nueva", "sucursal_nueva", "aumento_volumen"] as const;
export type DealType = (typeof DEAL_TYPES)[number];
export const DEAL_TYPE_LABEL: Record<DealType, string> = {
  cliente_nuevo: "Cliente nuevo",
  linea_nueva: "Línea nueva",
  sucursal_nueva: "Sucursal nueva",
  aumento_volumen: "Aumento de volumen",
};

export interface DealRow {
  deal_id: string;
  title: string;
  client_id: string;
  client_name: string;
  owner_user_id: string;
  owner_name: string;
  stage_id: string;
  amount: number;
  expected_close_date: string | null;
  deal_type: DealType;
  closed_at: string | null;
}

export interface DealDetail extends DealRow {
  won_note: string | null;
  lost_reason_id: string | null;
  lost_reason_name: string | null;
  client_status: "prospecto" | "activo";
  created_at: string;
}

export interface LostReason { lost_reason_id: string; name: string }

export type ContactRole = "decide" | "compra" | "influye";
export const CONTACT_ROLE_LABEL: Record<ContactRole, string> = { decide: "Decide", compra: "Compra", influye: "Influye" };

export interface CrmContact {
  contact_id: string;
  client_id: string;
  store_id: string | null;
  store_name: string | null;
  full_name: string;
  role_title: string | null;
  phone: string | null;
  email: string | null;
  birthday: string | null;
  is_primary: boolean;
  active: boolean;
  created_at: string;
}

export interface DealContactRow { contact_id: string; role: ContactRole; full_name: string; role_title: string | null }
export interface DealProductRow { deal_product_id: string; product_id: string | null; line: string | null; label: string }
export interface DealStoreRow { store_id: string; name: string }

export type ActivityType = "nota" | "llamada" | "reunion" | "recordatorio";
export const ACTIVITY_LABEL: Record<ActivityType, string> = { nota: "Nota", llamada: "Llamada", reunion: "Reunión", recordatorio: "Recordatorio" };
export interface ActivityRow {
  activity_id: string; type: ActivityType; body: string; due_date: string | null; done: boolean; author_name: string; created_at: string;
}

export interface StageHistoryRow { history_id: string; from_name: string | null; to_name: string; changed_by_name: string; changed_at: string }

export interface CrmClient { client_id: string; name: string; status: "prospecto" | "activo"; rif: string | null; business_channel: string | null }
export interface ClientSearchHit { client_id: string; name: string; status: string; atendido_por: string; es_mio: boolean }
export interface CrmUser { id: string; full_name: string; role: string }
