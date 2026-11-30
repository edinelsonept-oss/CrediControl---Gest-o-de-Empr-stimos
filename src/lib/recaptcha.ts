import firebaseConfigJson from '../../firebase-applet-config.json';

declare global {
  interface Window {
    grecaptcha?: {
      enterprise?: {
        ready: (cb: () => void) => void;
        execute: (siteKey: string, options: { action: string }) => Promise<string>;
      };
    };
  }
}

const ENV_SITE_KEY = (
  ((import.meta as any).env?.VITE_RECAPTCHA_SITE_KEY as string | undefined) || ''
).trim();

const CONFIG_SITE_KEY =
  typeof (firebaseConfigJson as any)?.recaptchaSiteKey === 'string'
    ? (firebaseConfigJson as any).recaptchaSiteKey.trim()
    : '';

export const RECAPTCHA_ENTERPRISE_SITE_KEY: string =
  ENV_SITE_KEY || CONFIG_SITE_KEY || '6LfdXjkuAAAAAD_xDc8vtA2i5ArmIU01f6UhMYa-';

export async function executeRecaptchaEnterprise(
  action: string,
  timeoutMs = 3000
): Promise<string | null> {
  if (typeof window === 'undefined' || !RECAPTCHA_ENTERPRISE_SITE_KEY) {
    return null;
  }

  const enterprise = window.grecaptcha?.enterprise;
  if (!enterprise || typeof enterprise.ready !== 'function' || typeof enterprise.execute !== 'function') {
    return null;
  }

  try {
    const token = await Promise.race<string | null>([
      new Promise<string | null>((resolve) => {
        enterprise.ready(async () => {
          try {
            const generated = await enterprise.execute(RECAPTCHA_ENTERPRISE_SITE_KEY, { action });
            resolve(typeof generated === 'string' && generated.trim() ? generated.trim() : null);
          } catch {
            resolve(null);
          }
        });
      }),
      new Promise<null>((resolve) => {
        setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);

    return token;
  } catch {
    return null;
  }
}

export async function verifyRecaptchaAction(
  action: string
): Promise<{ allowed: boolean; token: string | null; message?: string }> {
  const token = await executeRecaptchaEnterprise(action);

  if (typeof window === 'undefined') {
    return { allowed: true, token };
  }

  try {
    const response = await fetch('/api/security/verify-recaptcha', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action,
        token: token || '',
      }),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => null);
      if (response.status === 403) {
        return {
          allowed: false,
          token,
          message:
            data?.message ||
            'Verificação de segurança reCAPTCHA não aprovada. Atualize a página e tente novamente.',
        };
      }
      // Se o endpoint não estiver disponível (ex.: hospedagem estática sem Express), não bloqueia o fluxo Firebase
      return { allowed: true, token };
    }

    const result = (await response.json().catch(() => null)) as {
      verified?: boolean;
      message?: string;
    } | null;

    if (result && result.verified === false) {
      return {
        allowed: false,
        token,
        message:
          result.message ||
          'Verificação de segurança reCAPTCHA reprovada. Tente novamente em instantes.',
      };
    }

    return { allowed: true, token };
  } catch {
    return { allowed: true, token };
  }
}
