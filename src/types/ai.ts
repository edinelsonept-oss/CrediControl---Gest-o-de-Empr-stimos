export type AIModuleKey =
  | 'assistant'
  | 'financial'
  | 'loans'
  | 'clients'
  | 'reports'
  | 'scanner'
  | 'collection'
  | 'settings';

export type CollectionMessageTone = 'amigavel' | 'profissional' | 'firme' | 'negociacao';

export type CollectionScenarioType =
  | 'lembrete'
  | 'vencimento'
  | 'parcela_atrasada'
  | 'negociacao';

export interface AISettings {
  id: 'config';
  enabled: boolean;
  model: 'gpt-4.1-mini' | 'gpt-4.1' | 'gpt-4o-mini';
  temperature: number;
  maxOutputTokens: number;
  dailyRequestLimitAdmin: number;
  dailyRequestLimitEmployee: number;
  maskPiiBeforeAI: boolean;
  collectionTone: CollectionMessageTone;
  allowEmployeeModules: Exclude<AIModuleKey, 'settings'>[];
  updatedAt: string;
  updatedBy?: string;
}

export interface AIConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  module: AIModuleKey;
  tokensUsed?: number;
}

export interface AIConversation {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  userRole: 'admin' | 'employee';
  title: string;
  module: AIModuleKey;
  messages: AIConversationMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface AIUsageLog {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  userRole: 'admin' | 'employee';
  module: AIModuleKey;
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  success: boolean;
  errorMessage?: string;
  createdAt: string;
  dateKey: string; // YYYY-MM-DD
}

export interface AIBackendStatus {
  authenticated: boolean;
  authorized: boolean;
  role: 'admin' | 'employee' | null;
  userEmail: string | null;
  openAiConfigured: boolean;
  firestoreConnected: boolean;
  dailyRequestsUsed: number;
  dailyRequestLimit: number;
  settings: AISettings;
  reason?: string;
}

export interface SystemFinancialMetricsSnapshot {
  referenceDate: string;
  currentMonthKey: string;
  receitaMensal: number;
  lucroMensal: number;
  jurosRecebidos: number;
  totalEmprestado: number;
  totalRecebido: number;
  saldoPendente: number;
  totalInadimplencia: number;
  taxaInadimplenciaPercent: number;
  emprestimosAtivos: number;
  emprestimosQuitados: number;
  emprestimosEmAtraso: number;
  emprestimosVencendoHoje: number;
  totalClientes: number;
  monthlyHistory: {
    key: string;
    name: string;
    fullName: string;
    emprestado: number;
    recebido: number;
    lucro: number;
  }[];
}

export interface AIFinancialAnalysisResult {
  resumoExecutivo: string;
  interpretacaoIndicadores: string[];
  pontosAtencao: string[];
  recomendacoesPraticas: string[];
  saudeCarteira: 'saudavel' | 'atencao' | 'critica';
}

export interface AILoanAnalysisResult {
  loanId: string;
  resumoContrato: string;
  riscoInadimplencia: 'baixo' | 'medio' | 'alto';
  analiseFinanceira: string;
  planoAcaoRecomendado: string[];
}

export interface AIClientAnalysisResult {
  clientId: string;
  perfilPagador: string;
  nivelConfianca: 'alto' | 'medio' | 'baixo';
  historicoResumo: string;
  recomendacoesCredito: string[];
}

export interface AISmartReportResult {
  titulo: string;
  periodoReferencia: string;
  resumoExecutivo: string;
  secoes: {
    titulo: string;
    conteudo: string;
    destaques: string[];
  }[];
  conclusaoGerencial: string;
}

export interface AIScannerAnalysisResult {
  tipoDocumentoIdentificado: string;
  confiancaLeitura: 'alta' | 'media' | 'baixa';
  resumoDocumento: string;
  dadosExtraidos: {
    campo: string;
    valor: string;
  }[];
  alertasValidacao: string[];
  recomendacaoArmazenamento: string;
}

export interface AICollectionDraftResult {
  scenario: CollectionScenarioType;
  mensagemPrincipal: string;
  mensagemAlternativa: string;
  orientacaoAbordagem: string;
  avisoSeguranca: string;
}
