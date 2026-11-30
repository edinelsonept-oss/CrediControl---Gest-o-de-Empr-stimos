/**
 * Application Runtime Environment & Security Configuration
 * Admin authorization accepts Firebase Custom Claims (admin: true) or
 * the verified authorized administrator email.
 */

export const IS_PRODUCTION: boolean =
  (import.meta as any).env?.MODE === 'production';

export const AUTHORIZED_ADMIN_EMAIL: string =
  ((import.meta as any).env?.VITE_ADMIN_EMAIL as string | undefined)?.trim().toLowerCase() ||
  'edinelsonept@gmail.com';

export function isAuthorizedAdminAccount(params: {
  claims?: Record<string, unknown>;
  email?: string | null;
  emailVerified?: boolean;
}): boolean {
  if (params.claims?.admin === true) {
    return true;
  }
  const cleanEmail = (params.email || '').trim().toLowerCase();
  return Boolean(
    cleanEmail && cleanEmail === AUTHORIZED_ADMIN_EMAIL && params.emailVerified === true
  );
}

