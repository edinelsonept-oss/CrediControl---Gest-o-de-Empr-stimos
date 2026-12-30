import React, { useState, useEffect, useCallback } from 'react';
import {
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  AlertTriangle,
  Eye,
  EyeOff,
  Copy,
  Check,
  ExternalLink,
  UserPlus,
  CheckCircle2,
  X,
  ShieldCheck,
  FileText,
  Clock,
} from 'lucide-react';
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  browserPopupRedirectResolver,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { verifyRecaptchaAction } from '../lib/recaptcha';
import { isAuthorizedAdminAccount } from '../config/env';
import { useApp } from '../context/AppContext';
import { EmployeeUser } from '../types';
import { ForgotPasswordModal } from './ForgotPasswordModal';
import { EmployeeStatusModal } from './EmployeeStatusModal';
import { GoogleComplementaryModal } from './GoogleComplementaryModal';
import { logAuditEvent } from '../utils/auditLogger';
import {
  isAllowedFullNameChar,
  normalizeFullName,
  sanitizeFullNameInput,
  sanitizeFullNamePaste,
  validateEmployeeFullName,
} from '../utils/securityValidator';

type LegalModalType = 'privacy' | 'terms' | null;
type LoginMethod = 'google' | 'email';

const LAST_LOGIN_STORAGE_KEY = 'credicontrol_last_login_method';

