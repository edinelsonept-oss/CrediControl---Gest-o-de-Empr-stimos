import { auth } from '../lib/firebase';
import {
  AIBackendStatus,
  AIClientAnalysisResult,
  AICollectionDraftResult,
  AIConversation,
  AIFinancialAnalysisResult,
  AILoanAnalysisResult,
  AIScannerAnalysisResult,
  AISettings,
  AISmartReportResult,
  AIUsageLog,
  CollectionMessageTone,
  CollectionScenarioType,
  SystemFinancialMetricsSnapshot,
} from '../types/ai';

const ENV_FUNCTIONS_BASE = (
  ((import.meta as any).env?.VITE_AI_FUNCTIONS_BASE_URL as string | undefined) || ''
)
  .trim()
  .replace(/\/$/, '');

const AI_API_BASE = ENV_FUNCTIONS_BASE || '/api/ai';

export class AIServiceError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = 'AI_ERROR') {
    super(message);
    this.name = 'AIServiceError';
    this.status = status;
    this.code = code;
  }
}

async function getFirebaseBearerToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new AIServiceError(
      'Sessão Firebase Auth não encontrada. Entre com Google ou conta Firebase autenticada para utilizar o CrediControl AI.',
      401,
      'FIREBASE_AUTH_REQUIRED'
    );
  }
  return user.getIdToken();
}

async function aiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await getFirebaseBearerToken();
  const resp = await fetch(`${AI_API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  const contentType = resp.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await resp.json()
    : { message: await resp.text() };

  if (!resp.ok) {
    throw new AIServiceError(
      data?.message || `Falha na requisição CrediControl AI (${resp.status}).`,
      resp.status,
      data?.code || 'AI_REQUEST_FAILED'
    );
  }

  return data as T;
}

export const aiService = {
  hasFirebaseUser(): boolean {
    return Boolean(auth.currentUser);
  },

  async getStatus(): Promise<AIBackendStatus> {
    return aiRequest<AIBackendStatus>('/status', { method: 'GET' });
  },

  async sendChatMessage(params: {
    message: string;
    conversationId?: string;
    portfolioSnapshot?: SystemFinancialMetricsSnapshot | null;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  }): Promise<{
    reply: string;
    conversation: AIConversation;
    usage: { inputTokens: number; outputTokens: number; totalTokens: number };
  }> {
    return aiRequest('/chat', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async analyzeFinancialPortfolio(metrics: SystemFinancialMetricsSnapshot): Promise<{
    result: AIFinancialAnalysisResult;
    model: string;
    usage: { input: number; output: number; total: number };
  }> {
    return aiRequest('/financial-analysis', {
      method: 'POST',
      body: JSON.stringify({ metrics }),
    });
  },

  async analyzeLoan(
    loanId: string,
    loanContext: Record<string, unknown>
  ): Promise<{
    result: AILoanAnalysisResult;
    model: string;
    usage: { input: number; output: number; total: number };
  }> {
    return aiRequest('/loan-analysis', {
      method: 'POST',
      body: JSON.stringify({ loanId, loanContext }),
    });
  },

  async analyzeClient(
    clientId: string,
    clientContext: Record<string, unknown>
  ): Promise<{
    result: AIClientAnalysisResult;
    model: string;
    usage: { input: number; output: number; total: number };
  }> {
    return aiRequest('/client-analysis', {
      method: 'POST',
      body: JSON.stringify({ clientId, clientContext }),
    });
  },

  async generateSmartReport(params: {
    reportType: string;
    periodLabel: string;
    metrics: SystemFinancialMetricsSnapshot | Record<string, unknown>;
    highlights?: Record<string, unknown>;
  }): Promise<{
    result: AISmartReportResult;
    model: string;
    usage: { input: number; output: number; total: number };
  }> {
    return aiRequest('/smart-report', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async analyzeDocumentImage(params: {
    imageDataUrl: string;
    documentHint?: string;
    clientFirstName?: string;
  }): Promise<{
    result: AIScannerAnalysisResult;
    model: string;
    usage: { input: number; output: number; total: number };
  }> {
    return aiRequest('/scanner-analysis', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async generateCollectionDraft(params: {
    scenario: CollectionScenarioType;
    tone?: CollectionMessageTone;
    loanContext: Record<string, unknown>;
  }): Promise<{
    result: AICollectionDraftResult;
    model: string;
    usage: { input: number; output: number; total: number };
  }> {
    return aiRequest('/collection-message', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async listConversations(): Promise<AIConversation[]> {
    const res = await aiRequest<{ conversations: AIConversation[] }>('/conversations', {
      method: 'GET',
    });
    return res.conversations || [];
  },

  async deleteConversation(id: string): Promise<void> {
    await aiRequest(`/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async getSettings(): Promise<AISettings> {
    const res = await aiRequest<{ settings: AISettings }>('/settings', { method: 'GET' });
    return res.settings;
  },

  async updateSettings(settings: Partial<AISettings>): Promise<AISettings> {
    const res = await aiRequest<{ settings: AISettings }>('/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
    return res.settings;
  },

  async listUsageLogs(): Promise<AIUsageLog[]> {
    const res = await aiRequest<{ logs: AIUsageLog[] }>('/usage', { method: 'GET' });
    return res.logs || [];
  },
};
