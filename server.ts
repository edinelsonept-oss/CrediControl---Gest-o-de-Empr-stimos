import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RecaptchaEnterpriseServiceClient } from '@google-cloud/recaptcha-enterprise';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Firebase client config (public project identifiers only, no secrets)
const firebaseConfigRaw = fs.readFileSync(
  path.resolve(__dirname, 'firebase-applet-config.json'),
  'utf8'
);
const firebaseConfig = JSON.parse(firebaseConfigRaw) as {
  projectId: string;
  firestoreDatabaseId?: string;
  recaptchaSiteKey?: string;
};

const FIREBASE_PROJECT_ID = firebaseConfig.projectId || 'credicontrol-53d11';

// Cached Google Cloud reCAPTCHA Enterprise client
let cachedRecaptchaClient: RecaptchaEnterpriseServiceClient | null = null;
function getRecaptchaEnterpriseClient(): RecaptchaEnterpriseServiceClient {
  if (!cachedRecaptchaClient) {
    cachedRecaptchaClient = new RecaptchaEnterpriseServiceClient();
  }
  return cachedRecaptchaClient;
}

async function createRecaptchaAssessment(params: {
  projectID?: string;
  recaptchaKey?: string;
  token: string;
  recaptchaAction?: string;
}): Promise<{
  verified: boolean;
  score?: number;
  action?: string;
  reasons?: string[];
  invalidReason?: string;
  mode: 'sdk' | 'rest_api' | 'credentials_unavailable';
}> {
  const projectID = params.projectID || FIREBASE_PROJECT_ID;
  const recaptchaKey =
    params.recaptchaKey ||
    process.env.VITE_RECAPTCHA_SITE_KEY?.trim() ||
    firebaseConfig.recaptchaSiteKey?.trim() ||
    '6LfdXjkuAAAAAD_xDc8vtA2i5ArmIU01f6UhMYa-';
  const expectedAction = (params.recaptchaAction || '').trim();
  const apiKey = process.env.RECAPTCHA_ENTERPRISE_API_KEY?.trim();

  // 1. Prefer official @google-cloud/recaptcha-enterprise SDK (uses Application Default Credentials)
  try {
    const client = getRecaptchaEnterpriseClient();
    const projectPath = client.projectPath(projectID);
    const [response] = await client.createAssessment({
      parent: projectPath,
      assessment: {
        event: {
          token: params.token,
          siteKey: recaptchaKey,
          ...(expectedAction ? { expectedAction } : {}),
        },
      },
    });

    const valid = Boolean(response.tokenProperties?.valid);
    const tokenAction = String(response.tokenProperties?.action || '');
    const invalidReason = response.tokenProperties?.invalidReason
      ? String(response.tokenProperties.invalidReason)
      : undefined;

    if (!valid) {
      console.warn('[reCAPTCHA SDK] Invalid token:', invalidReason || 'UNKNOWN');
      return { verified: false, invalidReason, mode: 'sdk' };
    }

    if (expectedAction && tokenAction !== expectedAction) {
      console.warn(
        `[reCAPTCHA SDK] Action mismatch: expected="${expectedAction}", got="${tokenAction}"`
      );
      return { verified: false, action: tokenAction, invalidReason: 'ACTION_MISMATCH', mode: 'sdk' };
    }

    const score = Number(response.riskAnalysis?.score ?? 0);
    const reasons = (response.riskAnalysis?.reasons || []).map((r) => String(r));
    return {
      verified: score >= 0.5,
      score,
      action: tokenAction,
      reasons,
      mode: 'sdk',
    };
  } catch (sdkErr: unknown) {
    const errMsg = sdkErr instanceof Error ? sdkErr.message : String(sdkErr);

    // 2. Fallback to reCAPTCHA Enterprise REST API if an API key is configured
    if (apiKey) {
      const assessmentUrl = `https://recaptchaenterprise.googleapis.com/v1/projects/${encodeURIComponent(
        projectID
      )}/assessments?key=${encodeURIComponent(apiKey)}`;

      const assessmentResp = await fetch(assessmentUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: {
            token: params.token,
            siteKey: recaptchaKey,
            ...(expectedAction ? { expectedAction } : {}),
          },
        }),
      });

      if (!assessmentResp.ok) {
        throw new Error(`reCAPTCHA REST Assessment API HTTP ${assessmentResp.status}`);
      }

      const assessment = (await assessmentResp.json()) as {
        tokenProperties?: {
          valid?: boolean;
          action?: string;
          invalidReason?: string;
        };
        riskAnalysis?: {
          score?: number;
          reasons?: string[];
        };
      };

      const valid = Boolean(assessment.tokenProperties?.valid);
      const tokenAction = String(assessment.tokenProperties?.action || '');
      if (!valid) {
        return {
          verified: false,
          invalidReason: assessment.tokenProperties?.invalidReason,
          mode: 'rest_api',
        };
      }
      if (expectedAction && tokenAction !== expectedAction) {
        return {
          verified: false,
          action: tokenAction,
          invalidReason: 'ACTION_MISMATCH',
          mode: 'rest_api',
        };
      }
      const score = Number(assessment.riskAnalysis?.score ?? 0);
      const reasons = (assessment.riskAnalysis?.reasons || []).map((r) => String(r));
      return {
        verified: score >= 0.5,
        score,
        action: tokenAction,
        reasons,
        mode: 'rest_api',
      };
    }

    const isMissingCredentials =
      errMsg.includes('Could not load the default credentials') ||
      errMsg.includes('PERMISSION_DENIED') ||
      errMsg.includes('UNAUTHENTICATED');

    if (isMissingCredentials && process.env.RECAPTCHA_ENFORCE_STRICT !== 'true') {
      console.warn(
        '[reCAPTCHA] SDK credentials/permission unavailable in current runtime; skipping strict assessment.'
      );
      return { verified: true, mode: 'credentials_unavailable' };
    }

    throw sdkErr;
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  // Baseline Security Headers (iFrame-compatible: intentionally omits X-Frame-Options: DENY)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=()');
    next();
  });

  // Block public HTTP access to sensitive configuration/ruleset/artifact files
  app.use((req: Request, res: Response, next: NextFunction) => {
    const reqPath = (req.path || '').toLowerCase();
    const isBlockedPath =
      reqPath.startsWith('/.env') ||
      reqPath.includes('/.env') ||
      reqPath.startsWith('/assets/aistudio/') ||
      reqPath.includes('/assets/aistudio/') ||
      reqPath.startsWith('/google-services') ||
      reqPath === '/firestore.rules' ||
      reqPath === '/database.rules.json' ||
      reqPath === '/firebase-blueprint.json' ||
      reqPath === '/server.ts';

    if (isBlockedPath) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'Acesso negado a arquivo protegido.' });
      return;
    }
    next();
  });

  // Security Verification Route: Google reCAPTCHA Enterprise Assessment
  app.post('/api/security/verify-recaptcha', async (req: Request, res: Response) => {
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const expectedAction =
      typeof req.body?.action === 'string' ? req.body.action.trim().slice(0, 64) : '';
    const strictMode = process.env.RECAPTCHA_ENFORCE_STRICT === 'true';

    if (!token) {
      if (!strictMode) {
        res.json({
          verified: true,
          mode: 'client_token_unavailable',
        });
        return;
      }

      res.status(403).json({
        verified: false,
        code: 'RECAPTCHA_TOKEN_MISSING',
        message: 'Token de verificação reCAPTCHA ausente.',
      });
      return;
    }

    try {
      const result = await createRecaptchaAssessment({
        projectID: FIREBASE_PROJECT_ID,
        token,
        recaptchaAction: expectedAction,
      });

      if (!result.verified) {
        res.status(403).json({
          verified: false,
          code: 'RECAPTCHA_REJECTED',
          message: 'A verificação reCAPTCHA indicou risco elevado ou token inválido.',
        });
        return;
      }

      res.json({
        verified: true,
        score: result.score,
        action: result.action,
        mode: result.mode,
      });
    } catch (err) {
      console.error(
        '[reCAPTCHA] Assessment error:',
        err instanceof Error ? err.message : String(err)
      );
      res.status(502).json({
        verified: false,
        code: 'RECAPTCHA_ERROR',
        message: 'Erro ao consultar serviço de verificação reCAPTCHA.',
      });
    }
  });

  const port = Number(process.env.PORT || 3000);
  const httpServer = http.createServer(app);

  // Vite dev middleware or static production serving
  if (process.env.NODE_ENV !== 'production') {
    const allowedHosts = new Set<string>(['localhost', '127.0.0.1']);
    const appUrl = process.env.APP_URL?.trim();
    if (appUrl) {
      try {
        const parsed = new URL(appUrl);
        if (parsed.hostname) allowedHosts.add(parsed.hostname);
      } catch {
        // Ignore invalid APP_URL
      }
    }
    const ngAllowed = process.env.NG_ALLOWED_HOSTS?.trim();
    if (ngAllowed) {
      for (const item of ngAllowed.split(',')) {
        const clean = item.trim();
        if (clean) allowedHosts.add(clean);
      }
    }

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        host: '0.0.0.0',
        allowedHosts: Array.from(allowedHosts),
        hmr: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`CrediControl Server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CrediControl Server:', err);
  process.exit(1);
});