export const LoginView: React.FC = () => {
  const {
    loginWithCustomUser,
    setIsAuthenticated,
    employees,
    isEmployeeEmailAllowed,
    registerEmployeeApplication,
    employeeNotifications,
    markNotificationAsRead,
    suspendedSessionAlert,
    clearSuspendedSessionAlert,
  } = useApp();

  // Persisted last used login method (shown only after an actual login)
  const [lastLoginMethod, setLastLoginMethod] = useState<LoginMethod | null>(() => {
    try {
      const saved = localStorage.getItem(LAST_LOGIN_STORAGE_KEY);
      if (saved === 'google' || saved === 'email') return saved;
    } catch {
      // Ignore storage access issues
    }
    return null;
  });

  const rememberLoginMethod = useCallback((method: LoginMethod) => {
    setLastLoginMethod(method);
    try {
      localStorage.setItem(LAST_LOGIN_STORAGE_KEY, method);
    } catch {
      // Ignore storage access issues
    }
  }, []);

  // Modals visibility
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [legalModalType, setLegalModalType] = useState<LegalModalType>(null);

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Registration form state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regPhone, setRegPhone] = useState('');
  const [regCpf, setRegCpf] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regCity, setRegCity] = useState('Salinópolis');
  const [regBirthDate, setRegBirthDate] = useState('');

  // Banners & status state
  const [errorMessage, setErrorMessage] = useState('');
  const [modalError, setModalError] = useState('');
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Employee status modal
  const [statusModalEmployee, setStatusModalEmployee] = useState<EmployeeUser | null>(null);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);

  // Google complementary registration modal
  const [googleModalData, setGoogleModalData] = useState<{
    uid?: string;
    name: string;
    email: string;
    avatarUrl?: string;
  } | null>(null);

  const showSuccess = (msg: string) => {
    setSuccessBanner(msg);
    setTimeout(() => setSuccessBanner(null), 5000);
  };

  const resolveGoogleUser = useCallback(
    async (
      googleUser: NonNullable<Awaited<ReturnType<typeof getRedirectResult>>>['user'],
      method: 'google_popup' | 'google_redirect'
    ) => {
      const userGoogleEmail = (googleUser.email || '').trim().toLowerCase();

      // 1. Check administrator authorization first (unified single-screen login)
      const tokenResult = await googleUser.getIdTokenResult(true);
      const isAdminAuthorized = isAuthorizedAdminAccount({
        claims: tokenResult.claims,
        email: googleUser.email,
        emailVerified: googleUser.emailVerified,
      });

      if (isAdminAuthorized) {
        const verifiedEmail = googleUser.email || userGoogleEmail;
        const adminUser = {
          id: googleUser.uid,
          name: googleUser.displayName || 'Administrador',
          email: verifiedEmail,
          role: 'admin' as const,
          avatarUrl: googleUser.photoURL || undefined,
        };
        rememberLoginMethod('google');
        loginWithCustomUser(adminUser);
        await logAuditEvent(adminUser, 'AUTH_LOGIN', 'auth', verifiedEmail || googleUser.uid, {
          method,
          role: 'admin',
          claimVerified: true,
        });
        setIsAuthenticated(true);
        return;
      }

      // 2. Check existing employee profile (Firestore first, then local fallback)
      let employee: EmployeeUser | undefined;
      if (db) {
        try {
          const empSnap = await getDoc(doc(db, 'employees', googleUser.uid));
          if (empSnap.exists()) {
            employee = empSnap.data() as EmployeeUser;
          }
        } catch (err) {
          console.warn('Firestore Google employee lookup note:', err);
        }
      }

      if (employee) {
        if (
          employee.status === 'pending' ||
          employee.status === 'denied' ||
          employee.status === 'suspended' ||
          employee.status === 'inactive'
        ) {
          await auth.signOut().catch(() => {});
          setStatusModalEmployee(employee);
          setIsStatusModalOpen(true);
          return;
        }

        const empUser = {
          id: employee.id || googleUser.uid,
          name: employee.name,
          email: employee.email,
          role: 'employee' as const,
          roleTitle: employee.roleTitle,
          avatarUrl: googleUser.photoURL || employee.avatarUrl || undefined,
        };
        rememberLoginMethod('google');
        loginWithCustomUser(empUser);
        await logAuditEvent(empUser, 'AUTH_LOGIN', 'auth', employee.email, {
          method,
          role: 'employee',
        });
        setIsAuthenticated(true);
        return;
      }

      const check = isEmployeeEmailAllowed(userGoogleEmail);
      if (!check.allowed) {
        if (
          check.message === 'PENDING' ||
          check.message === 'DENIED' ||
          check.message === 'SUSPENDED'
        ) {
          await auth.signOut().catch(() => {});
          setStatusModalEmployee(check.employee || null);
          setIsStatusModalOpen(true);
          return;
        }

        // New user — collect complementary registration data
        setGoogleModalData({
          uid: googleUser.uid,
          name: googleUser.displayName || 'Colaborador',
          email: userGoogleEmail,
          avatarUrl: googleUser.photoURL || undefined,
        });
        return;
      }

      const emp = check.employee!;
      const empUser = {
        id: emp.id,
        name: emp.name,
        email: emp.email,
        role: 'employee' as const,
        roleTitle: emp.roleTitle,
        avatarUrl: googleUser.photoURL || emp.avatarUrl || undefined,
      };
      rememberLoginMethod('google');
      loginWithCustomUser(empUser);
      await logAuditEvent(empUser, 'AUTH_LOGIN', 'auth', emp.email, {
        method,
        role: 'employee',
      });
      setIsAuthenticated(true);
    },
    [isEmployeeEmailAllowed, loginWithCustomUser, rememberLoginMethod, setIsAuthenticated]
  );

  // 1. Process redirect result if returned from Google sign-in
  useEffect(() => {
    getRedirectResult(auth, browserPopupRedirectResolver)
      .then(async (result) => {
        if (!result || !result.user) return;
        await resolveGoogleUser(result.user, 'google_redirect');
      })
      .catch((err) => {
        console.warn('Google redirect result check note:', err);
      });
  }, [resolveGoogleUser]);

  // 2. Unified Email/Password Login (Admin or Employee auto-detected)
  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();

    if (!cleanEmail || !password) {
      setModalError('Preencha seu e-mail e senha de acesso.');
      return;
    }

    // Strict exact lowercase email check before contacting Firebase
    if (email !== email.toLowerCase()) {
      setModalError('E-mail ou senha incorretos.');
      return;
    }

    setIsLoading(true);
    setModalError('');
    setErrorMessage('');
    setSuccessBanner(null);

    try {
      const recaptchaCheck = await verifyRecaptchaAction('LOGIN');
      if (!recaptchaCheck.allowed) {
        setModalError(
          recaptchaCheck.message || 'Verificação de segurança reCAPTCHA não aprovada.'
        );
        setIsLoading(false);
        return;
      }

      // Password is passed verbatim (never trimmed or lowercased)
      let userCredential;
      try {
        userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);
      } catch (fbErr: any) {
        const fbCode = fbErr?.code || '';
        if (
          fbCode === 'auth/wrong-password' ||
          fbCode === 'auth/invalid-credential' ||
          fbCode === 'auth/user-not-found'
        ) {
          setModalError('E-mail ou senha incorretos.');
        } else if (fbCode === 'auth/user-disabled') {
          setModalError('Esta conta foi desativada no Firebase Authentication.');
        } else if (fbCode === 'auth/too-many-requests') {
          setModalError(
            'Muitas tentativas malsucedidas. Aguarde alguns minutos ou redefina sua senha.'
          );
        } else if (fbCode === 'auth/network-request-failed') {
          setModalError('Falha de conexão com os servidores de autenticação do Firebase.');
        } else {
          setModalError(fbErr?.message || 'Falha de autenticação no Firebase.');
        }
        setIsLoading(false);
        return;
      }

      const fbUser = userCredential.user;
      const tokenResult = await fbUser.getIdTokenResult(true);
      const fbEmailLower = (fbUser.email || cleanEmail).trim().toLowerCase();

      // Check Administrator authorization first
      const isAdminAuthorized = isAuthorizedAdminAccount({
        claims: tokenResult.claims,
        email: fbEmailLower,
        emailVerified: fbUser.emailVerified,
      });

      if (isAdminAuthorized) {
        const verifiedEmail = fbUser.email || cleanEmail;
        const adminUser = {
          id: fbUser.uid,
          name: fbUser.displayName || 'Administrador',
          email: verifiedEmail,
          role: 'admin' as const,
          avatarUrl: fbUser.photoURL || undefined,
        };
        rememberLoginMethod('email');
        loginWithCustomUser(adminUser);
        await logAuditEvent(adminUser, 'AUTH_LOGIN', 'auth', verifiedEmail, {
          method: 'email_password',
          role: 'admin',
          claimVerified: true,
        });
        setIsEmailModalOpen(false);
        setIsAuthenticated(true);
        return;
      }

      // Otherwise verify Employee record (Firestore first, then local fallback)
      let employee: EmployeeUser | undefined;
      if (db) {
        try {
          const empSnap = await getDoc(doc(db, 'employees', fbUser.uid));
          if (empSnap.exists()) {
            employee = empSnap.data() as EmployeeUser;
          }
        } catch (err) {
          console.warn('Firestore employee lookup note:', err);
        }
      }
      if (!employee) {
        employee = employees.find(
          (emp) => emp.id === fbUser.uid || emp.email.trim().toLowerCase() === cleanEmail
        );
      }

      if (!employee) {
        await auth.signOut().catch(() => {});
        setModalError(
          'Acesso não localizado: este e-mail não possui cadastro aprovado no CrediControl.'
        );
        setIsLoading(false);
        return;
      }

      if (
        employee.status === 'pending' ||
        employee.status === 'denied' ||
        employee.status === 'suspended' ||
        employee.status === 'inactive'
      ) {
        await auth.signOut().catch(() => {});
        setIsEmailModalOpen(false);
        setStatusModalEmployee(employee);
        setIsStatusModalOpen(true);
        setIsLoading(false);
        return;
      }

      const empUser = {
        id: employee.id || fbUser.uid,
        name: employee.name,
        email: employee.email,
        role: 'employee' as const,
        roleTitle: employee.roleTitle,
        avatarUrl: fbUser.photoURL || employee.avatarUrl || undefined,
      };

      rememberLoginMethod('email');
      loginWithCustomUser(empUser);
      await logAuditEvent(empUser, 'AUTH_LOGIN', 'auth', employee.email, {
        method: 'email_password',
        role: 'employee',
      });
      setIsEmailModalOpen(false);
      setIsAuthenticated(true);
    } catch (err: any) {
      console.error('Login error:', err);
      setModalError(err?.message || 'Erro ao realizar login.');
    } finally {
      setIsLoading(false);
    }
  };

  // 3. Employee Self-Registration
  const handleEmployeeRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');

    const nameValidation = validateEmployeeFullName(regName);
    if (!nameValidation.isValid) {
      setModalError(nameValidation.error || 'Nome completo inválido.');
      return;
    }

    const cleanName = nameValidation.normalizedName;
    const cleanEmail = regEmail.trim().toLowerCase();
    const rawPassword = regPassword;

    if (!cleanEmail || !rawPassword) {
      setModalError('Preencha seu e-mail e senha.');
      return;
    }

    if (rawPassword.length < 6) {
      setModalError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    setIsLoading(true);
    try {
      const recaptchaCheck = await verifyRecaptchaAction('EMPLOYEE_REGISTER');
      if (!recaptchaCheck.allowed) {
        setModalError(
          recaptchaCheck.message || 'Verificação de segurança reCAPTCHA não aprovada.'
        );
        setIsLoading(false);
        return;
      }

      const res = await registerEmployeeApplication({
        name: cleanName,
        email: cleanEmail,
        password: rawPassword,
        phone: regPhone.trim() || 'Não informado',
        cpf: regCpf.trim() || 'Não informado',
        address: regAddress.trim() || 'Não informado',
        city: regCity.trim() || 'Salinópolis',
        birthDate: regBirthDate.trim() || 'Não informado',
        registrationMethod: 'email_password',
      });

      if (!res.success) {
        setModalError(res.message);
        setIsLoading(false);
        return;
      }

      setIsRegisterModalOpen(false);
      setStatusModalEmployee(res.employee);
      setIsStatusModalOpen(true);
      setEmail(cleanEmail);
      setPassword('');
      setRegPassword('');
      showSuccess('Solicitação enviada. Aguardando aprovação do administrador.');
    } catch (err: any) {
      setModalError(err?.message || 'Erro ao registrar cadastro.');
    } finally {
      setIsLoading(false);
    }
  };

  // 4. Unified Google Login / Registration
  const handleGoogleLogin = async () => {
    setIsLoading(true);
    setErrorMessage('');
    setUnauthorizedDomain(null);
    setSuccessBanner(null);

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({
        prompt: 'select_account',
      });

      let result;
      try {
        result = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
      } catch (popupErr: any) {
        const popupCode = popupErr?.code || '';
        if (
          popupCode === 'auth/popup-blocked' ||
          popupCode === 'auth/operation-not-supported-in-this-environment'
        ) {
          await signInWithRedirect(auth, provider, browserPopupRedirectResolver);
          return;
        }
        throw popupErr;
      }

      const recaptchaCheck = await verifyRecaptchaAction('GOOGLE_LOGIN');
      if (!recaptchaCheck.allowed) {
        await auth.signOut().catch(() => {});
        setErrorMessage(
          recaptchaCheck.message || 'Verificação de segurança reCAPTCHA não aprovada.'
        );
        setIsLoading(false);
        return;
      }

      await resolveGoogleUser(result.user, 'google_popup');
    } catch (err: any) {
      console.warn('Google login error notice:', err);
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMessage('Autenticação com Google cancelada.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMessage(
          'O pop-up de login foi bloqueado. Autorize pop-ups ou use "Continuar com email".'
        );
      } else if (code === 'auth/unauthorized-domain') {
        const detectedDomain = typeof window !== 'undefined' ? window.location.hostname : '';
        const fallbackDomain =
          detectedDomain || 'ais-dev-ziroypgzcmdvzmmmdghmie-476116610932.us-east1.run.app';
        setUnauthorizedDomain(fallbackDomain);
        setErrorMessage(`Domínio não autorizado no Firebase Authentication (${fallbackDomain}).`);
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMessage(
          'O login com Google não está ativado no Firebase Console (Authentication > Sign-in method).'
        );
      } else {
        setErrorMessage(
          err?.message || 'Erro ao entrar com Google. Utilize "Continuar com email".'
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  // 5. Submit Google Complementary Registration
  const handleGoogleComplementarySubmit = async (data: {
    uid?: string;
    name: string;
    email: string;
    phone: string;
    cpf: string;
    address: string;
    city: string;
    birthDate: string;
    avatarUrl?: string;
  }) => {
    const recaptchaCheck = await verifyRecaptchaAction('GOOGLE_REGISTER');
    if (!recaptchaCheck.allowed) {
      setErrorMessage(
        recaptchaCheck.message || 'Verificação de segurança reCAPTCHA não aprovada.'
      );
      return;
    }

    const res = await registerEmployeeApplication({
      ...data,
      uid: data.uid || googleModalData?.uid,
      registrationMethod: 'google',
    });

    if (res.success) {
      setGoogleModalData(null);
      setStatusModalEmployee(res.employee);
      setIsStatusModalOpen(true);
      showSuccess('Cadastro realizado via Google. Aguardando autorização do administrador.');
    } else {
      setErrorMessage(res.message);
    }
  };

  const openEmailModal = () => {
    setModalError('');
    setErrorMessage('');
    setIsEmailModalOpen(true);
  };

  const openRegisterModal = () => {
    setModalError('');
    setErrorMessage('');
    setIsRegisterModalOpen(true);
  };

  return (
    <div className="min-h-[100dvh] bg-[#0B0E0A] text-[#F5F2EB] flex flex-col relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif] select-none">
      {/* UPPER PHOTO HERO — Cropped cleanly from the attached sunset piggy bank image via SVG viewBox */}
      <div className="relative w-full h-[46dvh] min-h-[260px] max-h-[440px] shrink-0 overflow-hidden bg-[#16110A]">
        <svg
          viewBox="0 96 738 468"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block"
          aria-label="Cofrinho sobre mesa de madeira ao pôr do sol"
          role="img"
        >
          <image
            href="/assets/aistudio/IMG-20261130-WA0061_7437ae52.jpg"
            x="0"
            y="0"
            width="738"
            height="1600"
          />
        </svg>

        {/* Smooth top vignette and bottom fade into lower dark surface */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#0B0E0A]/45 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#0B0E0A] via-[#0B0E0A]/75 to-transparent" />
      </div>

      {/* LOWER HALF — Brand transition + Actions + Legal Footer */}
      <div className="relative z-10 flex-1 flex flex-col justify-between -mt-20 sm:-mt-24 px-6 pb-6 sm:pb-8">
        {/* Decorative subtle green bottom wave matching reference aesthetic */}
        <svg
          viewBox="0 0 1440 260"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-44 opacity-90"
        >
          <defs>
            <linearGradient id="ccWaveGrad1" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#8BCF00" stopOpacity="0.28" />
              <stop offset="48%" stopColor="#467A00" stopOpacity="0.10" />
              <stop offset="100%" stopColor="#9BE00C" stopOpacity="0.34" />
            </linearGradient>
            <linearGradient id="ccWaveGrad2" x1="0%" y1="100%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#0B0E0A" stopOpacity="1" />
              <stop offset="70%" stopColor="#1A2E05" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#8BCF00" stopOpacity="0.18" />
            </linearGradient>
          </defs>
          <path
            d="M0,120 C240,70 460,185 780,145 C1060,110 1260,30 1440,55 L1440,260 L0,260 Z"
            fill="url(#ccWaveGrad1)"
          />
          <path
            d="M0,170 C280,140 520,215 840,185 C1120,160 1290,95 1440,115 L1440,260 L0,260 Z"
            fill="url(#ccWaveGrad2)"
          />
        </svg>

        {/* Brand Mark & Wordmark (no welcome copy) */}
        <div className="relative z-10 w-full max-w-sm mx-auto flex flex-col items-center text-center pt-1">
          <div className="w-[74px] h-[74px] rounded-[22px] bg-[#9BE00C] text-[#0B0E0A] flex items-center justify-center font-['Outfit'] font-extrabold text-[40px] leading-none shadow-[0_14px_38px_rgba(155,224,12,0.34)] mb-4">
            $
          </div>
          <h1 className="text-[36px] sm:text-[40px] font-bold font-['Outfit'] tracking-tight leading-none">
            <span className="text-[#F5F2EB]">Credi</span>
            <span className="text-[#9BE00C]">Control</span>
          </h1>
          <div className="mt-3 w-full flex items-center justify-center gap-3">
            <span className="h-px flex-1 max-w-[68px] bg-[#F5F2EB]/20" />
            <span className="text-[13px] font-medium text-[#C6C5BC] tracking-wide whitespace-nowrap">
              Gestão de Empréstimos
            </span>
            <span className="h-px flex-1 max-w-[68px] bg-[#F5F2EB]/20" />
          </div>
        </div>

        {/* Thumb-Zone Actions */}
        <div className="relative z-10 w-full max-w-sm mx-auto flex flex-col gap-3.5 mt-8 mb-6">
          {/* Conditional Alerts */}
          {successBanner && (
            <div className="p-3 bg-emerald-500/15 border border-emerald-500/30 rounded-2xl text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successBanner}</span>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 bg-red-500/15 border border-red-500/30 rounded-2xl text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {unauthorizedDomain && (
            <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-2xl space-y-2.5 text-xs">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <p className="text-[11px] text-[#E4DFD5] leading-relaxed">
                  Autorize este domínio no Firebase Console (Authentication &gt; Configurações &gt; Domínios autorizados).
                </p>
              </div>
              <div className="flex items-center gap-2 bg-[#111610] p-2 rounded-xl border border-[#2C3629]">
                <code className="text-[#9BE00C] font-mono text-[11px] flex-1 truncate select-all px-1">
                  {unauthorizedDomain}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(unauthorizedDomain);
                    setCopiedDomain(true);
                    setTimeout(() => setCopiedDomain(false), 2000);
                  }}
                  className="px-2.5 py-1 bg-[#1F291C] hover:bg-[#2A3726] text-[11px] font-semibold rounded-lg text-[#F5F2EB] transition-colors flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {copiedDomain ? (
                    <Check className="w-3.5 h-3.5 text-[#9BE00C]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedDomain ? 'Copiado' : 'Copiar'}</span>
                </button>
              </div>
              <a
                href="https://console.firebase.google.com/project/credicontrol-53d11/authentication/settings"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#9BE00C] hover:underline inline-flex items-center gap-1 font-semibold text-[11px]"
              >
                <span>Abrir Firebase Console</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}

          {/* Primary Button 1: Continuar com Google */}
          <div className="relative">
            {lastLoginMethod === 'google' && (
              <span className="pointer-events-none absolute -top-2.5 right-4 z-20 inline-flex items-center gap-1 rounded-full bg-[#9BE00C] px-2.5 py-0.5 text-[11px] font-bold text-[#0B0E0A] shadow-md">
                <Clock className="w-3 h-3" strokeWidth={2.5} />
                <span>Último usado</span>
              </span>
            )}
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={isLoading}
              className="w-full min-h-[54px] px-5 rounded-full bg-[#F5F2EB] hover:bg-[#ECE8DF] text-[#0B0E0A] font-semibold text-[16px] flex items-center justify-center gap-3 transition-all active:scale-[0.985] cursor-pointer shadow-[0_10px_28px_rgba(0,0,0,0.4)] disabled:opacity-60"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>Continuar com Google</span>
            </button>
          </div>

          {/* Primary Button 2: Continuar com email */}
          <div className="relative">
            {lastLoginMethod === 'email' && (
              <span className="pointer-events-none absolute -top-2.5 right-4 z-20 inline-flex items-center gap-1 rounded-full bg-[#9BE00C] px-2.5 py-0.5 text-[11px] font-bold text-[#0B0E0A] shadow-md">
                <Clock className="w-3 h-3" strokeWidth={2.5} />
                <span>Último usado</span>
              </span>
            )}
            <button
              type="button"
              onClick={openEmailModal}
              disabled={isLoading}
              className="w-full min-h-[54px] px-5 rounded-full bg-[#131711]/90 hover:bg-[#1A2018] border border-[#3B4437] hover:border-[#9BE00C]/60 text-[#F5F2EB] font-semibold text-[16px] flex items-center justify-center gap-3 transition-all active:scale-[0.985] cursor-pointer shadow-[0_8px_22px_rgba(0,0,0,0.3)] disabled:opacity-60"
            >
              <Mail className="w-5 h-5 text-[#9BE00C] shrink-0" />
              <span>Continuar com email</span>
            </button>
          </div>

          {/* Simple Link: Criar cadastro */}
          <div className="flex justify-center pt-1.5">
            <button
              type="button"
              onClick={openRegisterModal}
              disabled={isLoading}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 text-[15px] font-semibold text-[#9BE00C] hover:text-[#B4F030] underline underline-offset-4 transition-colors cursor-pointer disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>Criar cadastro</span>
            </button>
          </div>
        </div>

        {/* Legal Footer */}
        <footer className="relative z-10 w-full max-w-sm mx-auto flex items-center justify-center gap-3 text-[11px] text-[#C6C5BC]">
          <button
            type="button"
            onClick={() => setLegalModalType('privacy')}
            className="min-h-[36px] px-1 inline-flex items-center gap-1.5 hover:text-[#F5F2EB] transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 opacity-85" />
            <span>Política de Privacidade</span>
          </button>
          <span aria-hidden="true" className="h-3.5 w-px bg-[#F5F2EB]/25" />
          <button
            type="button"
            onClick={() => setLegalModalType('terms')}
            className="min-h-[36px] px-1 inline-flex items-center gap-1.5 hover:text-[#F5F2EB] transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 shrink-0 opacity-85" />
            <span>Termos de Uso</span>
          </button>
        </footer>
      </div>

      {/* Email / Password Sign-In Sheet */}
      {isEmailModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#050805]/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => !isLoading && setIsEmailModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-md bg-[#121611] border border-[#2C3629] rounded-t-3xl sm:rounded-3xl p-6 space-y-5 shadow-2xl select-text"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold font-['Outfit'] text-[#F5F2EB]">
                Entrar com email
              </h2>
              <button
                type="button"
                onClick={() => setIsEmailModalOpen(false)}
                aria-label="Fechar"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#A8ABA2] hover:text-[#F5F2EB] hover:bg-[#1E261C] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 bg-red-500/15 border border-red-500/30 rounded-xl text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#D5D3CA]">E-mail</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A8F84]" />
                  <input
                    type="email"
                    autoFocus
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu@email.com"
                    className="w-full bg-[#0B0E0A] border border-[#2F392C] focus:border-[#9BE00C] rounded-xl pl-10 pr-3.5 py-3 text-sm text-[#F5F2EB] placeholder-[#5F665A] outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#D5D3CA]">Senha</label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEmailModalOpen(false);
                      setIsForgotPasswordOpen(true);
                    }}
                    className="text-xs text-[#9BE00C] hover:underline font-medium cursor-pointer"
                  >
                    Esqueci a senha
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A8F84]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-[#0B0E0A] border border-[#2F392C] focus:border-[#9BE00C] rounded-xl pl-10 pr-11 py-3 text-sm text-[#F5F2EB] placeholder-[#5F665A] outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    tabIndex={-1}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#8A8F84] hover:text-[#F5F2EB] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[50px] bg-[#9BE00C] hover:bg-[#AEED22] text-[#0B0E0A] font-bold rounded-full text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.985] cursor-pointer disabled:opacity-60"
              >
                <span>{isLoading ? 'Entrando...' : 'Entrar'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Registration Sheet */}
      {isRegisterModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#050805]/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => !isLoading && setIsRegisterModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto bg-[#121611] border border-[#2C3629] rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-2xl select-text"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold font-['Outfit'] text-[#F5F2EB]">
                Criar cadastro
              </h2>
              <button
                type="button"
                onClick={() => setIsRegisterModalOpen(false)}
                aria-label="Fechar"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#A8ABA2] hover:text-[#F5F2EB] hover:bg-[#1E261C] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 bg-red-500/15 border border-red-500/30 rounded-xl text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleEmployeeRegistration} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#D5D3CA]">Nome Completo *</label>
                <input
                  type="text"
                  required
                  value={regName}
                  onKeyDown={(e) => {
                    if (e.ctrlKey || e.metaKey || e.altKey) return;
                    if (e.key === 'Dead' || e.key === 'Process' || e.key === 'Unidentified') return;
                    if (e.key.length === 1 && !isAllowedFullNameChar(e.key)) {
                      e.preventDefault();
                    }
                  }}
                  onChange={(e) => {
                    const isComposing = (e.nativeEvent as InputEvent)?.isComposing ?? false;
                    setRegName(sanitizeFullNameInput(e.target.value, isComposing));
                  }}
                  onCompositionEnd={(e) => {
                    setRegName(sanitizeFullNameInput(e.currentTarget.value, false));
                  }}
                  onPaste={(e) => {
                    e.preventDefault();
                    const pasted = e.clipboardData?.getData('text') || '';
                    const next = sanitizeFullNamePaste(
                      regName,
                      pasted,
                      e.currentTarget.selectionStart,
                      e.currentTarget.selectionEnd
                    );
                    setRegName(next);
                  }}
                  onBlur={() => setRegName((prev) => normalizeFullName(prev))}
                  placeholder="Ex: Carlos Oliveira"
                  className="w-full bg-[#0B0E0A] border border-[#2F392C] focus:border-[#9BE00C] rounded-xl px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder-[#5F665A] outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#D5D3CA]">E-mail *</label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="carlos@exemplo.com"
                    className="w-full bg-[#0B0E0A] border border-[#2F392C] focus:border-[#9BE00C] rounded-xl px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder-[#5F665A] outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#D5D3CA]">Senha *</label>
                  <div className="relative">
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-[#0B0E0A] border border-[#2F392C] focus:border-[#9BE00C] rounded-xl pl-3.5 pr-9 py-2.5 text-sm text-[#F5F2EB] placeholder-[#5F665A] outline-none"
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setShowRegPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A8F84] hover:text-[#F5F2EB] cursor-pointer"
                    >
                      {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#D5D3CA]">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="(91) 98888-0000"
                    className="w-full bg-[#0B0E0A] border border-[#2F392C] focus:border-[#9BE00C] rounded-xl px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder-[#5F665A] outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#D5D3CA]">CPF</label>
                  <input
                    type="text"
                    value={regCpf}
                    onChange={(e) => setRegCpf(e.target.value)}
                    placeholder="000.000.000-00"
                    className="w-full bg-[#0B0E0A] border border-[#2F392C] focus:border-[#9BE00C] rounded-xl px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder-[#5F665A] outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#D5D3CA]">Endereço</label>
                <input
                  type="text"
                  value={regAddress}
                  onChange={(e) => setRegAddress(e.target.value)}
                  placeholder="Rua, número, bairro"
                  className="w-full bg-[#0B0E0A] border border-[#2F392C] focus:border-[#9BE00C] rounded-xl px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder-[#5F665A] outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#D5D3CA]">Cidade</label>
                  <input
                    type="text"
                    value={regCity}
                    onChange={(e) => setRegCity(e.target.value)}
                    placeholder="Salinópolis"
                    className="w-full bg-[#0B0E0A] border border-[#2F392C] focus:border-[#9BE00C] rounded-xl px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder-[#5F665A] outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#D5D3CA]">Data de Nascimento</label>
                  <input
                    type="date"
                    value={regBirthDate}
                    onChange={(e) => setRegBirthDate(e.target.value)}
                    className="w-full bg-[#0B0E0A] border border-[#2F392C] focus:border-[#9BE00C] rounded-xl px-3.5 py-2.5 text-sm text-[#F5F2EB] outline-none"
                  />
                </div>
              </div>

              <p className="text-[11px] text-[#969B90] leading-relaxed pt-1">
                Após o envio, seu cadastro ficará pendente de aprovação pelo administrador.
              </p>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[50px] bg-[#9BE00C] hover:bg-[#AEED22] text-[#0B0E0A] font-bold rounded-full text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.985] cursor-pointer disabled:opacity-60"
              >
                <UserPlus className="w-4 h-4" />
                <span>{isLoading ? 'Enviando...' : 'Enviar cadastro'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Privacy Policy & Terms Modal */}
      {legalModalType && (
        <div
          className="fixed inset-0 z-50 bg-[#050805]/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setLegalModalType(null)}
        >
          <div
            className="w-full sm:max-w-lg max-h-[85dvh] overflow-y-auto bg-[#121611] border border-[#2C3629] rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-2xl select-text"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold font-['Outfit'] text-[#F5F2EB]">
                {legalModalType === 'privacy'
                  ? 'Política de Privacidade'
                  : 'Termos de Uso'}
              </h2>
              <button
                type="button"
                onClick={() => setLegalModalType(null)}
                aria-label="Fechar"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#A8ABA2] hover:text-[#F5F2EB] hover:bg-[#1E261C] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {legalModalType === 'privacy' ? (
              <div className="space-y-3 text-xs text-[#D5D3CA] leading-relaxed">
                <p>
                  O CrediControl coleta apenas as informações necessárias para autenticação,
                  controle de acesso e gestão de operações financeiras cadastradas no sistema.
                </p>
                <p>
                  Os dados de autenticação (e-mail, nome e identificador da conta) são
                  gerenciados pelo Firebase Authentication, com controle de acesso por perfil.
                </p>
                <p>
                  Informações cadastrais fornecidas na solicitação de cadastro são utilizadas
                  exclusivamente para análise e aprovação pelo administrador responsável.
                </p>
                <p>
                  Para solicitar correção, atualização ou exclusão de dados pessoais, entre em
                  contato com a administração do sistema.
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-[#D5D3CA] leading-relaxed">
                <p>
                  O acesso ao CrediControl é restrito a usuários previamente autorizados pelo
                  administrador responsável.
                </p>
                <p>
                  Cada usuário é responsável pela confidencialidade de suas credenciais e por
                  todas as ações registradas sob sua conta.
                </p>
                <p>
                  É proibido compartilhar senhas, tentar burlar controles de acesso ou utilizar
                  o sistema para finalidades não autorizadas.
                </p>
                <p>
                  O administrador reserva-se o direito de suspender ou revogar o acesso a
                  qualquer momento em caso de violação destes termos.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setLegalModalType(null)}
              className="w-full min-h-[46px] rounded-full bg-[#1E261C] hover:bg-[#2A3527] text-[#F5F2EB] font-semibold text-sm transition-colors cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Forgot Password Modal */}
      <ForgotPasswordModal
        isOpen={isForgotPasswordOpen}
        onClose={() => setIsForgotPasswordOpen(false)}
        initialEmail={email}
      />

      {/* Employee Status Modal */}
      <EmployeeStatusModal
        isOpen={isStatusModalOpen}
        onClose={() => {
          setIsStatusModalOpen(false);
          setStatusModalEmployee(null);
        }}
        employee={statusModalEmployee}
        notifications={employeeNotifications}
        onMarkAsRead={markNotificationAsRead}
      />

      {/* Suspended / Revoked Session Alert */}
      {suspendedSessionAlert && (
        <EmployeeStatusModal
          isOpen={true}
          onClose={clearSuspendedSessionAlert}
          statusOverride={suspendedSessionAlert.type}
          customTitle={suspendedSessionAlert.title}
          customMessage={suspendedSessionAlert.message}
          customReason={suspendedSessionAlert.reason}
          notifications={employeeNotifications}
          onMarkAsRead={markNotificationAsRead}
        />
      )}

      {/* Google Complementary Registration Modal */}
      {googleModalData && (
        <GoogleComplementaryModal
          isOpen={!!googleModalData}
          onClose={() => {
            setGoogleModalData(null);
            auth.signOut().catch(() => {});
          }}
          googleData={googleModalData}
          onSubmit={handleGoogleComplementarySubmit}
        />
      )}
    </div>
  );
};
