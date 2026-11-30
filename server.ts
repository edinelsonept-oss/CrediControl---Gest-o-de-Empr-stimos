import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import OpenAI from 'openai';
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
};

const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId || '(default)';
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const IMAGE_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i;
const MAX_IMAGE_DATA_URL_LENGTH = 10_000_000;

const DEFAULT_AI_SETTINGS = {
  id: 'config' as const,
  enabled: true,
  model: 'gpt-4.1-mini' as const,
  temperature: 0.3,
  maxOutputTokens: 1200,
  dailyRequestLimitAdmin: 200,
  dailyRequestLimitEmployee: 50,
  maskPiiBeforeAI: true,
  collectionTone: 'profissional' as const,
  allowEmployeeModules: ['assistant', 'loans', 'clients', 'scanner', 'collection'] as string[],
  updatedAt: new Date().toISOString(),
};

type AIModuleKey =
  | 'assistant'
  | 'financial'
  | 'loans'
  | 'clients'
  | 'reports'
  | 'scanner'
  | 'collection'
  | 'settings';

interface VerifiedActor {
  uid: string;
  email: string;
  name: string;
  role: 'admin' | 'employee';
  token: string;
  claims: Record<string, unknown>;
}

interface RequestWithActor extends Request {
  actor?: VerifiedActor;
}

// ============================================================================
// Cryptographic Firebase ID Token Verifier (Google public x509 certs, RS256)
// ============================================================================
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error(`Falha ao obter certificados públicos do Firebase Auth (${resp.status}).`);
  }

  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? parseInt(maxAgeMatch[1], 10) : 3600;
  certsExpiresAt = now + Math.max(60, maxAgeSec) * 1000;
  cachedCerts = (await resp.json()) as Record<string, string>;
  return cachedCerts;
}

function base64UrlToBuffer(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

async function verifyFirebaseIdToken(idToken: string): Promise<{
  uid: string;
  email: string;
  name: string;
  claims: Record<string, unknown>;
}> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Token JWT inválido.');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf8')) as Record<string, unknown>;

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Cabeçalho JWT incompatível.');
  }

  const certs = await getGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Certificado de assinatura não encontrado ou expirado.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isSignatureValid = verifier.verify(certPem, base64UrlToBuffer(sigB64));
  if (!isSignatureValid) {
    throw new Error('Assinatura criptográfica do token Firebase inválida.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const exp = Number(payload.exp || 0);
  const iat = Number(payload.iat || 0);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;

  if (exp <= nowSec) {
    throw new Error('Sessão Firebase expirada. Faça login novamente.');
  }
  if (iat > nowSec + 300) {
    throw new Error('Timestamp de emissão do token inválido.');
  }
  if (payload.aud !== FIREBASE_PROJECT_ID || payload.iss !== expectedIssuer) {
    throw new Error('Token não pertence a este projeto Firebase.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub) {
    throw new Error('Subject UID ausente no token.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : '',
    name: typeof payload.name === 'string' ? payload.name : '',
    claims: payload,
  };
}

// ============================================================================
// Firestore REST Helpers (Authenticated with verified user Bearer token)
// ============================================================================
function firestoreBaseUrl(): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/${encodeURIComponent(FIRESTORE_DATABASE_ID)}/documents`;
}

function toFirestoreValue(val: unknown): Record<string, unknown> {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.filter((v) => v !== undefined).map((v) => toFirestoreValue(v)),
      },
    };
  }
  if (typeof val === 'object') {
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(val: Record<string, any>): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    const arr = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
    return arr.map((item: Record<string, any>) => fromFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v as Record<string, any>);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreDoc(doc: { name?: string; fields?: Record<string, any> }): Record<string, any> {
  const out: Record<string, any> = {};
  const fields = doc.fields || {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = fromFirestoreValue(v);
  }
  if (!out.id && doc.name) {
    const segs = doc.name.split('/');
    out.id = segs[segs.length - 1];
  }
  return out;
}

async function firestoreGetDoc(
  collection: string,
  docId: string,
  bearerToken: string
): Promise<Record<string, any> | null> {
  const resp = await fetch(`${firestoreBaseUrl()}/${collection}/${encodeURIComponent(docId)}`, {
    headers: { Authorization: `Bearer ${bearerToken}` },
  });
  if (resp.status === 404) return null;
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Firestore read (${collection}/${docId}) error ${resp.status}: ${text}`);
  }
  const json = (await resp.json()) as { name?: string; fields?: Record<string, any> };
  return decodeFirestoreDoc(json);
}

async function firestoreListDocs(
  collection: string,
  bearerToken: string,
  pageSize = 200
): Promise<Record<string, any>[]> {
  const resp = await fetch(`${firestoreBaseUrl()}/${collection}?pageSize=${pageSize}`, {
    headers: { Authorization: `Bearer ${bearerToken}` },
  });
  if (resp.status === 404) return [];
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Firestore list (${collection}) error ${resp.status}: ${text}`);
  }
  const json = (await resp.json()) as {
    documents?: Array<{ name?: string; fields?: Record<string, any> }>;
  };
  return (json.documents || []).map(decodeFirestoreDoc);
}

async function firestoreQueryByUserId(
  collection: string,
  userId: string,
  bearerToken: string,
  limit = 200
): Promise<Record<string, any>[]> {
  const resp = await fetch(`${firestoreBaseUrl()}:runQuery`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: collection }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'userId' },
            op: 'EQUAL',
            value: { stringValue: userId },
          },
        },
        limit,
      },
    }),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Firestore query (${collection}) error ${resp.status}: ${text}`);
  }
  const rows = (await resp.json()) as Array<{ document?: { name?: string; fields?: Record<string, any> } }>;
  return rows.filter((r) => Boolean(r.document)).map((r) => decodeFirestoreDoc(r.document!));
}

