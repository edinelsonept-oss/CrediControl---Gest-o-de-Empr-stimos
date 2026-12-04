import React from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

interface ConfirmDeleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirmar Exclusão',
  message = 'VOCÊ DESEJA EXCLUIR ESTE EMPRÉSTIMO SE SIM CLIQUE EM (DELETAR) SE NÃO CLIQUE EM (NÃO )',
  confirmLabel = 'DELETAR',
  cancelLabel = 'NÃO',
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#060A14]/85 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#111A2E] border border-[#253659] w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 bg-[#0D1527] border-b border-[#253659] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#2C1822] text-[#EB8F8F] border border-[#5A2B39] flex items-center justify-center font-bold">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#F7F2E8] font-['Outfit']">{title}</h3>
              <p className="text-xs text-[#A7B3C9]">Ação irreversível</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-[#A7B3C9] hover:text-[#F7F2E8] rounded-xl hover:bg-[#17223B] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6">
          <div className="bg-[#0D1527] p-4 rounded-2xl border border-[#253659] text-center">
            <p className="text-sm font-bold text-[#F7F2E8] leading-relaxed uppercase tracking-wide">
              {message}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="w-full bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] font-bold py-3 rounded-xl text-sm transition-all border border-[#253659] cursor-pointer flex items-center justify-center gap-1.5"
            >
              ({cancelLabel})
            </button>

            <button
              type="button"
              onClick={() => {
                onConfirm();
                onClose();
              }}
              className="w-full bg-[#9E3535] hover:bg-[#B84040] text-[#F7F2E8] font-bold py-3 rounded-xl text-sm transition-all shadow-lg shadow-[#060A14]/40 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              ({confirmLabel})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
