import React, { useRef, useState } from 'react';
import {
  ScanLine,
  Upload,
  Sparkles,
  RefreshCw,
  AlertCircle,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { aiService } from '../../services/aiService';
import { AIScannerAnalysisResult } from '../../types/ai';

interface SmartScannerProps {
  onUsageUpdated: () => void;
}

export const SmartScanner: React.FC<SmartScannerProps> = ({ onUsageUpdated }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [documentHint, setDocumentHint] = useState('contrato_assinado');
  const [result, setResult] = useState<AIScannerAnalysisResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Selecione uma imagem (JPG, PNG ou WEBP) para leitura inteligente.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageDataUrl(String(reader.result || ''));
      setResult(null);
      setErrorMsg(null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAnalyze = async () => {
    if (!imageDataUrl) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await aiService.analyzeDocumentImage({
        imageDataUrl,
        documentHint,
      });
      setResult(res.result);
      onUsageUpdated();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao analisar documento digitalizado.');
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
              <ScanLine className="w-5 h-5 text-[#8BCF00]" />
              Scanner Inteligente de Documentos (Visão IA)
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Analise contratos assinados, RG/CNH ou comprovantes com extração estruturada e
              proteção de dados sensíveis (LGPD). Também disponível diretamente dentro do Scanner de
              Clientes.
            </p>
          </div>
          <span className="text-[11px] text-[#8BCF00] flex items-center gap-1 bg-[#8BCF00]/10 px-3 py-1.5 rounded-lg border border-[#8BCF00]/25">
            <ShieldCheck className="w-3.5 h-3.5" /> Minimização de PII ativa
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-5 space-y-1.5">
            <label className="text-xs font-semibold text-neutral-300">Categoria Esperada</label>
            <select
              value={documentHint}
              onChange={(e) => setDocumentHint(e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#8BCF00] rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
            >
              <option value="contrato_assinado">Contrato Assinado</option>
              <option value="rg_cnh">RG / CNH</option>
              <option value="comprovante_residencia">Comprovante de Residência</option>
              <option value="outro">Outro Documento</option>
            </select>
          </div>

          <div className="md:col-span-7 flex flex-wrap gap-2.5 md:pt-5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl border border-neutral-700 flex items-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#8BCF00]" />
              {imageDataUrl ? 'Trocar Imagem' : 'Carregar Imagem do Documento'}
            </button>

            <button
              type="button"
              onClick={handleAnalyze}
              disabled={!imageDataUrl || isLoading}
              className="bg-[#8BCF00] hover:bg-[#9DE000] disabled:opacity-50 text-black font-bold text-xs px-5 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Lendo Documento...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" /> Analisar Documento com IA
                </>
              )}
            </button>
          </div>
        </div>

        {imageDataUrl && (
          <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-3 flex justify-center max-h-72 overflow-hidden">
            <img
              src={imageDataUrl}
              alt="Documento para análise IA"
              className="max-h-64 object-contain rounded-xl"
            />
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
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#8BCF00]" />
              <h4 className="text-sm font-bold text-white font-['Outfit']">
                {result.tipoDocumentoIdentificado}
              </h4>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-lg bg-[#8BCF00]/15 text-[#8BCF00] font-semibold uppercase">
              Leitura: {result.confiancaLeitura}
            </span>
          </div>

          <p className="text-xs text-neutral-200 leading-relaxed">{result.resumoDocumento}</p>

          {result.dadosExtraidos.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {result.dadosExtraidos.map((item, idx) => (
                <div
                  key={idx}
                  className="bg-neutral-900 border border-neutral-800 rounded-xl p-3"
                >
                  <p className="text-[11px] text-neutral-400">{item.campo}</p>
                  <p className="text-xs font-semibold text-white mt-0.5">{item.valor}</p>
                </div>
              ))}
            </div>
          )}

          {result.alertasValidacao.length > 0 && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 space-y-1">
              <p className="text-xs font-bold text-amber-400">Alertas de Conferência</p>
              <ul className="text-xs text-amber-200 list-disc list-inside space-y-1">
                {result.alertasValidacao.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-[11px] text-neutral-400">
            Recomendação: {result.recomendacaoArmazenamento}
          </p>
        </div>
      )}
    </div>
  );
};