async function firestoreSetDoc(
  collection: string,
  docId: string,
  data: Record<string, unknown>,
  bearerToken: string
): Promise<void> {
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  const resp = await fetch(`${firestoreBaseUrl()}/${collection}/${encodeURIComponent(docId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields }),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Firestore write (${collection}/${docId}) error ${resp.status}: ${text}`);
  }
}

async function firestoreDeleteDoc(
  collection: string,
  docId: string,
  bearerToken: string
): Promise<void> {
  const resp = await fetch(`${firestoreBaseUrl()}/${collection}/${encodeURIComponent(docId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${bearerToken}` },
  });
  if (!resp.ok && resp.status !== 404) {
    const text = await resp.text();
    throw new Error(`Firestore delete (${collection}/${docId}) error ${resp.status}: ${text}`);
  }
}

// ============================================================================
// RBAC, Settings, Rate-Limit, PII Masking & OpenAI Helpers
// ============================================================================
function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function sanitizeCpfInText(text: string): string {
  return text.replace(/\b(\d{3})\.?(\d{3})\.?(\d{3})-?(\d{2})\b/g, '$1.***.***-$4');
}

function maskCpf(cpf?: string): string {
  if (!cpf) return 'Não informado';
  const digits = String(cpf).replace(/\D/g, '');
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}.***.***-${digits.slice(9)}`;
  }
  return '***';
}

function getOpenAIClient(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  return new OpenAI({ apiKey });
}

async function loadAiSettings(token: string) {
  try {
    const doc = await firestoreGetDoc('ai_settings', 'config', token);
    if (!doc) return { ...DEFAULT_AI_SETTINGS };
    return {
      ...DEFAULT_AI_SETTINGS,
      ...doc,
      allowEmployeeModules: Array.isArray(doc.allowEmployeeModules)
        ? doc.allowEmployeeModules
        : DEFAULT_AI_SETTINGS.allowEmployeeModules,
    };
  } catch {
    return { ...DEFAULT_AI_SETTINGS };
  }
}

async function countTodayRequests(uid: string, token: string): Promise<number> {
  const today = getTodayKey();
  try {
    const logs = await firestoreQueryByUserId('ai_usage_logs', uid, token, 200);
    return logs.filter((l) => l.userId === uid && l.dateKey === today && l.success !== false).length;
  } catch {
    return 0;
  }
}

async function recordUsageLog(
  actor: VerifiedActor,
  module: AIModuleKey,
  model: string,
  inputTokens: number,
  outputTokens: number,
  totalTokens: number,
  success: boolean,
  errorMessage?: string
): Promise<void> {
  const id = `usage_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  try {
    await firestoreSetDoc(
      'ai_usage_logs',
      id,
      {
        id,
        userId: actor.uid,
        userEmail: actor.email,
        userName: actor.name,
        userRole: actor.role,
        module,
        model,
        inputTokens,
        outputTokens,
        totalTokens,
        success,
        errorMessage: errorMessage ? errorMessage.slice(0, 300) : undefined,
        createdAt: new Date().toISOString(),
        dateKey: getTodayKey(),
      },
      actor.token
    );
  } catch (err) {
    console.warn('Could not persist ai_usage_logs:', err instanceof Error ? err.message : String(err));
  }
}

async function requireAiActor(
  req: RequestWithActor,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      code: 'UNAUTHENTICATED',
      message:
        'Autenticação Firebase obrigatória. Faça login com uma conta Google ou conta Firebase válida para usar o CrediControl AI.',
    });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ code: 'UNAUTHENTICATED', message: 'Token Firebase ausente.' });
    return;
  }

  try {
    const decoded = await verifyFirebaseIdToken(token);
    const authorizedAdminEmail =
      process.env.VITE_ADMIN_EMAIL?.trim().toLowerCase() || 'edinelsonept@gmail.com';
    const isAdmin =
      decoded.claims.admin === true ||
      (decoded.email === authorizedAdminEmail && decoded.claims.email_verified === true);

    if (isAdmin) {
      req.actor = {
        uid: decoded.uid,
        email: decoded.email || '',
        name: decoded.name || 'Administrador',
        role: 'admin',
        token,
        claims: decoded.claims,
      };
      next();
      return;
    }

    // Verify own Employee document in Firestore (least-privilege GET by UID)
    const ownEmployee = await firestoreGetDoc('employees', decoded.uid, token);
    const matchesEmail =
      ownEmployee &&
      (!ownEmployee.email ||
        !decoded.email ||
        String(ownEmployee.email).trim().toLowerCase() === decoded.email);
    const isApproved =
      ownEmployee &&
      matchesEmail &&
      (ownEmployee.status === 'approved' || ownEmployee.status === 'active');

    if (!isApproved || !ownEmployee) {
      res.status(403).json({
        code: 'FORBIDDEN',
        message:
          'Acesso negado: sua conta não está cadastrada ou aprovada como funcionário ativo no CrediControl.',
      });
      return;
    }

    req.actor = {
      uid: decoded.uid,
      email: decoded.email || String(ownEmployee.email || ''),
      name: String(ownEmployee.name || decoded.name || decoded.email || 'Funcionário'),
      role: 'employee',
      token,
      claims: decoded.claims,
    };
    next();
  } catch (err) {
    res.status(401).json({
      code: 'INVALID_TOKEN',
      message: err instanceof Error ? err.message : 'Falha ao validar token Firebase.',
    });
  }
}

