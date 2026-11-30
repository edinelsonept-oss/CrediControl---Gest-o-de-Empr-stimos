import React, { useState } from 'react';
import { Banknote, Sparkles, RefreshCw, AlertCircle, ShieldAlert } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { aiService } from '../../services/aiService';
import { AILoanAnalysisResult } from '../../types/ai';
import { formatCurrency, formatDate, getLoanFinancialSummary, getTodayIso } from '../../utils/calculations';

interface LoanAnalysisProps {
  onUsageUpdated: () => void;
}

export const LoanAnalysis: React.FC<LoanAnalysisProps> = ({ onUsageUpdated }) => {
  const { loans, settings } = useApp();
  const [selectedLoanId, setSelectedLoanId] = useState<string>(loans[0]?.id || '');
  const [result, setResult] = useState<AILoanAnalysisResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const today = getTodayIso();
  const selectedLoan = loans.find((l) => l.id === selectedLoanId) || loans[0];
  const summary = selectedLoan
    ? getLoanFinancialSummary(selectedLoan, today, settings.defaultDailyFine)
    : null;

  const handleAnalyze = async () => {
    if (!selectedLoan || !summary) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await aiService.analyzeLoan(selectedLoan.id, {
        loanId: selectedLoan.id,
        clientName: selectedLoan.clientName,
        principalAmount: selectedLoan.principalAmount,
        interestRatePercent: selectedLoan.interestRatePercent,
        totalOriginalAmount: selectedLoan.totalOriginalAmount,
        totalPaid: summary.totalPaid,
        remainingBalance: summary.remainingBalance,
        delayDays: summary.delayDays,
        fineAmount: summary.fineAmount,
        status: summary.status,
        loanDate: selectedLoan.loanDate,
        dueDate: selectedLoan.dueDate,
        paymentFrequency: selectedLoan.paymentFrequency,
        paymentsCount: selectedLoan.payments?.length || 0,
      });
      setResult(res.result);
      onUsageUpdated();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao analisar contrato.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#171717] border border-neutral-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white font-['Outfit'] flex items-center gap-2">
              <Banknote className="w-5 h-5 text-[#8BCF00]" />
              Análise de Risco de Empréstimo
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Selecione um contrato para avaliação de risco, atraso e plano de recuperação.
            </p>
          </div>
        </div>

        {loans.length === 0 ? (
          <p className="text-xs text-neutral-400">Nenhum empréstimo cadastrado no sistema.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-8 space-y-1.5">
              <label className="text-xs font-semibold text-neutral-300">Contrato / Cliente</label>
              <select
                value={selectedLoan?.id || ''}
                onChange={(e) => {
                  setSelectedLoanId(e.target.value);
                  setResult(null);
                }}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#8BCF00] rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
              >
                {loans.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.clientName} — Principal {formatCurrency(l.principalAmount)} (Venc.{' '}
                    {formatDate(l.dueDate)})
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-4">
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={isLoading || !selectedLoan}
                className="w-full bg-[#8BCF00] hover:bg-[#9DE000] disabled:opacity-50 text-black font-bold text-xs px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" /> Analisando...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" /> Analisar Empréstimo
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {selectedLoan && summary && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
              <p className="text-[11px] text-neutral-400">Saldo Restante</p>
              <p className="text-sm font-bold text-white">{formatCurrency(summary.remainingBalance)}</p>
            </div>
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
              <p className="text-[11px] text-neutral-400">Total Pago</p>
              <p className="text-sm font-bold text-[#8BCF00]">{formatCurrency(summary.totalPaid)}</p>
            </div>
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
              <p className="text-[11px] text-neutral-400">Dias em Atraso</p>
              <p className="text-sm font-bold text-amber-400">{summary.delayDays} dia(s)</p>
            </div>
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
              <p className="text-[11px] text-neutral-400">Multa Acumulada</p>
              <p className="text-sm font-bold text-[#FF3B30]">{formatCurrency(summary.fineAmount)}</p>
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
              <ShieldAlert className="w-4 h-4 text-[#8BCF00]" />
              Avaliação do Contrato
            </h4>
            <span
              className={`text-xs font-bold px-3 py-1 rounded-lg uppercase ${
                result.riscoInadimplencia === 'baixo'
                  ? 'bg-[#8BCF00]/15 text-[#8BCF00]'
                  : result.riscoInadimplencia === 'medio'
                    ? 'bg-amber-500/15 text-amber-400'
                    : 'bg-[#FF3B30]/15 text-[#FF3B30]'
              }`}
            >
              Risco {result.riscoInadimplencia}
            </span>
          </div>

          <div className="space-y-2 text-xs text-neutral-200 leading-relaxed">
            <p className="font-semibold text-white">Resumo do Contrato</p>
            <p>{result.resumoContrato}</p>
            <p className="font-semibold text-white pt-2">Análise Financeira</p>
            <p>{result.analiseFinanceira}</p>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 space-y-2">
            <p className="text-xs font-bold text-[#8BCF00]">Plano de Ação Recomendado</p>
            <ul className="space-y-1.5 text-xs text-neutral-300 list-disc list-inside">
              {result.planoAcaoRecomendado.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
