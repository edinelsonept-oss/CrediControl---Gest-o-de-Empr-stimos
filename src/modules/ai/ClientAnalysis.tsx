import React, { useState } from 'react';
import { Users, Sparkles, RefreshCw, AlertCircle, UserCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { aiService } from '../../services/aiService';
import { AIClientAnalysisResult } from '../../types/ai';
import { maskSensitiveCpf } from '../../utils/aiFinancialMetrics';
import { formatCurrency, getLoanFinancialSummary, getTodayIso } from '../../utils/calculations';

interface ClientAnalysisProps {
  onUsageUpdated: () => void;
}

export const ClientAnalysis: React.FC<ClientAnalysisProps> = ({ onUsageUpdated }) => {
  const { clients, loans, settings } = useApp();
  const [selectedClientId, setSelectedClientId] = useState<string>(clients[0]?.id || '');
  const [result, setResult] = useState<AIClientAnalysisResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedClient = clients.find((c) => c.id === selectedClientId) || clients[0];
  const clientLoans = selectedClient ? loans.filter((l) => l.clientId === selectedClient.id) : [];
  const today = getTodayIso();

  const handleAnalyze = async () => {
    if (!selectedClient) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const loanSummaries = clientLoans.map((l) => {
        const s = getLoanFinancialSummary(l, today, settings.defaultDailyFine);
        return {
          loanDate: l.loanDate,
          dueDate: l.dueDate,
          principalAmount: l.principalAmount,
          totalPaid: s.totalPaid,
          remainingBalance: s.remainingBalance,
          delayDays: s.delayDays,
          status: s.status,
        };
      });

      const res = await aiService.analyzeClient(selectedClient.id, {
        clientId: selectedClient.id,
        fullName: selectedClient.fullName,
        cpf: maskSensitiveCpf(selectedClient.cpf),
        city: selectedClient.address?.city || '',
        documentsCount: selectedClient.documents?.length || 0,
        totalLoans: loanSummaries.length,
        loans: loanSummaries,
      });
      setResult(res.result);
      onUsageUpdated();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao analisar perfil do cliente.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#171717] border border-neutral-800 rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-white font-['Outfit'] flex items-center gap-2">
            <Users className="w-5 h-5 text-[#8BCF00]" />
            Análise de Perfil de Crédito do Cliente
          </h3>
          <p className="text-xs text-neutral-400 mt-0.5">
            Avaliação comportamental baseada no histórico de contratos e pagamentos (CPF mascarado por
            segurança LGPD).
          </p>
        </div>

        {clients.length === 0 ? (
          <p className="text-xs text-neutral-400">Nenhum cliente cadastrado.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-8 space-y-1.5">
              <label className="text-xs font-semibold text-neutral-300">Selecionar Cliente</label>
              <select
                value={selectedClient?.id || ''}
                onChange={(e) => {
                  setSelectedClientId(e.target.value);
                  setResult(null);
                }}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#8BCF00] rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} — CPF {maskSensitiveCpf(c.cpf)}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-4">
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={isLoading || !selectedClient}
                className="w-full bg-[#8BCF00] hover:bg-[#9DE000] disabled:opacity-50 text-black font-bold text-xs px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" /> Avaliando...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" /> Analisar Cliente
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {selectedClient && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
              <p className="text-[11px] text-neutral-400">Contratos</p>
              <p className="text-sm font-bold text-white">{clientLoans.length}</p>
            </div>
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
              <p className="text-[11px] text-neutral-400">Documentos Anexados</p>
              <p className="text-sm font-bold text-white">{selectedClient.documents?.length || 0}</p>
            </div>
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
              <p className="text-[11px] text-neutral-400">Total Emprestado</p>
              <p className="text-sm font-bold text-[#8BCF00]">
                {formatCurrency(
                  clientLoans.reduce((sum, l) => sum + (Number(l.principalAmount) || 0), 0)
                )}
              </p>
            </div>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-[#FF3B30]/10 border border-[#FF3B30]/30 text-xs text-[#FF3B30] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {result && (
        <div className="bg-[#171717] border border-neutral-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
            <h4 className="text-sm font-bold text-white font-['Outfit'] flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#8BCF00]" />
              {result.perfilPagador}
            </h4>
            <span
              className={`text-xs font-bold px-3 py-1 rounded-lg uppercase ${
                result.nivelConfianca === 'alto'
                  ? 'bg-[#8BCF00]/15 text-[#8BCF00]'
                  : result.nivelConfianca === 'medio'
                    ? 'bg-amber-500/15 text-amber-400'
                    : 'bg-[#FF3B30]/15 text-[#FF3B30]'
              }`}
            >
              Confiança {result.nivelConfianca}
            </span>
          </div>

          <p className="text-xs text-neutral-200 leading-relaxed">{result.historicoResumo}</p>

          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 space-y-2">
            <p className="text-xs font-bold text-[#8BCF00]">Recomendações de Crédito</p>
            <ul className="space-y-1.5 text-xs text-neutral-300 list-disc list-inside">
              {result.recomendacoesCredito.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
