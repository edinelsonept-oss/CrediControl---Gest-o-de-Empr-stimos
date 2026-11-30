import React, { useState } from 'react';
import {
  MessageCircle,
  Sparkles,
  RefreshCw,
  Copy,
  Check,
  AlertCircle,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { aiService } from '../../services/aiService';
import {
  AICollectionDraftResult,
  CollectionMessageTone,
  CollectionScenarioType,
} from '../../types/ai';
import { formatCurrency, formatDate, getLoanFinancialSummary, getTodayIso } from '../../utils/calculations';

interface CollectionAssistantProps {
  onUsageUpdated: () => void;
}

export const CollectionAssistant: React.FC<CollectionAssistantProps> = ({ onUsageUpdated }) => {
  const { loans, settings } = useApp();
  const [selectedLoanId, setSelectedLoanId] = useState<string>(loans[0]?.id || '');
  const [scenario, setScenario] = useState<CollectionScenarioType>('lembrete');
  const [tone, setTone] = useState<CollectionMessageTone>('profissional');
  const [result, setResult] = useState<AICollectionDraftResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'main' | 'alt' | null>(null);

  const selectedLoan = loans.find((l) => l.id === selectedLoanId) || loans[0];
  const today = getTodayIso();
  const summary = selectedLoan
    ? getLoanFinancialSummary(selectedLoan, today, settings.defaultDailyFine)
    : null;

  const handleGenerate = async () => {
    if (!selectedLoan || !summary) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await aiService.generateCollectionDraft({
        scenario,
        tone,
        loanContext: {
          clientName: selectedLoan.clientName,
          remainingBalanceFormatted: formatCurrency(summary.remainingBalance),
          dueDateFormatted: formatDate(selectedLoan.dueDate),
          delayDays: summary.delayDays,
          fineAmountFormatted: formatCurrency(summary.fineAmount),
          companyName: settings.companyName,
        },
      });
      setResult(res.result);
      onUsageUpdated();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao gerar rascunho de cobrança.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = async (text: string, key: 'main' | 'alt') => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const whatsappDigits = (selectedLoan?.clientWhatsapp || selectedLoan?.clientPhone || '').replace(
    /\D/g,
    ''
  );

  return (
    <div className="space-y-5">
      <div className="bg-[#171717] border border-neutral-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white font-['Outfit'] flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-[#8BCF00]" />
              Assistente de Cobrança Inteligente
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Gera sugestões personalizadas de mensagens para revisão humana. Nenhuma mensagem é
              enviada automaticamente.
            </p>
          </div>
          <span className="text-[11px] px-3 py-1.5 rounded-lg bg-[#8BCF00]/10 border border-[#8BCF00]/25 text-[#8BCF00] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" /> Revisão manual obrigatória
          </span>
        </div>

        {loans.length === 0 ? (
          <p className="text-xs text-neutral-400">Nenhum empréstimo cadastrado.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5 space-y-1.5">
              <label className="text-xs font-semibold text-neutral-300">Empréstimo</label>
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
                    {l.clientName} — Venc. {formatDate(l.dueDate)}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 space-y-1.5">
              <label className="text-xs font-semibold text-neutral-300">Cenário</label>
              <select
                value={scenario}
                onChange={(e) => setScenario(e.target.value as CollectionScenarioType)}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#8BCF00] rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
              >
                <option value="lembrete">Lembrete Amigável</option>
                <option value="vencimento">Vencimento Hoje</option>
                <option value="parcela_atrasada">Parcela Atrasada</option>
                <option value="negociacao">Proposta de Negociação</option>
              </select>
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <label className="text-xs font-semibold text-neutral-300">Tom</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as CollectionMessageTone)}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#8BCF00] rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
              >
                <option value="amigavel">Amigável</option>
                <option value="profissional">Profissional</option>
                <option value="firme">Firme</option>
                <option value="negociacao">Negociação</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                onClick={handleGenerate}
                disabled={isLoading || !selectedLoan}
                className="w-full bg-[#8BCF00] hover:bg-[#9DE000] disabled:opacity-50 text-black font-bold text-xs px-3 py-2.5 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isLoading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>Gerar</span>
              </button>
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-[#171717] border border-neutral-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#8BCF00]">Mensagem Sugerida Principal</h4>
              <button
                type="button"
                onClick={() => handleCopy(result.mensagemPrincipal, 'main')}
                className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs text-white flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'main' ? (
                  <Check className="w-3.5 h-3.5 text-[#8BCF00]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedKey === 'main' ? 'Copiada' : 'Copiar'}
              </button>
            </div>
            <p className="text-xs text-neutral-200 whitespace-pre-wrap bg-neutral-900 border border-neutral-800 rounded-xl p-3.5 leading-relaxed">
              {result.mensagemPrincipal}
            </p>
            {whatsappDigits.length >= 10 && (
              <a
                href={`https://wa.me/55${whatsappDigits}?text=${encodeURIComponent(
                  result.mensagemPrincipal
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8BCF00] hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir rascunho no WhatsApp para revisão manual
              </a>
            )}
          </div>

          <div className="bg-[#171717] border border-neutral-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">Opção Alternativa</h4>
              <button
                type="button"
                onClick={() => handleCopy(result.mensagemAlternativa, 'alt')}
                className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs text-white flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'alt' ? (
                  <Check className="w-3.5 h-3.5 text-[#8BCF00]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedKey === 'alt' ? 'Copiada' : 'Copiar'}
              </button>
            </div>
            <p className="text-xs text-neutral-300 whitespace-pre-wrap bg-neutral-900 border border-neutral-800 rounded-xl p-3.5 leading-relaxed">
              {result.mensagemAlternativa}
            </p>
            <div className="text-[11px] text-neutral-400 space-y-1">
              <p>
                <span className="font-semibold text-neutral-200">Orientação:</span>{' '}
                {result.orientacaoAbordagem}
              </p>
              <p className="text-amber-400">{result.avisoSeguranca}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
