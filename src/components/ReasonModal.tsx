import React, { useState } from 'react';
import { X, AlertTriangle, XCircle } from 'lucide-react';

interface ReasonModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  title: string;
  subtitle: string;
  actionType: 'deny' | 'suspend';
  employeeName: string;
}

export const ReasonModal: React.FC<ReasonModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  subtitle,
  actionType,
  employeeName,
}) => {
  const [reason, setReason] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(reason.trim());
    setReason('');
  };

  const isDeny = actionType === 'deny';

  return (
    <div className="fixed inset-0 z-50 bg-[#060A14]/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#111A2E] border border-[#253659] rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-5 animate-fadeIn font-['Plus_Jakarta_Sans',sans-serif]">
        <div className="flex items-center justify-between border-b border-[#253659] pb-3">
          <div className="flex items-center gap-2">
            {isDeny ? (
              <XCircle className="w-5 h-5 text-[#EB8F8F]" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-[#E5C67A]" />
            )}
            <h3 className="text-base font-bold text-[#F7F2E8] font-['Outfit']">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#A7B3C9] hover:text-[#F7F2E8] rounded-lg hover:bg-[#17223B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-1">
          <p className="text-xs text-[#C5CEDF]">
            Colaborador afetado: <strong className="text-[#F7F2E8]">{employeeName}</strong>
          </p>
          <p className="text-xs text-[#A7B3C9] leading-relaxed">{subtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#C5CEDF]">
              Motivo da decisão {isDeny ? '(Opcional)' : '(Recomendado)'}
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                isDeny
                  ? 'Ex: Cadastro não reconhecido ou documentação incompleta...'
                  : 'Ex: Suspensão preventiva para auditoria cadastral...'
              }
              className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl p-3 text-xs text-[#F7F2E8] placeholder-[#7C8AA6] outline-none transition-all resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#253659]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#A7B3C9] hover:text-[#F7F2E8] hover:bg-[#17223B] transition-all cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={`font-bold px-5 py-2.5 rounded-xl text-xs transition-all cursor-pointer shadow-md ${
                isDeny
                  ? 'bg-[#9E3535] hover:bg-[#B84040] text-[#F7F2E8]'
                  : 'bg-[#B58934] hover:bg-[#C99B42] text-[#0B1120]'
              }`}
            >
              {isDeny ? 'Confirmar Negativa' : 'Confirmar Suspensão'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