async function enforceModuleAndQuota(
  actor: VerifiedActor,
  module: AIModuleKey
): Promise<{
  allowed: boolean;
  status?: number;
  code?: string;
  message?: string;
  settings: typeof DEFAULT_AI_SETTINGS;
  usedToday: number;
  limit: number;
}> {
  const settings = await loadAiSettings(actor.token);

  if (!settings.enabled && actor.role !== 'admin') {
    return {
      allowed: false,
      status: 403,
      code: 'AI_DISABLED',
      message: 'O módulo CrediControl AI foi temporariamente desabilitado pelo administrador.',
      settings,
      usedToday: 0,
      limit: 0,
    };
  }

  if (actor.role === 'employee') {
    if (module === 'settings' || module === 'financial' || module === 'reports') {
      if (module === 'settings' || !settings.allowEmployeeModules.includes(module)) {
        return {
          allowed: false,
          status: 403,
          code: 'MODULE_RESTRICTED',
          message: 'Este recurso do CrediControl AI é restrito ao perfil Administrador.',
          settings,
          usedToday: 0,
          limit: 0,
        };
      }
    } else if (!settings.allowEmployeeModules.includes(module)) {
      return {
        allowed: false,
        status: 403,
        code: 'MODULE_RESTRICTED',
        message: 'O administrador desativou o acesso de funcionários a este módulo de IA.',
        settings,
        usedToday: 0,
        limit: 0,
      };
    }
  }

  const limit =
    actor.role === 'admin' ? settings.dailyRequestLimitAdmin : settings.dailyRequestLimitEmployee;
  const usedToday = await countTodayRequests(actor.uid, actor.token);

  if (usedToday >= limit) {
    return {
      allowed: false,
      status: 429,
      code: 'DAILY_LIMIT_REACHED',
      message: `Limite diário de ${limit} requisições de IA atingido para seu perfil hoje.`,
      settings,
      usedToday,
      limit,
    };
  }

  return { allowed: true, settings, usedToday, limit };
}

