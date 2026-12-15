// Formas de las respuestas de la API (snake_case, ya desenvueltas de `{ success, data }`).
export type Zone = 'NORTE' | 'CENTRO' | 'SUR' | 'VALLES';
export type Material = 'PET' | 'ALUMINUM' | 'CARDBOARD';
export type StationStatus = 'ONLINE' | 'MAINTENANCE' | 'FULL';
export type RewardCategory = 'transporte' | 'comida' | 'cine';
export type RedemptionType = 'QR_TICKET' | 'COUPON_CODE';
export type RedemptionStatus = 'ACTIVE' | 'USED' | 'EXPIRED';

export const ZONES: Zone[] = ['NORTE', 'CENTRO', 'SUR', 'VALLES'];
export const MATERIALS: Material[] = ['PET', 'ALUMINUM', 'CARDBOARD'];

export interface Tokens {
  access_token: string;
  refresh_token: string;
  token_type: 'Bearer';
  expires_in: number;
}
export interface AuthUser { id: number; name: string; email: string; sector: string | null; points_balance: number; is_admin: boolean }
export interface Session extends Tokens { user: AuthUser }
export interface AdminMe { id: number; name: string; email: string; is_admin: true }

export interface MaterialRate { material: Material; points_per_kg: number; unit_weight_kg: number }
export interface PointsSettings { rates: MaterialRate[]; rain_bonus_multiplier: number; redemption_ttl_days: number }

export interface SectorRule { id: number; zone: Zone; keyword: string; position: number; enabled: boolean }
export interface SectorPreview { sector: string; zone: Zone; rule: SectorRule | null }

export interface Station {
  id: number; code: string; name: string; zone: Zone; address: string; latitude: number; longitude: number;
  status: StationStatus; fill_percentage: number; accepted_materials: Material[]; schedule: string | null; created_at: string;
}

export interface Reward {
  id: number; brand: string; title: string; subtitle: string | null; category: RewardCategory; points_cost: number;
  original_price: number | null; promo_price: number | null; redemption_type: RedemptionType; image_url: string | null;
  logo_url: string | null; terms: string | null; locations: string[]; is_active: boolean; created_at: string;
}

export interface Pagination { page: number; per_page: number; total: number; total_pages: number }
export interface Page<T> { items: T[]; pagination: Pagination }

export interface UserSummary {
  id: number; name: string; email: string; sector: string | null; points_balance: number;
  total_kg_recovered: number; total_containers_diverted: number; is_admin: boolean; created_at: string;
}
export interface UserDetail extends UserSummary {
  recent_deliveries: { id: number; station: string; total_weight_kg: number; containers_diverted: number; points_earned: number; rain_bonus_applied: boolean; created_at: string }[];
  recent_redemptions: { id: number; title: string; brand: string; status: RedemptionStatus; points_spent: number; expires_at: string | null; used_at: string | null; created_at: string }[];
  recent_transactions: { id: number; type: 'EARN_DELIVERY' | 'EARN_RAIN_BONUS' | 'SPEND_REDEMPTION'; amount: number; balance_after: number; created_at: string }[];
}

export interface RedemptionRow {
  id: number; status: RedemptionStatus; points_spent: number; coupon_code: string | null; expires_at: string | null;
  used_at: string | null; created_at: string; user_id: number; user_name: string; reward_title: string; reward_brand: string;
}

export interface AuditEntry {
  id: number; action: 'create' | 'update' | 'delete'; entity: string; entity_id: string | null; before: unknown; after: unknown;
  created_at: string; admin_id: number; admin_name: string;
}

export interface Metrics {
  users: number; admins: number; deliveries: number; total_kg_recovered: number; containers_diverted: number;
  deliveries_with_rain_bonus: number; points_issued: number; points_spent: number;
  redemptions_by_status: { active: number; used: number; expired: number };
  stations: { total: number; online: number };
}
