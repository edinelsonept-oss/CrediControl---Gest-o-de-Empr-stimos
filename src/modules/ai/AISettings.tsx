import React, { useEffect, useState } from 'react';
import {
  Settings,
  Save,
  RefreshCw,
  Shield,
  Activity,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { aiService } from '../../services/aiService';
import { AIModuleKey, AISettings as AISettingsType, AIUsageLog } from '../../types/ai';

interface AISettingsProps {
  onSettingsUpdated: () => void;
}

const EMPLOYEE_TOGGLEABLE_MODULES: Array<{
  key: Exclude<AIModuleKey, 'settings'>;
  label: string;
}> = [
  { key: 'assistant', label: 'Assistente IA (Chat)' },
  { key: 'loans', label: 'Análise de Empréstimos' },
  { key: 'clients', label: 'Análise de Clientes' },
  { key: 'scanner', label: 'Scanner Inteligente' },
  { key: 'collection', label: 'Assistente de Cobrança' },
  { key: 'reports', label: 'Relatórios Operacionais' },
  { key: 'financial', label: 'Análise Financeira Global' },
];

export const AISettings: React.FC<AISettingsProps> = ({ onSettingsUpdated }) => {
  const [form, setForm] = useState<AISettingsType | null>(null);
  const [usageLogs, setUsageLogs] = useState<AIUsageLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [settingsData, logsData] = await Promise.all([
        aiService.getSettings(),
        aiService.listUsageLogs(),
      ]);
      setForm(settingsData);
      setUsageLogs(logsData);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Erro ao carregar configurações de IA.' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (aiService.hasFirebaseUser()) {
      loadData();
    } else {
      setIsLoading(false);
    }
  }, []);

  const toggleEmployeeModule = (modKey: Exclude<AIModuleKey, 'settings'>) => {
    if (!form) return;
    const exists = form.allowEmployeeModules.includes(modKey);
    const next = exists
      ? form.allowEmployeeModules.filter((m) => m !== modKey)
      : [...form.allowEmployeeModules, modKey];
    setForm({ ...form, allowEmployeeModules: next });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setIsSaving(true);
    setFeedback(null);
    try {
      const updated = await aiService.updateSettings(form);
      setForm(updated);
      setFeedback({ type: 'success', text: 'Configurações do CrediControl AI salvas no Firestore.' });
      onSettingsUpdated();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Erro ao salvar configurações.' });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="bg-[#171717] border border-neutral-800 rounded-2xl p-8 flex items-center justify-center gap-2 text-xs text-neutral-400">
        <RefreshCw className="w-4 h-4 animate-spin text-[#8BCF00]" />
        Carregando configurações administrativas da IA...
      </div>
    );
  }

  if (!form) {
    return (
      <div className="bg-[#171717] border border-neutral-800 rounded-2xl p-6 text-xs text-neutral-400">
        Faça login como Administrador via Firebase Auth para gerenciar as configurações de IA.
      </div>
    );
  }

  const totalTokensConsumed = usageLogs.reduce((acc, l) => acc + (l.totalTokens || 0), 0);

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSave}
        className="bg-[#171717] border border-neutral-800 rounded-2xl p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-4">
          <div>
            <h3 className="text-base font-bold text-white font-['Outfit'] flex items-center gap-2">
              <Settings className="w-5 h-5 text-[#8BCF00]" />
              Configurações Administrativas — CrediControl AI
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              A chave da OpenAI é gerenciada exclusivamente no backend (Google Secret Manager /
              variável de servidor). Nunca exibida ou editada no navegador.
            </p>
          </div>
          <span className="text-[11px] px-3 py-1.5 rounded-lg bg-[#8BCF00]/10 border border-[#8BCF00]/25 text-[#8BCF00] flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" /> Controle Exclusivo Admin
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-neutral-300">Status do Módulo IA</label>
            <select
              value={form.enabled ? 'true' : 'false'}
              onChange={(e) => setForm({ ...form, enabled: e.target.value === 'true' })}
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
            >
              <option value="true">Ativado para o Sistema</option>
              <option value="false">Desativado Temporariamente</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-neutral-300">Modelo OpenAI</label>
            <select
              value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value as any })}
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
            >
              <option value="gpt-4.1-mini">gpt-4.1-mini (Rápido e Econômico)</option>
              <option value="gpt-4.1">gpt-4.1 (Alta Precisão)</option>
              <option value="gpt-4o-mini">gpt-4o-mini (Multimodal Compacto)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-neutral-300">Tom Padrão de Cobrança</label>
            <select
              value={form.collectionTone}
              onChange={(e) => setForm({ ...form, collectionTone: e.target.value as any })}
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
            >
              <option value="amigavel">Amigável</option>
              <option value="profissional">Profissional</option>
              <option value="firme">Firme</option>
              <option value="negociacao">Negociação</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-neutral-300">
              Temperatura ({form.temperature})
            </label>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={form.temperature}
              onChange={(e) => setForm({ ...form, temperature: parseFloat(e.target.value) })}
              className="w-full accent-[#8BCF00]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-neutral-300">
              Limite Diário (Admin)
            </label>
            <input
              type="number"
              min={10}
              max={2000}
              value={form.dailyRequestLimitAdmin}
              onChange={(e) =>
                setForm({ ...form, dailyRequestLimitAdmin: Number(e.target.value) || 200 })
              }
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-neutral-300">
              Limite Diário (Funcionário)
            </label>
            <input
              type="number"
              min={5}
              max={500}
              value={form.dailyRequestLimitEmployee}
              onChange={(e) =>
                setForm({ ...form, dailyRequestLimitEmployee: Number(e.target.value) || 50 })
              }
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
            />
          </div>
        </div>

        <div className="space-y-2.5">
          <label className="flex items-center gap-2 text-xs text-neutral-200 cursor-pointer">
            <input
              type="checkbox"
              checked={form.maskPiiBeforeAI}
              onChange={(e) => setForm({ ...form, maskPiiBeforeAI: e.target.checked })}
              className="accent-[#8BCF00]"
            />
            Mascarar CPF e dados sensíveis antes do envio à OpenAI (Recomendado - LGPD)
          </label>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-neutral-300">
            Módulos liberados para Funcionários Aprovados
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            {EMPLOYEE_TOGGLEABLE_MODULES.map((mod) => (
              <label
                key={mod.key}
                className="flex items-center gap-2 bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-200 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={form.allowEmployeeModules.includes(mod.key)}
                  onChange={() => toggleEmployeeModule(mod.key)}
                  className="accent-[#8BCF00]"
                />
                <span>{mod.label}</span>
              </label>
            ))}
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-[#8BCF00]/10 border border-[#8BCF00]/30 text-[#8BCF00]'
                : 'bg-[#FF3B30]/10 border border-[#FF3B30]/30 text-[#FF3B30]'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="bg-[#8BCF00] hover:bg-[#9DE000] disabled:opacity-50 text-black font-bold text-xs px-5 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer"
          >
            {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Salvar Configurações
          </button>
        </div>
      </form>

      {/* Usage & Token Audit Log */}
      <div className="bg-[#171717] border border-neutral-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-white font-['Outfit'] flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#8BCF00]" />
            Histórico de Consumo & Tokens ({usageLogs.length} registros)
          </h4>
          <span className="text-xs font-semibold text-[#8BCF00]">
            Total acumulado: {totalTokensConsumed.toLocaleString('pt-BR')} tokens
          </span>
        </div>

        {usageLogs.length === 0 ? (
          <p className="text-xs text-neutral-500 py-4">Nenhum uso registrado até o momento.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-800 text-neutral-400">
                  <th className="py-2 pr-3">Data/Hora</th>
                  <th className="py-2 pr-3">Usuário</th>
                  <th className="py-2 pr-3">Módulo</th>
                  <th className="py-2 pr-3">Modelo</th>
                  <th className="py-2 pr-3">Tokens</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/70">
                {usageLogs.slice(0, 25).map((log) => (
                  <tr key={log.id} className="text-neutral-300">
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('pt-BR')}
                    </td>
                    <td className="py-2 pr-3">
                      {log.userName} ({log.userRole})
                    </td>
                    <td className="py-2 pr-3 uppercase text-[11px]">{log.module}</td>
                    <td className="py-2 pr-3">{log.model}</td>
                    <td className="py-2 pr-3">{log.totalTokens}</td>
                    <td className="py-2">
                      <span
                        className={log.success ? 'text-[#8BCF00] font-semibold' : 'text-[#FF3B30]'}
                      >
                        {log.success ? 'OK' : 'Erro'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
