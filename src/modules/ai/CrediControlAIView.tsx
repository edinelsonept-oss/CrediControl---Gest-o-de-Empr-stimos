import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  TrendingUp,
  Banknote,
  Users,
  FileText,
  ScanLine,
  MessageCircle,
  Settings,
  Sparkles,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { aiService } from '../../services/aiService';
import { AIBackendStatus, AIModuleKey } from '../../types/ai';
import { computeSystemFinancialMetrics } from '../../utils/aiFinancialMetrics';
import { AssistantChat } from './AssistantChat';
import { FinancialAnalysis } from './FinancialAnalysis';
import { LoanAnalysis } from './LoanAnalysis';
import { ClientAnalysis } from './ClientAnalysis';
import { SmartReports } from './SmartReports';
import { SmartScanner } from './SmartScanner';
import { CollectionAssistant } from './CollectionAssistant';
import { AISettings } from './AISettings';

const TAB_ITEMS: Array<{
  key: AIModuleKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}> = [
  { key: 'assistant', label: 'Assistente IA', icon: Bot },
  { key: 'financial', label: 'Análise Financeira', icon: TrendingUp },
  { key: 'loans', label: 'Empréstimos', icon: Banknote },
  { key: 'clients', label: 'Clientes', icon: Users },
  { key: 'reports', label: 'Relatórios IA', icon: FileText },
  { key: 'scanner', label: 'Scanner IA', icon: ScanLine },
  { key: 'collection', label: 'Cobrança IA', icon: MessageCircle },
  { key: 'settings', label: 'Configurações IA', icon: Settings, adminOnly: true },
];

export const CrediControlAIView: React.FC = () => {
  const { currentUser, loans, clients, settings } = useApp();
  const [activeAiTab, setActiveAiTab] = useState<AIModuleKey>('assistant');
  const [backendStatus, setBackendStatus] = useState<AIBackendStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const metrics = useMemo(
    () => computeSystemFinancialMetrics(loans, clients, settings.defaultDailyFine),
    [loans, clients, settings.defaultDailyFine]
  );

  const refreshStatus = useCallback(async () => {
    if (!aiService.hasFirebaseUser()) {
      setBackendStatus(null);
      setStatusError(
        'Sessão Firebase Auth ausente neste acesso. Entre com Google (ou conta Firebase autenticada) para habilitar chamadas ao CrediControl AI.'
      );
      return;
    }

    try {
      const status = await aiService.getStatus();
      setBackendStatus(status);
      setStatusError(null);
    } catch (err: any) {
      setStatusError(err?.message || 'Não foi possível validar o módulo CrediControl AI.');
    }
  }, []);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  const visibleTabs = TAB_ITEMS.filter((item) => {
    if (currentUser.role === 'admin') return true;
    if (item.adminOnly) return false;
    const allowed = backendStatus?.settings?.allowEmployeeModules || [
      'assistant',
      'loans',
      'clients',
      'scanner',
      'collection',
    ];
    return allowed.includes(item.key);
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#171717] border border-neutral-800 rounded-3xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#8BCF00] text-black flex items-center justify-center shadow-[0_0_20px_rgba(139,207,0,0.25)] shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white font-['Outfit']">
              CrediControl AI
            </h2>
            <p className="text-xs text-neutral-400">
              Inteligência Artificial integrada com OpenAI, Firebase Auth e Cloud Firestore
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {backendStatus ? (
            <>
              <span className="px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-200 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#8BCF00]" />
                {backendStatus.role === 'admin' ? 'Administrador' : 'Funcionário'}
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-300">
                Uso hoje: {backendStatus.dailyRequestsUsed}/{backendStatus.dailyRequestLimit}
              </span>
              <span
                className={`px-3 py-1.5 rounded-xl border font-semibold ${
                  backendStatus.openAiConfigured
                    ? 'bg-[#8BCF00]/15 border-[#8BCF00]/30 text-[#8BCF00]'
                    : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                }`}
              >
                {backendStatus.openAiConfigured
                  ? `OpenAI Ativa (${backendStatus.settings.model})`
                  : 'OpenAI Pendente no Servidor'}
              </span>
            </>
          ) : null}
        </div>
      </div>

      {/* Warning if Firebase Auth token missing or backend error */}
      {statusError && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <span>{statusError}</span>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 bg-[#171717] border border-neutral-800 rounded-2xl p-2">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeAiTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveAiTab(tab.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#8BCF00] text-black shadow-sm'
                  : 'text-neutral-400 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active AI Module */}
      <div>
        {activeAiTab === 'assistant' && (
          <AssistantChat metrics={metrics} onUsageUpdated={refreshStatus} />
        )}
        {activeAiTab === 'financial' && (
          <FinancialAnalysis metrics={metrics} onUsageUpdated={refreshStatus} />
        )}
        {activeAiTab === 'loans' && <LoanAnalysis onUsageUpdated={refreshStatus} />}
        {activeAiTab === 'clients' && <ClientAnalysis onUsageUpdated={refreshStatus} />}
        {activeAiTab === 'reports' && (
          <SmartReports metrics={metrics} onUsageUpdated={refreshStatus} />
        )}
        {activeAiTab === 'scanner' && <SmartScanner onUsageUpdated={refreshStatus} />}
        {activeAiTab === 'collection' && (
          <CollectionAssistant onUsageUpdated={refreshStatus} />
        )}
        {activeAiTab === 'settings' && currentUser.role === 'admin' && (
          <AISettings onSettingsUpdated={refreshStatus} />
        )}
      </div>
    </div>
  );
};
