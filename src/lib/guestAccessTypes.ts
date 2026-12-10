import type { FeatureAccessStatus } from '@/lib/capabilities';

export type GuestSessionStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED';

export interface GuestSessionState {
  status: GuestSessionStatus;
  idleExpiresAt: string;
}

export interface FeatureAccessDecision {
  featureCode: string;
  accessStatus: FeatureAccessStatus;
}

export interface GuestUsageLimit {
  featureCode: string;
  used: number;
  limit: number;
  remaining: number;
}

export type GuestAccessErrorCode =
  | 'AUTHENTICATION_REQUIRED'
  | 'GUEST_USAGE_LIMIT_REACHED'
  | 'CSRF_ORIGIN_INVALID';

export interface GuestAccessError {
  code: GuestAccessErrorCode;
  message: string;
  featureCode?: string;
  accessStatus?: FeatureAccessStatus;
  used?: number;
  limit?: number;
  remaining?: number;
}