async function runOpenAIJson<T>(params: {
  actor: VerifiedActor;
  module: AIModuleKey;
  instructions: string;
  userPrompt: string;
  schemaName: string;
  schema: Record<string, unknown>;
  settings: typeof DEFAULT_AI_SETTINGS;
  imageDataUrl?: string;
}): Promise<{ data: T; model: string; usage: { input: number; output: number; total: number } }> {
  const client = getOpenAIClient();
  if (!client) {
    throw Object.assign(
      new Error('OPENAI_API_KEY não configurada no servidor.'),
      { httpStatus: 503, code: 'OPENAI_NOT_CONFIGURED' }
    );
  }

  const inputPayload: any = params.imageDataUrl
    ? [
        {
          role: 'user',
          content: [
            { type: 'input_text', text: params.userPrompt },
            { type: 'input_image', image_url: params.imageDataUrl, detail: 'high' },
          ],
        },
      ]
    : params.userPrompt;

  try {
    const response = await client.responses.create({
      model: params.settings.model,
      instructions: params.instructions,
      input: inputPayload,
      temperature: params.settings.temperature,
      max_output_tokens: params.settings.maxOutputTokens,
      text: {
        format: {
          type: 'json_schema',
          name: params.schemaName,
          strict: true,
          schema: params.schema,
        },
      },
    });

    const inputTokens = response.usage?.input_tokens ?? 0;
    const outputTokens = response.usage?.output_tokens ?? 0;
    const totalTokens = response.usage?.total_tokens ?? inputTokens + outputTokens;

    const rawText = response.output_text || '{}';
    const parsed = JSON.parse(rawText) as T;

    await recordUsageLog(
      params.actor,
      params.module,
      params.settings.model,
      inputTokens,
      outputTokens,
      totalTokens,
      true
    );

    return {
      data: parsed,
      model: params.settings.model,
      usage: { input: inputTokens, output: outputTokens, total: totalTokens },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro desconhecido ao chamar OpenAI API.';
    await recordUsageLog(params.actor, params.module, params.settings.model, 0, 0, 0, false, msg);
    throw Object.assign(new Error(msg), { httpStatus: 502, code: 'OPENAI_API_ERROR' });
  }
}

// ============================================================================
// Express App & AI Routes
// ============================================================================
async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '15mb' }));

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

  const aiRouter = express.Router();

  // Origin guard for /api/ai
  aiRouter.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin) {
      try {
        const parsed = new URL(origin);
        const hostHeader = String(req.headers.host || '').toLowerCase();
        const isSameHost = parsed.host.toLowerCase() === hostHeader;
        const isTrustedDomain =
          parsed.hostname === 'localhost' ||
          parsed.hostname === '127.0.0.1' ||
          parsed.hostname.endsWith('.run.app') ||
          parsed.hostname.endsWith('.web.app') ||
          parsed.hostname.endsWith('.firebaseapp.com') ||
          parsed.hostname.endsWith('.aistudio.google.com') ||
          parsed.hostname.endsWith('.googleusercontent.com');

        if (!isSameHost && !isTrustedDomain) {
          res.status(403).json({ code: 'FORBIDDEN_ORIGIN', message: 'Origem não autorizada.' });
          return;
        }
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Authorization, Content-Type, X-Recaptcha-Token, X-Firebase-AppCheck'
        );
      } catch {
        res.status(400).json({ code: 'INVALID_ORIGIN', message: 'Cabeçalho Origin inválido.' });
        return;
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Status route requires verified Firebase Auth actor
  aiRouter.get('/status', requireAiActor, async (req: RequestWithActor, res: Response) => {
    const actor = req.actor!;
    const settings = await loadAiSettings(actor.token);
    const usedToday = await countTodayRequests(actor.uid, actor.token);
    const limit =
      actor.role === 'admin' ? settings.dailyRequestLimitAdmin : settings.dailyRequestLimitEmployee;

    res.json({
      authenticated: true,
      authorized: true,
      role: actor.role,
      userEmail: actor.email,
      openAiConfigured: Boolean(process.env.OPENAI_API_KEY?.trim()),
      firestoreConnected: true,
      dailyRequestsUsed: usedToday,
      dailyRequestLimit: limit,
      settings,
    });
  });

  // 1. Assistant Chat + Persistent History
  aiRouter.post('/chat', requireAiActor, async (req: RequestWithActor, res: Response) => {
    const actor = req.actor!;
    const check = await enforceModuleAndQuota(actor, 'assistant');
    if (!check.allowed) {
      res.status(check.status || 403).json({ code: check.code, message: check.message });
      return;
    }

    const { message, conversationId, portfolioSnapshot, history } = req.body || {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ code: 'BAD_REQUEST', message: 'Mensagem é obrigatória.' });
      return;
    }

    const openaiClient = getOpenAIClient();
    if (!openaiClient) {
      res.status(503).json({
        code: 'OPENAI_NOT_CONFIGURED',
        message: 'OPENAI_API_KEY não configurada no servidor.',
      });
      return;
    }

    const cleanMessage = check.settings.maskPiiBeforeAI
      ? sanitizeCpfInText(message.trim())
      : message.trim();

    const safeSnapshot =
      actor.role === 'admin'
        ? portfolioSnapshot
        : portfolioSnapshot
          ? {
              referenceDate: portfolioSnapshot.referenceDate,
              emprestimosAtivos: portfolioSnapshot.emprestimosAtivos,
              emprestimosEmAtraso: portfolioSnapshot.emprestimosEmAtraso,
              emprestimosVencendoHoje: portfolioSnapshot.emprestimosVencendoHoje,
              totalClientes: portfolioSnapshot.totalClientes,
            }
          : null;

    const instructions = [
      'Você é o CrediControl AI, assistente financeiro e operacional oficial do sistema CrediControl (Gestão de Empréstimos).',
      'Responda sempre em Português do Brasil, de forma objetiva, clara, ética e baseada exclusivamente nos dados fornecidos pelo sistema.',
      'NUNCA invente números financeiros nem recalcule juros por conta própria; interprete apenas os indicadores calculados pelo sistema.',
      `Perfil do usuário atual: ${actor.role === 'admin' ? 'Administrador (acesso completo a análises financeiras)' : 'Funcionário Operacional (restrito a apoio operacional, sem visão gerencial de lucros globais)'}.`,
      safeSnapshot ? `Resumo determinístico atual do sistema: ${JSON.stringify(safeSnapshot)}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const pastMessages: Array<{ role: 'user' | 'assistant'; content: string }> = Array.isArray(history)
      ? history
          .slice(-8)
          .filter(
            (m: any) =>
              (m?.role === 'user' || m?.role === 'assistant') && typeof m?.content === 'string'
          )
          .map((m: any) => ({
            role: m.role,
            content: check.settings.maskPiiBeforeAI ? sanitizeCpfInText(m.content) : m.content,
          }))
      : [];

    const inputItems = [...pastMessages, { role: 'user' as const, content: cleanMessage }];

    try {
      const response = await openaiClient.responses.create({
        model: check.settings.model,
        instructions,
        input: inputItems,
        temperature: check.settings.temperature,
        max_output_tokens: check.settings.maxOutputTokens,
      });

      const replyText =
        response.output_text?.trim() || 'Não foi possível gerar resposta neste momento.';
      const inputTokens = response.usage?.input_tokens ?? 0;
      const outputTokens = response.usage?.output_tokens ?? 0;
      const totalTokens = response.usage?.total_tokens ?? inputTokens + outputTokens;

      await recordUsageLog(
        actor,
        'assistant',
        check.settings.model,
        inputTokens,
        outputTokens,
        totalTokens,
        true
      );

      // Persist conversation in Firestore
      const nowIso = new Date().toISOString();
      const requestedConvId =
        typeof conversationId === 'string' && conversationId.trim()
          ? conversationId.trim()
          : '';
      if (requestedConvId && !SAFE_ID_REGEX.test(requestedConvId)) {
        res.status(400).json({
          code: 'BAD_REQUEST',
          message: 'Identificador de conversa inválido.',
        });
        return;
      }
      const convId =
        requestedConvId || `conv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

      let existingMessages: any[] = [];
      let existingCreatedAt = nowIso;
      let existingTitle = cleanMessage.slice(0, 60);

      try {
        const existingConv = await firestoreGetDoc('ai_conversations', convId, actor.token);
        if (existingConv) {
          if (existingConv.userId && existingConv.userId !== actor.uid && actor.role !== 'admin') {
            res.status(403).json({
              code: 'FORBIDDEN',
              message: 'Sem permissão para gravar nesta conversa.',
            });
            return;
          }
          existingMessages = Array.isArray(existingConv.messages) ? existingConv.messages : [];
          existingCreatedAt = String(existingConv.createdAt || nowIso);
          existingTitle = String(existingConv.title || existingTitle);
        }
      } catch {
        // New conversation
      }

      const updatedMessages = [
        ...existingMessages,
        {
          id: `msg_u_${Date.now()}`,
          role: 'user',
          content: cleanMessage,
          timestamp: nowIso,
          module: 'assistant',
        },
        {
          id: `msg_a_${Date.now() + 1}`,
          role: 'assistant',
          content: replyText,
          timestamp: new Date().toISOString(),
          module: 'assistant',
          tokensUsed: totalTokens,
        },
      ].slice(-40);

      const conversationPayload = {
        id: convId,
        userId: actor.uid,
        userEmail: actor.email,
        userName: actor.name,
        userRole: actor.role,
        title: existingTitle,
        module: 'assistant',
        messages: updatedMessages,
        createdAt: existingCreatedAt,
        updatedAt: new Date().toISOString(),
      };

      await firestoreSetDoc('ai_conversations', convId, conversationPayload, actor.token);

      res.json({
        reply: replyText,
        conversation: conversationPayload,
        usage: { inputTokens, outputTokens, totalTokens },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao consultar OpenAI.';
      console.error('[AI /chat] Error:', msg);
      await recordUsageLog(actor, 'assistant', check.settings.model, 0, 0, 0, false, 'OPENAI_API_ERROR');
      res.status(502).json({
        code: 'OPENAI_API_ERROR',
        message: 'Falha ao consultar o serviço de inteligência artificial.',
      });
    }
  });

  // 2. Financial Portfolio Analysis (Admin by default)
  aiRouter.post(
    '/financial-analysis',
    requireAiActor,
    async (req: RequestWithActor, res: Response) => {
      const actor = req.actor!;
      const check = await enforceModuleAndQuota(actor, 'financial');
      if (!check.allowed) {
        res.status(check.status || 403).json({ code: check.code, message: check.message });
        return;
      }

      const { metrics } = req.body || {};
      if (!metrics || typeof metrics !== 'object') {
        res.status(400).json({ code: 'BAD_REQUEST', message: 'Indicadores financeiros ausentes.' });
        return;
      }

      try {
        const result = await runOpenAIJson({
          actor,
          module: 'financial',
          settings: check.settings,
          instructions:
            'Você é um analista financeiro sênior especializado em carteiras de microcrédito e empréstimos no Brasil. Interprete rigorosamente os números já calculados pelo sistema (não invente números novos). Responda em Português do Brasil.',
          userPrompt: `Analise os indicadores financeiros abaixo (calculados determinísticamente pelo CrediControl) e forneça uma interpretação gerencial clara:\n${JSON.stringify(
            metrics
          )}`,
          schemaName: 'financial_analysis',
          schema: {
            type: 'object',
            additionalProperties: false,
            required: [
              'resumoExecutivo',
              'interpretacaoIndicadores',
              'pontosAtencao',
              'recomendacoesPraticas',
              'saudeCarteira',
            ],
            properties: {
              resumoExecutivo: { type: 'string' },
              interpretacaoIndicadores: { type: 'array', items: { type: 'string' } },
              pontosAtencao: { type: 'array', items: { type: 'string' } },
              recomendacoesPraticas: { type: 'array', items: { type: 'string' } },
              saudeCarteira: { type: 'string', enum: ['saudavel', 'atencao', 'critica'] },
            },
          },
        });

        res.json({ result: result.data, model: result.model, usage: result.usage });
      } catch (err: any) {
        res
          .status(err.httpStatus || 502)
          .json({ code: err.code || 'AI_ERROR', message: err.message });
      }
    }
  );

  // 3. Loan Risk & Collection Analysis
  aiRouter.post('/loan-analysis', requireAiActor, async (req: RequestWithActor, res: Response) => {
    const actor = req.actor!;
    const check = await enforceModuleAndQuota(actor, 'loans');
    if (!check.allowed) {
      res.status(check.status || 403).json({ code: check.code, message: check.message });
      return;
    }

    const { loanId, loanContext } = req.body || {};
    if (!loanId || !loanContext) {
      res.status(400).json({ code: 'BAD_REQUEST', message: 'Dados do empréstimo são obrigatórios.' });
      return;
    }

    try {
      const result = await runOpenAIJson({
        actor,
        module: 'loans',
        settings: check.settings,
        instructions:
          'Você é um especialista em análise de risco e recuperação de crédito do CrediControl. Avalie o contrato e recomende ações práticas de cobrança ou regularização com base apenas nos números fornecidos.',
        userPrompt: `Analise o empréstimo abaixo:\n${JSON.stringify(loanContext)}`,
        schemaName: 'loan_analysis',
        schema: {
          type: 'object',
          additionalProperties: false,
          required: [
            'loanId',
            'resumoContrato',
            'riscoInadimplencia',
            'analiseFinanceira',
            'planoAcaoRecomendado',
          ],
          properties: {
            loanId: { type: 'string' },
            resumoContrato: { type: 'string' },
            riscoInadimplencia: { type: 'string', enum: ['baixo', 'medio', 'alto'] },
            analiseFinanceira: { type: 'string' },
            planoAcaoRecomendado: { type: 'array', items: { type: 'string' } },
          },
        },
      });

      res.json({ result: result.data, model: result.model, usage: result.usage });
    } catch (err: any) {
      res
        .status(err.httpStatus || 502)
        .json({ code: err.code || 'AI_ERROR', message: err.message });
    }
  });

  // 4. Client Credit Profile Analysis
  aiRouter.post('/client-analysis', requireAiActor, async (req: RequestWithActor, res: Response) => {
    const actor = req.actor!;
    const check = await enforceModuleAndQuota(actor, 'clients');
    if (!check.allowed) {
      res.status(check.status || 403).json({ code: check.code, message: check.message });
      return;
    }

    const { clientId, clientContext } = req.body || {};
    if (!clientId || !clientContext) {
      res.status(400).json({ code: 'BAD_REQUEST', message: 'Dados do cliente são obrigatórios.' });
      return;
    }

    const sanitizedContext = check.settings.maskPiiBeforeAI
      ? { ...clientContext, cpf: maskCpf(clientContext.cpf) }
      : clientContext;

    try {
      const result = await runOpenAIJson({
        actor,
        module: 'clients',
        settings: check.settings,
        instructions:
          'Você é um analista de crédito do CrediControl. Avalie o histórico de empréstimos e pagamentos do cliente para orientar decisões responsáveis de concessão ou renovação de crédito.',
        userPrompt: `Analise o perfil do cliente:\n${JSON.stringify(sanitizedContext)}`,
        schemaName: 'client_analysis',
        schema: {
          type: 'object',
          additionalProperties: false,
          required: [
            'clientId',
            'perfilPagador',
            'nivelConfianca',
            'historicoResumo',
            'recomendacoesCredito',
          ],
          properties: {
            clientId: { type: 'string' },
            perfilPagador: { type: 'string' },
            nivelConfianca: { type: 'string', enum: ['alto', 'medio', 'baixo'] },
            historicoResumo: { type: 'string' },
            recomendacoesCredito: { type: 'array', items: { type: 'string' } },
          },
        },
      });

      res.json({ result: result.data, model: result.model, usage: result.usage });
    } catch (err: any) {
      res
        .status(err.httpStatus || 502)
        .json({ code: err.code || 'AI_ERROR', message: err.message });
    }
  });

  // 5. Smart Executive/Operational Report Generator
  aiRouter.post('/smart-report', requireAiActor, async (req: RequestWithActor, res: Response) => {
    const actor = req.actor!;
    const check = await enforceModuleAndQuota(actor, 'reports');
    if (!check.allowed) {
      res.status(check.status || 403).json({ code: check.code, message: check.message });
      return;
    }

    const { reportType, periodLabel, metrics, highlights } = req.body || {};
    if (!metrics) {
      res.status(400).json({ code: 'BAD_REQUEST', message: 'Dados do relatório são obrigatórios.' });
      return;
    }

    try {
      const result = await runOpenAIJson({
        actor,
        module: 'reports',
        settings: check.settings,
        instructions:
          'Você gera relatórios executivos profissionais em Português do Brasil para gestão de carteira de empréstimos CrediControl. Utilize exclusivamente os números fornecidos.',
        userPrompt: `Tipo de relatório: ${reportType || 'Executivo'}\nPeríodo: ${periodLabel || 'Atual'}\nIndicadores: ${JSON.stringify(
          metrics
        )}\nDestaques adicionais: ${JSON.stringify(highlights || {})}`,
        schemaName: 'smart_report',
        schema: {
          type: 'object',
          additionalProperties: false,
          required: [
            'titulo',
            'periodoReferencia',
            'resumoExecutivo',
            'secoes',
            'conclusaoGerencial',
          ],
          properties: {
            titulo: { type: 'string' },
            periodoReferencia: { type: 'string' },
            resumoExecutivo: { type: 'string' },
            secoes: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['titulo', 'conteudo', 'destaques'],
                properties: {
                  titulo: { type: 'string' },
                  conteudo: { type: 'string' },
                  destaques: { type: 'array', items: { type: 'string' } },
                },
              },
            },
            conclusaoGerencial: { type: 'string' },
          },
        },
      });

      res.json({ result: result.data, model: result.model, usage: result.usage });
    } catch (err: any) {
      res
        .status(err.httpStatus || 502)
        .json({ code: err.code || 'AI_ERROR', message: err.message });
    }
  });

  // 6. Smart Document Scanner Analysis (Vision + LGPD PII minimization)
  aiRouter.post('/scanner-analysis', requireAiActor, async (req: RequestWithActor, res: Response) => {
    const actor = req.actor!;
    const check = await enforceModuleAndQuota(actor, 'scanner');
    if (!check.allowed) {
      res.status(check.status || 403).json({ code: check.code, message: check.message });
      return;
    }

    const { imageDataUrl, documentHint, clientFirstName } = req.body || {};
    if (
      typeof imageDataUrl !== 'string' ||
      !IMAGE_DATA_URL_REGEX.test(imageDataUrl) ||
      imageDataUrl.length > MAX_IMAGE_DATA_URL_LENGTH
    ) {
      res.status(400).json({
        code: 'BAD_REQUEST',
        message: 'Envie uma imagem válida (JPEG, PNG ou WEBP até 10MB) em Data URL para análise.',
      });
      return;
    }

    const piiRule = check.settings.maskPiiBeforeAI
      ? 'LGPD: Caso identifique CPF completo ou número de RG na imagem, mascare os dígitos centrais no texto de saída (ex: 123.***.***-00) e evite transcrever senhas ou dados bancários sensíveis completos.'
      : 'Extraia os dados principais do documento com precisão para conferência cadastral.';

    try {
      const result = await runOpenAIJson({
        actor,
        module: 'scanner',
        settings: check.settings,
        imageDataUrl,
        instructions: `Você é o leitor inteligente de documentos do CrediControl (contratos assinados, RG/CNH, comprovantes de residência). Analise a imagem enviada e extraia um resumo estruturado em Português do Brasil. ${piiRule}`,
        userPrompt: `Classifique e analise este documento digitalizado.${
          documentHint ? ` Tipo sugerido pelo operador: ${documentHint}.` : ''
        }${clientFirstName ? ` Primeiro nome do cliente: ${clientFirstName}.` : ''}`,
        schemaName: 'scanner_analysis',
        schema: {
          type: 'object',
          additionalProperties: false,
          required: [
            'tipoDocumentoIdentificado',
            'confiancaLeitura',
            'resumoDocumento',
            'dadosExtraidos',
            'alertasValidacao',
            'recomendacaoArmazenamento',
          ],
          properties: {
            tipoDocumentoIdentificado: { type: 'string' },
            confiancaLeitura: { type: 'string', enum: ['alta', 'media', 'baixa'] },
            resumoDocumento: { type: 'string' },
            dadosExtraidos: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['campo', 'valor'],
                properties: {
                  campo: { type: 'string' },
                  valor: { type: 'string' },
                },
              },
            },
            alertasValidacao: { type: 'array', items: { type: 'string' } },
            recomendacaoArmazenamento: { type: 'string' },
          },
        },
      });

      res.json({ result: result.data, model: result.model, usage: result.usage });
    } catch (err: any) {
      res
        .status(err.httpStatus || 502)
        .json({ code: err.code || 'AI_ERROR', message: err.message });
    }
  });

  // 7. Collection Assistant (Draft messages only — NEVER auto-sends)
  aiRouter.post(
    '/collection-message',
    requireAiActor,
    async (req: RequestWithActor, res: Response) => {
      const actor = req.actor!;
      const check = await enforceModuleAndQuota(actor, 'collection');
      if (!check.allowed) {
        res.status(check.status || 403).json({ code: check.code, message: check.message });
        return;
      }

      const { scenario, tone, loanContext } = req.body || {};
      if (!scenario || !loanContext) {
        res.status(400).json({
          code: 'BAD_REQUEST',
          message: 'Cenário e contexto do empréstimo são obrigatórios.',
        });
        return;
      }

      const chosenTone = tone || check.settings.collectionTone || 'profissional';

      try {
        const result = await runOpenAIJson({
          actor,
          module: 'collection',
          settings: check.settings,
          instructions:
            'Você redige rascunhos de mensagens de cobrança respeitosas e claras para WhatsApp conforme o Código de Defesa do Consumidor brasileiro. Nunca faça ameaças ou constrangimentos. As mensagens são apenas sugestões para revisão humana (nunca enviadas automaticamente).',
          userPrompt: `Gere um rascunho de mensagem para o cenário "${scenario}" com tom "${chosenTone}". Dados do contrato:\n${JSON.stringify(
            loanContext
          )}`,
          schemaName: 'collection_draft',
          schema: {
            type: 'object',
            additionalProperties: false,
            required: [
              'scenario',
              'mensagemPrincipal',
              'mensagemAlternativa',
              'orientacaoAbordagem',
              'avisoSeguranca',
            ],
            properties: {
              scenario: {
                type: 'string',
                enum: ['lembrete', 'vencimento', 'parcela_atrasada', 'negociacao'],
              },
              mensagemPrincipal: { type: 'string' },
              mensagemAlternativa: { type: 'string' },
              orientacaoAbordagem: { type: 'string' },
              avisoSeguranca: { type: 'string' },
            },
          },
        });

        res.json({ result: result.data, model: result.model, usage: result.usage });
      } catch (err: any) {
        res
          .status(err.httpStatus || 502)
          .json({ code: err.code || 'AI_ERROR', message: err.message });
      }
    }
  );

  // 8. Conversations History (List / Delete)
  aiRouter.get('/conversations', requireAiActor, async (req: RequestWithActor, res: Response) => {
    const actor = req.actor!;
    try {
      const docs =
        actor.role === 'admin'
          ? await firestoreListDocs('ai_conversations', actor.token, 100)
          : await firestoreQueryByUserId('ai_conversations', actor.uid, actor.token, 100);
      const filtered = docs
        .filter((d) => actor.role === 'admin' || d.userId === actor.uid)
        .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
      res.json({ conversations: filtered });
    } catch (err) {
      console.error('[AI /conversations] Error:', err instanceof Error ? err.message : String(err));
      res.status(500).json({
        code: 'FIRESTORE_ERROR',
        message: 'Erro ao listar histórico de conversas.',
      });
    }
  });

  aiRouter.delete(
    '/conversations/:id',
    requireAiActor,
    async (req: RequestWithActor, res: Response) => {
      const actor = req.actor!;
      const id = String(req.params.id || '').trim();
      if (!SAFE_ID_REGEX.test(id)) {
        res.status(400).json({ code: 'BAD_REQUEST', message: 'ID da conversa inválido.' });
        return;
      }
      try {
        await firestoreDeleteDoc('ai_conversations', id, actor.token);
        res.json({ deleted: true, id });
      } catch (err) {
        console.error('[AI DELETE /conversations] Error:', err instanceof Error ? err.message : String(err));
        res.status(403).json({
          code: 'FORBIDDEN',
          message: 'Sem permissão para excluir esta conversa.',
        });
      }
    }
  );

  // 9. AI Settings (GET for authenticated, PUT strictly Admin)
  aiRouter.get('/settings', requireAiActor, async (req: RequestWithActor, res: Response) => {
    const actor = req.actor!;
    const settings = await loadAiSettings(actor.token);
    res.json({ settings });
  });

  aiRouter.put('/settings', requireAiActor, async (req: RequestWithActor, res: Response) => {
    const actor = req.actor!;
    if (actor.role !== 'admin') {
      res.status(403).json({
        code: 'ADMIN_ONLY',
        message: 'Apenas o Administrador pode alterar as configurações do CrediControl AI.',
      });
      return;
    }

    const current = await loadAiSettings(actor.token);
    const body = req.body || {};

    const allowedModels = ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini'];
    const allowedTones = ['amigavel', 'profissional', 'firme', 'negociacao'];
    const allowedEmpModules = [
      'assistant',
      'financial',
      'loans',
      'clients',
      'reports',
      'scanner',
      'collection',
    ];

    const updated = {
      id: 'config',
      enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
      model: allowedModels.includes(body.model) ? body.model : current.model,
      temperature:
        typeof body.temperature === 'number'
          ? Math.max(0, Math.min(1, body.temperature))
          : current.temperature,
      maxOutputTokens:
        typeof body.maxOutputTokens === 'number'
          ? Math.max(250, Math.min(4000, Math.round(body.maxOutputTokens)))
          : current.maxOutputTokens,
      dailyRequestLimitAdmin:
        typeof body.dailyRequestLimitAdmin === 'number'
          ? Math.max(10, Math.min(2000, Math.round(body.dailyRequestLimitAdmin)))
          : current.dailyRequestLimitAdmin,
      dailyRequestLimitEmployee:
        typeof body.dailyRequestLimitEmployee === 'number'
          ? Math.max(5, Math.min(500, Math.round(body.dailyRequestLimitEmployee)))
          : current.dailyRequestLimitEmployee,
      maskPiiBeforeAI:
        typeof body.maskPiiBeforeAI === 'boolean'
          ? body.maskPiiBeforeAI
          : current.maskPiiBeforeAI,
      collectionTone: allowedTones.includes(body.collectionTone)
        ? body.collectionTone
        : current.collectionTone,
      allowEmployeeModules: Array.isArray(body.allowEmployeeModules)
        ? body.allowEmployeeModules.filter((m: unknown) => allowedEmpModules.includes(String(m)))
        : current.allowEmployeeModules,
      updatedAt: new Date().toISOString(),
      updatedBy: actor.email,
    };

    try {
      await firestoreSetDoc('ai_settings', 'config', updated, actor.token);
      res.json({ settings: updated });
    } catch (err) {
      console.error('[AI PUT /settings] Error:', err instanceof Error ? err.message : String(err));
      res.status(500).json({
        code: 'FIRESTORE_ERROR',
        message: 'Erro ao salvar configurações do módulo de IA.',
      });
    }
  });

  // 10. Usage Logs
  aiRouter.get('/usage', requireAiActor, async (req: RequestWithActor, res: Response) => {
    const actor = req.actor!;
    try {
      const docs =
        actor.role === 'admin'
          ? await firestoreListDocs('ai_usage_logs', actor.token, 200)
          : await firestoreQueryByUserId('ai_usage_logs', actor.uid, actor.token, 200);
      const filtered = docs
        .filter((l) => actor.role === 'admin' || l.userId === actor.uid)
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      res.json({ logs: filtered });
    } catch (err) {
      console.error('[AI /usage] Error:', err instanceof Error ? err.message : String(err));
      res.status(500).json({
        code: 'FIRESTORE_ERROR',
        message: 'Erro ao listar consumo de IA.',
      });
    }
  });

  app.use('/api/ai', aiRouter);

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
    const projectID = params.projectID || FIREBASE_PROJECT_ID || 'credicontrol-53d11';
    const recaptchaKey =
      params.recaptchaKey ||
      process.env.VITE_RECAPTCHA_SITE_KEY?.trim() ||
      (firebaseConfig as { recaptchaSiteKey?: string }).recaptchaSiteKey?.trim() ||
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
