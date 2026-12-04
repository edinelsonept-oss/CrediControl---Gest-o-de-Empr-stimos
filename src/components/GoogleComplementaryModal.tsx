import React, { useState } from 'react';
import {
  User,
  Phone,
  MapPin,
  Calendar,
  X,
  AlertCircle,
  FileText,
  ShieldCheck,
  Building,
} from 'lucide-react';
import {
  isAllowedFullNameChar,
  normalizeFullName,
  sanitizeFullNameInput,
  sanitizeFullNamePaste,
  validateCpf,
  validateEmployeeFullName,
} from '../utils/securityValidator';

interface GoogleComplementaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  googleData: {
    uid?: string;
    name: string;
    email: string;
    avatarUrl?: string;
  };
  onSubmit: (data: {
    uid?: string;
    name: string;
    email: string;
    phone: string;
    cpf: string;
    address: string;
    city: string;
    birthDate: string;
    avatarUrl?: string;
  }) => Promise<void>;
}

export const GoogleComplementaryModal: React.FC<GoogleComplementaryModalProps> = ({
  isOpen,
  onClose,
  googleData,
  onSubmit,
}) => {
  const [fullName, setFullName] = useState(() => sanitizeFullNameInput(googleData.name || '', false));
  const [phone, setPhone] = useState('');
  const [cpf, setCpf] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Salinópolis');
  const [birthDate, setBirthDate] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const nameCheck = validateEmployeeFullName(fullName);
    if (!nameCheck.isValid) {
      setError(nameCheck.error || 'Nome completo inválido.');
      return;
    }

    const phoneDigits = phone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      setError('Por favor informe um telefone / WhatsApp válido com DDD.');
      return;
    }

    if (!validateCpf(cpf)) {
      setError('CPF inválido. Informe os 11 dígitos de um CPF válido.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        uid: googleData.uid,
        name: nameCheck.normalizedName,
        email: googleData.email,
        phone: phone.trim(),
        cpf: cpf.trim(),
        address: address.trim() || 'Não informado',
        city: city.trim() || 'Salinópolis',
        birthDate: birthDate.trim() || 'Não informado',
        avatarUrl: googleData.avatarUrl,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Erro ao enviar cadastro.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#060A14]/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#111A2E] border border-[#253659] rounded-3xl p-6 sm:p-7 w-full max-w-lg shadow-2xl space-y-5 animate-fadeIn font-['Plus_Jakarta_Sans',sans-serif]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#253659] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#17223B] border border-[#253659] text-[#F7F2E8] flex items-center justify-center font-bold">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#F7F2E8] font-['Outfit']">
                Finalizar Cadastro de Funcionário
              </h3>
              <p className="text-xs text-[#A7B3C9]">
                Dados vinculados à sua Conta Google
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#A7B3C9] hover:text-[#F7F2E8] rounded-lg hover:bg-[#17223B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Google User Profile Snippet */}
        <div className="flex items-center gap-3 bg-[#0D1527] border border-[#253659] p-3 rounded-2xl">
          <img
            src={
              googleData.avatarUrl ||
              'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80'
            }
            alt={googleData.name}
            className="w-11 h-11 rounded-full object-cover border border-[#3B5180] shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[#F7F2E8] truncate">{googleData.name}</p>
            <p className="text-xs text-[#A7B3C9] font-mono truncate">{googleData.email}</p>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#17223B] text-[#9BB0D9] border border-[#2C3E66] uppercase tracking-wider shrink-0">
            Google
          </span>
        </div>

        {error && (
          <div className="p-3 bg-[#2C1822] border border-[#5A2B39] rounded-xl text-[#EB8F8F] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#C5CEDF] flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#A7B3C9]" /> Nome Completo *
            </label>
            <input
              type="text"
              required
              value={fullName}
              onKeyDown={(e) => {
                if (e.ctrlKey || e.metaKey || e.altKey) return;
                if (e.key === 'Dead' || e.key === 'Process' || e.key === 'Unidentified') return;
                if (e.key.length === 1 && !isAllowedFullNameChar(e.key)) {
                  e.preventDefault();
                }
              }}
              onChange={(e) => {
                const isComposing = (e.nativeEvent as InputEvent)?.isComposing ?? false;
                setFullName(sanitizeFullNameInput(e.target.value, isComposing));
              }}
              onCompositionEnd={(e) => {
                setFullName(sanitizeFullNameInput(e.currentTarget.value, false));
              }}
              onPaste={(e) => {
                e.preventDefault();
                const pasted = e.clipboardData?.getData('text') || '';
                const next = sanitizeFullNamePaste(
                  fullName,
                  pasted,
                  e.currentTarget.selectionStart,
                  e.currentTarget.selectionEnd
                );
                setFullName(next);
              }}
              onBlur={() => setFullName((prev) => normalizeFullName(prev))}
              placeholder="Ex: Carlos Oliveira"
              className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F2E8] placeholder-[#7C8AA6] outline-none transition-all"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#C5CEDF] flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[#A7B3C9]" /> Telefone / WhatsApp *
              </label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(91) 98888-0000"
                className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F2E8] placeholder-[#7C8AA6] outline-none transition-all"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#C5CEDF] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#A7B3C9]" /> CPF *
              </label>
              <input
                type="text"
                required
                value={cpf}
                onChange={(e) => setCpf(e.target.value)}
                placeholder="000.000.000-00"
                className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F2E8] placeholder-[#7C8AA6] outline-none transition-all"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#C5CEDF] flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#A7B3C9]" /> Endereço Completo
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Rua, número, bairro..."
              className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F2E8] placeholder-[#7C8AA6] outline-none transition-all"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#C5CEDF] flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5 text-[#A7B3C9]" /> Cidade
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Salinópolis"
                className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F2E8] placeholder-[#7C8AA6] outline-none transition-all"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#C5CEDF] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#A7B3C9]" /> Data de Nascimento
              </label>
              <input
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F2E8] outline-none transition-all"
              />
            </div>
          </div>

          <p className="text-[11px] text-[#A7B3C9] leading-relaxed pt-1">
            Seu cadastro será registrado no Cloud Firestore e enviado para aprovação do Administrador.
          </p>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-[#253659]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#A7B3C9] hover:text-[#F7F2E8] hover:bg-[#17223B] transition-all cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="bg-[#8BCF00] hover:bg-[#9BE00A] text-[#0B1120] font-extrabold px-5 py-2.5 rounded-xl text-xs shadow-lg shadow-[#060A14]/40 transition-all cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Enviando...' : 'Enviar Solicitação de Cadastro'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
