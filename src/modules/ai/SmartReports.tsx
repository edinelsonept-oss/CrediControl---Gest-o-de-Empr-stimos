import React, { useState } from 'react';
import { FileText, Sparkles, RefreshCw, AlertCircle, Copy, Check } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { aiService } from '../../services/aiService';
import { AISmartReportResult, SystemFinancialMetricsSnapshot } from '../../types/ai';

interface SmartReportsProps {
  metrics: SystemFinancialMetricsSnapshot;
  onUsageUpdated: () => void;
}

export const SmartReports: React.FC<SmartReportsProps> = ({ metrics, onUsageUpdated }) => {
  const { currentUser, loans, clients } = useApp();
  const [reportType, setReportType] = useState<'executivo' | 'inadimplencia' | 'operacional'>(
    currentUser.role === 'admin' ? 'executivo' : 'operacional'
  );
  const [periodLabel, setPeriodLabel] = useState('Mês Atual');
  const [result, setResult] = useState<AISmartReportResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleGenerate = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const payloadMetrics =
        currentUser.role === 'admin'
          ? metrics
          : {
              referenceDate: metrics.referenceDate,
              emprestimosAtivos: metrics.emprestimosAtivos,
              emprestimosEmAtraso: metrics.emprestimosEmAtraso,
              emprestimosVencendoHoje: metrics.emprestimosVencendoHoje,
              totalClientes: metrics.totalClientes,
            };

      const res = await aiService.generateSmartReport({
        reportType,
        periodLabel,
        metrics: payloadMetrics,
        highlights: {
          totalContratos: loans.length,
          totalClientes: clients.length,
          perfilSolicitante: currentUser.role,
        },
      });
      setResult(res.result);
      onUsageUpdated();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao gerar relatório inteligente.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyReport = async () => {
    if (!result) return;
    const text = [
      `${result.titulo} (${result.periodoReferencia})`,
      '',
      `RESUMO EXECUTIVO:\n${result.resumoExecutivo}`,
      ...result.secoes.map(
        (s) =>
          `\n${s.titulo.toUpperCase()}:\n${s.conteudo}\nDestaques:\n${s.destaques
            .map((d) => `- ${d}`)
            .join('\n')}`
      ),
      `\nCONCLUSÃO:\n${result.conclusaoGerencial}`,
    ].join('\n');
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#171717] border border-neutral-800 rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-white font-['Outfit'] flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#8BCF00]" />
            Relatórios Inteligentes CrediControl
          </h3>
          <p className="text-xs text-neutral-400 mt-0.5">
            Gera relatórios narrativos gerenciais ou operacionais a partir dos números reais do
            sistema.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5 space-y-1.5">
            <label className="text-xs font-semibold text-neutral-300">Tipo de Relatório</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as any)}
              className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#8BCF00] rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
            >
              {currentUser.role === 'admin' && (
                <option value="executivo">Relatório Executivo Financeiro (Admin)</option>
              )}
              {currentUser.role === 'admin' && (
                <option value="inadimplencia">Relatório de Inadimplência e Recuperação</option>
              )}
              <option value="operacional">Relatório Operacional de Carteira</option>
            </select>
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <label className="text-xs font-semibold text-neutral-300">Período de Referência</label>
            <input
              type="text"
              value={periodLabel}
              onChange={(e) => setPeriodLabel(e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#8BCF00] rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isLoading}
              className="w-full bg-[#8BCF00] hover:bg-[#9DE000] disabled:opacity-50 text-black font-bold text-xs px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Gerando...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" /> Gerar Relatório
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-[#FF3B30]/10 border border-[#FF3B30]/30 text-xs text-[#FF3B30] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {result && (
        <div className="bg-[#171717] border border-neutral-800 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-4">
            <div>
              <h4 className="text-lg font-bold text-white font-['Outfit']">{result.titulo}</h4>
              <p className="text-xs text-neutral-400">Período: {result.periodoReferencia}</p>
            </div>
            <button
              type="button"
              onClick={handleCopyReport}
              className="px-3.5 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs text-white font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#8BCF00]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado!' : 'Copiar Texto'}
            </button>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
            <p className="text-xs font-bold text-[#8BCF00] mb-1">Resumo Executivo</p>
            <p className="text-xs text-neutral-200 leading-relaxed">{result.resumoExecutivo}</p>
          </div>

          <div className="space-y-3">
            {result.secoes.map((sec, idx) => (
              <div
                key={idx}
                className="bg-neutral-900/70 border border-neutral-800 rounded-xl p-4 space-y-2"
              >
                <p className="text-xs font-bold text-white">{sec.titulo}</p>
                <p className="text-xs text-neutral-300 leading-relaxed">{sec.conteudo}</p>
                {sec.destaques.length > 0 && (
                  <ul className="space-y-1 text-xs text-neutral-400 list-disc list-inside pt-1">
                    {sec.destaques.map((d, j) => (
                      <li key={j}>{d}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          <div className="bg-[#8BCF00]/10 border border-[#8BCF00]/30 rounded-xl p-4">
            <p className="text-xs font-bold text-[#8BCF00] mb-1">Conclusão Gerencial</p>
            <p className="text-xs text-neutral-100 leading-relaxed">{result.conclusaoGerencial}</p>
          </div>
        </div>
      )}
    </div>
  );
};
