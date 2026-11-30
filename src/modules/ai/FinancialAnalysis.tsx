import React, { useState } from 'react';
import {
  TrendingUp,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { aiService } from '../../services/aiService';
import { AIFinancialAnalysisResult, SystemFinancialMetricsSnapshot } from '../../types/ai';
import { formatCurrency } from '../../utils/calculations';

interface FinancialAnalysisProps {
  metrics: SystemFinancialMetricsSnapshot;
  onUsageUpdated: () => void;
}

export const FinancialAnalysis: React.FC<FinancialAnalysisProps> = ({
  metrics,
  onUsageUpdated,
}) => {
  const [result, setResult] = useState<AIFinancialAnalysisResult | null>(null);
  const [metaInfo, setMetaInfo] = useState<{ model: string; totalTokens: number } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleAnalyze = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await aiService.analyzeFinancialPortfolio(metrics);
      setResult(res.result);
      setMetaInfo({ model: res.model, totalTokens: res.usage.total });
      onUsageUpdated();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao gerar análise financeira.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Deterministic KPIs calculated strictly by the system */}
      <div className="bg-[#171717] border border-neutral-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white font-['Outfit'] flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#8BCF00]" />
              Análise Financeira Inteligente da Carteira
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Os valores abaixo são calculados deterministicamente pelo CrediControl. A OpenAI
              interpreta os indicadores para gerar recomendações estratégicas.
            </p>
          </div>

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={isLoading}
            className="bg-[#8BCF00] hover:bg-[#9DE000] disabled:opacity-50 text-black font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer transition-all"
          >
            {isLoading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" /> Interpretando Carteira...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" /> Gerar Interpretação com IA
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
            <p className="text-[11px] text-neutral-400">Total Emprestado</p>
            <p className="text-base font-bold text-white mt-0.5">
              {formatCurrency(metrics.totalEmprestado)}
            </p>
          </div>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
            <p className="text-[11px] text-neutral-400">Total Recebido</p>
            <p className="text-base font-bold text-[#8BCF00] mt-0.5">
              {formatCurrency(metrics.totalRecebido)}
            </p>
          </div>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
            <p className="text-[11px] text-neutral-400">Saldo Pendente</p>
            <p className="text-base font-bold text-white mt-0.5">
              {formatCurrency(metrics.saldoPendente)}
            </p>
          </div>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3">
            <p className="text-[11px] text-neutral-400">Inadimplência</p>
            <p className="text-base font-bold text-[#FF3B30] mt-0.5">
              {formatCurrency(metrics.totalInadimplencia)} ({metrics.taxaInadimplenciaPercent}%)
            </p>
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
        <div className="bg-[#171717] border border-neutral-800 rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-4">
            <div className="flex items-center gap-2.5">
              {result.saudeCarteira === 'saudavel' ? (
                <CheckCircle2 className="w-5 h-5 text-[#8BCF00]" />
              ) : (
                <AlertTriangle
                  className={`w-5 h-5 ${
                    result.saudeCarteira === 'critica' ? 'text-[#FF3B30]' : 'text-amber-400'
                  }`}
                />
              )}
              <div>
                <h4 className="text-sm font-bold text-white font-['Outfit']">
                  Diagnóstico da Carteira:{' '}
                  <span className="uppercase">{result.saudeCarteira}</span>
                </h4>
                {metaInfo && (
                  <p className="text-[11px] text-neutral-500">
                    Modelo: {metaInfo.model} · Tokens: {metaInfo.totalTokens}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="bg-neutral-900/80 border border-neutral-800 rounded-xl p-4">
            <p className="text-xs font-semibold text-[#8BCF00] mb-1">Resumo Executivo</p>
            <p className="text-xs text-neutral-200 leading-relaxed">{result.resumoExecutivo}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-neutral-900/80 border border-neutral-800 rounded-xl p-4 space-y-2">
              <p className="text-xs font-bold text-white">Interpretação dos Indicadores</p>
              <ul className="space-y-1.5 text-xs text-neutral-300 list-disc list-inside">
                {result.interpretacaoIndicadores.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="bg-neutral-900/80 border border-neutral-800 rounded-xl p-4 space-y-2">
              <p className="text-xs font-bold text-amber-400">Pontos de Atenção</p>
              <ul className="space-y-1.5 text-xs text-neutral-300 list-disc list-inside">
                {result.pontosAtencao.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="bg-neutral-900/80 border border-neutral-800 rounded-xl p-4 space-y-2">
              <p className="text-xs font-bold text-[#8BCF00]">Recomendações Práticas</p>
              <ul className="space-y-1.5 text-xs text-neutral-300 list-disc list-inside">
                {result.recomendacoesPraticas.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
