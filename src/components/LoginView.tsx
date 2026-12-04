import React, { useState, useEffect } from 'react';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  History,
  ShieldCheck,
  FileText,
  X,
  ArrowRight,
  Maximize2,
  Smartphone,
} from 'lucide-react';
import {
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  browserPopupRedirectResolver,
  signInWithEmailAndPassword,
  User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { verifyRecaptchaAction } from '../lib/recaptcha';
import { AUTHORIZED_ADMIN_EMAIL, isAuthorizedAdminAccount } from '../config/env';
import { useApp } from '../context/AppContext';
import { EmployeeUser, UserProfile } from '../types';
import { ForgotPasswordModal } from './ForgotPasswordModal';
import { EmployeeStatusModal } from './EmployeeStatusModal';
import { GoogleComplementaryModal } from './GoogleComplementaryModal';
import { logAuditEvent } from '../utils/auditLogger';
import { sanitizeEmployeeRecord } from '../utils/securityValidator';
import piggyBankHeroImg from '../assets/images/piggy_bank_sunset_1796068842594.jpg';
import { BrandMascot } from './BrandMascot';

type LoginMethod = 'apple' | 'google' | 'email';

const LAST_LOGIN_METHOD_KEY = 'credicontrol_last_login_method';

function getStoredLastLoginMethod(): LoginMethod {
  if (typeof window === 'undefined') return 'google';
  const stored = localStorage.getItem(LAST_LOGIN_METHOD_KEY);
  if (stored === 'apple' || stored === 'google' || stored === 'email') {
    return stored;
  }
  return 'google';
}

export const LoginView: React.FC = () => {
  const {
    loginWithCustomUser,
    setIsAuthenticated,
    isEmployeeEmailAllowed,
    registerEmployeeApplication,
    employeeNotifications,
    markNotificationAsRead,
    suspendedSessionAlert,
    clearSuspendedSessionAlert,
    employees,
  } = useApp();

  const [lastLoginMethod, setLastLoginMethod] = useState<LoginMethod>(() => getStoredLastLoginMethod());
  const [isIphoneFrame, setIsIphoneFrame] = useState<boolean>(true);
  const [heroImgFailed, setHeroImgFailed] = useState<boolean>(false);

  // Modals
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [legalModalType, setLegalModalType] = useState<'privacy' | 'terms' | null>(null);

  // Email login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Feedback state
  const [errorMessage, setErrorMessage] = useState('');
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Employee status & complementary modals
  const [statusModalEmployee, setStatusModalEmployee] = useState<EmployeeUser | null>(null);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [googleModalData, setGoogleModalData] = useState<{
    uid?: string;
    name: string;
    email: string;
    avatarUrl?: string;
  } | null>(null);

  const persistLastLoginMethod = (method: LoginMethod) => {
    setLastLoginMethod(method);
    if (typeof window !== 'undefined') {
      localStorage.setItem(LAST_LOGIN_METHOD_KEY, method);
    }
  };

  const showSuccess = (msg: string) => {
    setSuccessBanner(msg);
    setTimeout(() => setSuccessBanner(null), 5000);
  };

  const lookupEmployeeProfile = async (fbUser: FirebaseUser, emailLower: string): Promise<EmployeeUser | undefined> => {
    if (db) {
      try {
        const empSnap = await getDoc(doc(db, 'employees', fbUser.uid));
        if (empSnap.exists()) {
          return sanitizeEmployeeRecord(empSnap.data() as EmployeeUser);
        }
      } catch (err) {
        console.warn('Firestore employee lookup note:', err);
      }
    }
    return employees.find((e) => e.id === fbUser.uid || e.email.trim().toLowerCase() === emailLower);
  };

  const finalizeAuthenticatedFirebaseUser = async (
    fbUser: FirebaseUser,
    method: LoginMethod,
    auditLabel: string
  ) => {
    const emailLower = (fbUser.email || '').trim().toLowerCase();
    const tokenResult = await fbUser.getIdTokenResult(true);
    const isAdminAuthorized = isAuthorizedAdminAccount({
      claims: tokenResult.claims,
      email: emailLower,
      emailVerified: fbUser.emailVerified,
    });

    if (isAdminAuthorized) {
      const verifiedEmail = fbUser.email || emailLower;
      const adminUser: UserProfile = {
        id: fbUser.uid,
        name: fbUser.displayName || 'Administrador',
        email: verifiedEmail,
        role: 'admin',
        avatarUrl:
          fbUser.photoURL ||
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
      };
      persistLastLoginMethod(method);
      loginWithCustomUser(adminUser);
      await logAuditEvent(adminUser, 'AUTH_LOGIN', 'auth', verifiedEmail || fbUser.uid, {
        method: auditLabel,
        role: 'admin',
        claimVerified: true,
      });
      setIsEmailModalOpen(false);
      setIsAuthenticated(true);
      return;
    }

    // Check employee approval status
    let matchedEmployee = await lookupEmployeeProfile(fbUser, emailLower);
    if (!matchedEmployee) {
      const check = isEmployeeEmailAllowed(emailLower);
      if (check.employee) {
        matchedEmployee = check.employee;
      }
    }

    if (!matchedEmployee) {
      if (method === 'google' || method === 'apple') {
        setGoogleModalData({
          uid: fbUser.uid,
          name: fbUser.displayName || 'Colaborador',
          email: emailLower,
          avatarUrl: fbUser.photoURL || undefined,
        });
        return;
      }

      await auth.signOut().catch(() => {});
      setErrorMessage('Acesso negado: esta conta não possui permissão de acesso no CrediControl.');
      return;
    }

    if (
      matchedEmployee.status === 'pending' ||
      matchedEmployee.status === 'denied' ||
      matchedEmployee.status === 'suspended' ||
      matchedEmployee.status === 'inactive'
    ) {
      await auth.signOut().catch(() => {});
      setStatusModalEmployee(matchedEmployee);
      setIsStatusModalOpen(true);
      setIsEmailModalOpen(false);
      return;
    }

    const empUser: UserProfile = {
      id: matchedEmployee.id || fbUser.uid,
      name: matchedEmployee.name,
      email: matchedEmployee.email,
      role: 'employee',
      roleTitle: matchedEmployee.roleTitle,
      avatarUrl:
        fbUser.photoURL ||
        matchedEmployee.avatarUrl ||
        'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=150&q=80',
    };

    persistLastLoginMethod(method);
    loginWithCustomUser(empUser);
    await logAuditEvent(empUser, 'AUTH_LOGIN', 'auth', matchedEmployee.email, {
      method: auditLabel,
      role: 'employee',
    });
    setIsEmailModalOpen(false);
    setIsAuthenticated(true);
  };

  // Handle OAuth redirect return (Google or Apple)
  useEffect(() => {
    getRedirectResult(auth, browserPopupRedirectResolver)
      .then(async (result) => {
        if (!result || !result.user) return;
        const providerId = result.providerId || result.user.providerData?.[0]?.providerId || '';
        const method: LoginMethod = providerId.includes('apple') ? 'apple' : 'google';
        await finalizeAuthenticatedFirebaseUser(result.user, method, `${method}_redirect`);
      })
      .catch((err) => {
        console.warn('OAuth redirect result note:', err);
      });
  }, []);

  const handleOAuthProviderLogin = async (method: 'apple' | 'google') => {
    setIsLoading(true);
    setErrorMessage('');
    setSuccessBanner(null);
    setUnauthorizedDomain(null);

    try {
      const provider =
        method === 'apple'
          ? (() => {
              const p = new OAuthProvider('apple.com');
              p.addScope('email');
              p.addScope('name');
              return p;
            })()
          : (() => {
              const p = new GoogleAuthProvider();
              p.setCustomParameters({ prompt: 'select_account' });
              return p;
            })();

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

      const recaptchaCheck = await verifyRecaptchaAction(
        method === 'apple' ? 'APPLE_LOGIN' : 'GOOGLE_LOGIN'
      );
      if (!recaptchaCheck.allowed) {
        await auth.signOut().catch(() => {});
        setErrorMessage(
          recaptchaCheck.message || 'Verificação de segurança reCAPTCHA não aprovada.'
        );
        return;
      }

      await finalizeAuthenticatedFirebaseUser(result.user, method, `${method}_popup`);
    } catch (err: any) {
      console.warn(`${method} login error notice:`, err);
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMessage(
          method === 'apple' ? 'Autenticação com Apple cancelada.' : 'Autenticação com Google cancelada.'
        );
      } else if (code === 'auth/popup-blocked') {
        setErrorMessage(
          'O pop-up de login foi bloqueado pelo navegador. Autorize pop-ups ou acesse por e-mail.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        const detectedDomain = typeof window !== 'undefined' ? window.location.hostname : '';
        const fallbackDomain =
          detectedDomain || 'ais-dev-ziroypgzcmdvzmmmdghmie-476116610932.us-east1.run.app';
        setUnauthorizedDomain(fallbackDomain);
        setErrorMessage(
          `Domínio não autorizado no Firebase Authentication (${fallbackDomain}).`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMessage(
          method === 'apple'
            ? 'O provedor Apple ainda não está ativado no Firebase Console (Authentication > Sign-in method).'
            : 'O login com Google não está ativado no Firebase Console (Authentication > Sign-in method).'
        );
      } else {
        setErrorMessage(err?.message || 'Não foi possível concluir a autenticação.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Strict Email & Case-Sensitive Password Login
  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();

    if (!cleanEmail || !password) {
      setErrorMessage('Preencha seu e-mail e senha de acesso.');
      return;
    }

    // Regra estrita: bloquear imediatamente se o e-mail contiver qualquer letra maiúscula
    if (email !== email.toLowerCase()) {
      setErrorMessage('E-mail ou senha incorretos.');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');
    setSuccessBanner(null);

    try {
      const recaptchaCheck = await verifyRecaptchaAction('EMAIL_LOGIN');
      if (!recaptchaCheck.allowed) {
        setErrorMessage(
          recaptchaCheck.message || 'Verificação de segurança reCAPTCHA não aprovada.'
        );
        return;
      }

      // Senha enviada sem .trim() nem .toLowerCase(), 100% via Firebase Auth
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
          setErrorMessage('E-mail ou senha incorretos.');
        } else if (fbCode === 'auth/user-disabled') {
          setErrorMessage('Esta conta foi desativada no Firebase Authentication.');
        } else if (fbCode === 'auth/too-many-requests') {
          setErrorMessage(
            'Muitas tentativas malsucedidas. Aguarde alguns minutos ou redefina sua senha.'
          );
        } else if (fbCode === 'auth/network-request-failed') {
          setErrorMessage('Falha de conexão com o servidor de autenticação.');
        } else {
          setErrorMessage(fbErr?.message || 'Falha de autenticação no Firebase.');
        }
        return;
      }

      const fbUser = userCredential.user;
      const fbEmailLower = (fbUser.email || cleanEmail).trim().toLowerCase();
      const tokenResult = await fbUser.getIdTokenResult(true);
      const isAdminAuthorized = isAuthorizedAdminAccount({
        claims: tokenResult.claims,
        email: fbEmailLower,
        emailVerified: fbUser.emailVerified,
      });

      if (!isAdminAuthorized && fbEmailLower === AUTHORIZED_ADMIN_EMAIL && !fbUser.emailVerified) {
        await auth.signOut().catch(() => {});
        setErrorMessage(
          'O e-mail administrativo precisa estar verificado. Utilize "Continuar com Google" para autenticar como Administrador.'
        );
        return;
      }

      await finalizeAuthenticatedFirebaseUser(fbUser, 'email', 'email_password');
    } catch (err: any) {
      console.error('Email login error:', err);
      setErrorMessage(err?.message || 'Erro ao realizar login.');
    } finally {
      setIsLoading(false);
    }
  };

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
      setStatusModalEmployee(res.employee);
      setIsStatusModalOpen(true);
      showSuccess('Cadastro enviado com sucesso. Aguardando autorização do Administrador.');
    } else {
      setErrorMessage(res.message);
    }
  };

  const renderLastUsedBadge = () => (
    <span className="inline-flex items-center gap-1 bg-[#1E2C4D] text-[#F7F2E8] border border-[#3B5180] text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-md whitespace-nowrap pointer-events-none select-none">
      <History className="w-3 h-3 stroke-[2.5]" />
      <span>Último usado</span>
    </span>
  );

  return (
    <div className="min-h-[100dvh] bg-[#080E1B] text-[#F7F2E8] flex flex-col items-center justify-center sm:p-6 relative overflow-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Desktop viewport toggle (Tamanho iPhone vs Tela Cheia) */}
      <div className="hidden sm:flex items-center gap-2 fixed top-4 right-4 z-30">
        <button
          type="button"
          onClick={() => setIsIphoneFrame((prev) => !prev)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#111A2E]/95 hover:bg-[#17223B] border border-[#253659] text-xs font-semibold text-[#F7F2E8] backdrop-blur-md transition-colors cursor-pointer shadow-lg"
        >
          {isIphoneFrame ? (
            <>
              <Maximize2 className="w-3.5 h-3.5 text-[#A7B3C9]" />
              <span>Expandir tela</span>
            </>
          ) : (
            <>
              <Smartphone className="w-3.5 h-3.5 text-[#A7B3C9]" />
              <span>Tamanho iPhone</span>
            </>
          )}
        </button>
      </div>

      {/* Main Single-Screen Login Container (iPhone viewport on mobile & framed 393×852 on desktop) */}
      <div
        className={`relative w-full flex flex-col bg-[#0B1120] overflow-hidden ${
          isIphoneFrame
            ? 'min-h-[100dvh] sm:min-h-0 sm:w-[393px] sm:h-[852px] sm:max-h-[92dvh] sm:rounded-[44px] sm:border sm:border-[#253659] sm:shadow-[0_30px_90px_rgba(8,14,27,0.92)]'
            : 'min-h-[100dvh]'
        }`}
      >
        {/* TOP HALF: Piggy bank on wooden desk in late-afternoon sunset light */}
        <div className="relative h-[47%] min-h-[260px] w-full shrink-0 overflow-hidden bg-[#17223B]">
          {!heroImgFailed && (
            <img
              src={piggyBankHeroImg}
              alt="Cofrinho sobre mesa de madeira sob luz de fim de tarde"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover object-center scale-[1.02]"
            />
          )}

          {/* Smooth bottom fade scrim into navy-dark lower half */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#0B1120]/15 via-[#0B1120]/10 to-[#0B1120]" />
          <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/85 to-transparent" />

          {/* Brand Lockup seated cleanly on the horizon seam (no welcome copy) */}
          <div className="absolute inset-x-0 bottom-2 px-6 flex flex-col items-center text-center z-10">
            <div className="w-15 h-15 rounded-2xl bg-[#111A2E]/95 border border-[#2A3D66] flex items-center justify-center shadow-xl mb-2.5">
              <BrandMascot size={46} />
            </div>
            <h1 className="text-[32px] leading-none font-bold font-['Outfit'] tracking-tight text-[#F7F2E8]">
              CrediControl
            </h1>
            <div className="mt-2.5 w-full max-w-[300px] flex items-center gap-3">
              <div className="h-px flex-1 bg-[#2C3E66]" />
              <span className="text-[13px] font-medium text-[#C5CEDF] whitespace-nowrap">
                Gestão de Empréstimos
              </span>
              <div className="h-px flex-1 bg-[#2C3E66]" />
            </div>
          </div>
        </div>

        {/* BOTTOM HALF: Primary auth buttons, simple email link & small legal footer */}
        <div className="relative flex-1 flex flex-col justify-between px-6 pt-5 pb-6 bg-[#0B1120] overflow-hidden">
          {/* Primary Actions Stack */}
          <div
            className={`relative z-10 w-full mx-auto flex flex-col items-center justify-center flex-1 gap-4 ${
              isIphoneFrame ? 'max-w-[345px]' : 'max-w-[380px]'
            }`}
          >
            {/* Alerts (only visible when triggered) */}
            {successBanner && (
              <div className="w-full p-3 bg-[#152824] border border-[#2B5347] rounded-2xl text-[#BCE6CE] text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successBanner}</span>
              </div>
            )}

            {errorMessage && !isEmailModalOpen && (
              <div className="w-full p-3 bg-[#2C1822] border border-[#5A2B39] rounded-2xl text-[#F0B1B1] text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {unauthorizedDomain && (
              <div className="w-full p-3 bg-[#262319] border border-[#4E4527] rounded-2xl space-y-2 text-[11px]">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#E5C67A] shrink-0 mt-0.5" />
                  <p className="text-[#D8D1C2] leading-snug">
                    Adicione este domínio em{' '}
                    <strong className="text-[#F7F2E8]">Firebase Authentication &gt; Domínios autorizados</strong>:
                  </p>
                </div>
                <div className="flex items-center gap-2 bg-[#111A2E] p-1.5 rounded-xl border border-[#253659]">
                  <code className="text-[#F7F2E8] font-mono text-[10px] flex-1 truncate px-1">
                    {unauthorizedDomain}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(unauthorizedDomain);
                      setCopiedDomain(true);
                      setTimeout(() => setCopiedDomain(false), 2000);
                    }}
                    className="px-2 py-1 bg-[#1E2C4D] hover:bg-[#2A3D66] text-[11px] font-semibold rounded-lg text-[#F7F2E8] flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedDomain ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedDomain ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>
                <a
                  href="https://console.firebase.google.com/project/credicontrol-53d11/authentication/settings"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#C5CEDF] hover:text-[#F7F2E8] hover:underline inline-flex items-center gap-1 font-semibold"
                >
                  <span>Abrir Firebase Console</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}

            {/* Continuar com Apple */}
            <div className="relative w-full pt-1">
              {lastLoginMethod === 'apple' && (
                <div className="absolute -top-1.5 right-4 z-20">{renderLastUsedBadge()}</div>
              )}
              <button
                type="button"
                onClick={() => handleOAuthProviderLogin('apple')}
                disabled={isLoading}
                className="w-full h-[54px] rounded-full bg-[#131D34] hover:bg-[#192644] active:scale-[0.99] border border-[#2C3E66] text-[#F7F2E8] font-semibold text-[15px] flex items-center justify-center gap-3 transition-all shadow-lg cursor-pointer disabled:opacity-50"
              >
                <svg className="w-5 h-5 fill-current shrink-0 -mt-0.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
                </svg>
                <span className="whitespace-nowrap">Continuar com Apple</span>
              </button>
            </div>

            {/* Continuar com Google (warm off-white, no pure #FFFFFF) */}
            <div className="relative w-full pt-1">
              {lastLoginMethod === 'google' && (
                <div className="absolute -top-1.5 right-4 z-20">{renderLastUsedBadge()}</div>
              )}
              <button
                type="button"
                onClick={() => handleOAuthProviderLogin('google')}
                disabled={isLoading}
                className="w-full h-[54px] rounded-full bg-[#F6F0E4] hover:bg-[#EDE4D3] active:scale-[0.99] text-[#0F172A] font-semibold text-[15px] flex items-center justify-center gap-3 transition-all shadow-lg cursor-pointer disabled:opacity-50"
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
                <span className="whitespace-nowrap">Continuar com Google</span>
              </button>
            </div>

            {/* Continuar com email (link simples embaixo) */}
            <div className="relative pt-1 flex flex-col items-center">
              {lastLoginMethod === 'email' && (
                <div className="mb-1.5">{renderLastUsedBadge()}</div>
              )}
              <button
                type="button"
                onClick={() => {
                  setErrorMessage('');
                  setIsEmailModalOpen(true);
                }}
                disabled={isLoading}
                className="min-h-[44px] px-3 inline-flex items-center gap-2 text-sm font-medium text-[#D5CEBF] hover:text-[#F7F2E8] transition-colors cursor-pointer"
              >
                <Mail className="w-4 h-4 shrink-0" />
                <span className="underline underline-offset-4">Continuar com email</span>
              </button>
            </div>
          </div>

          {/* Footer: Política de Privacidade e Termos em letra pequena */}
          <footer className="relative z-10 pt-3 flex items-center justify-center gap-3 text-[11px] text-[#A7B3C9]">
            <button
              type="button"
              onClick={() => setLegalModalType('privacy')}
              className="inline-flex items-center gap-1.5 hover:text-[#F7F2E8] transition-colors py-1.5 px-1 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#7C8AA6] shrink-0" />
              <span>Política de Privacidade</span>
            </button>
            <span className="text-[#3B4E7A]" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              onClick={() => setLegalModalType('terms')}
              className="inline-flex items-center gap-1.5 hover:text-[#F7F2E8] transition-colors py-1.5 px-1 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#7C8AA6] shrink-0" />
              <span>Termos de Uso</span>
            </button>
          </footer>
        </div>

        {/* Email Login Sheet/Modal */}
        {isEmailModalOpen && (
          <div className="absolute inset-0 z-40 bg-[#080E1B]/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
            <div className="w-full max-w-sm bg-[#111A2E] border border-[#253659] rounded-3xl p-6 shadow-2xl space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#F7F2E8] font-['Outfit']">
                  Continuar com email
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setIsEmailModalOpen(false);
                    setErrorMessage('');
                  }}
                  className="p-2 -mr-2 text-[#A7B3C9] hover:text-[#F7F2E8] rounded-full hover:bg-[#1E2C4D] transition-colors cursor-pointer"
                  aria-label="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {errorMessage && (
                <div className="p-3 bg-[#2C1822] border border-[#5A2B39] rounded-2xl text-[#F0B1B1] text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleEmailLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#C5CEDF]">E-mail</label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7C8AA6]" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="seuemail@exemplo.com"
                      autoComplete="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      className="w-full bg-[#17223B] border border-[#253659] focus:border-[#4B6496] rounded-xl pl-10 pr-3.5 py-3 text-sm text-[#F7F2E8] placeholder-[#7C8AA6] outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#C5CEDF]">Senha</label>
                    <button
                      type="button"
                      onClick={() => setIsForgotPasswordOpen(true)}
                      className="text-xs text-[#A7B3C9] hover:text-[#F7F2E8] hover:underline font-medium cursor-pointer"
                    >
                      Esqueci a senha
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7C8AA6]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete="current-password"
                      className="w-full bg-[#17223B] border border-[#253659] focus:border-[#4B6496] rounded-xl pl-10 pr-10 py-3 text-sm text-[#F7F2E8] placeholder-[#7C8AA6] outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      tabIndex={-1}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#7C8AA6] hover:text-[#F7F2E8] cursor-pointer"
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-12 bg-[#8BCF00] hover:bg-[#9BE00A] text-[#0B1120] font-bold rounded-full text-sm transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] disabled:opacity-50"
                >
                  <span>{isLoading ? 'Autenticando...' : 'Entrar'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Privacy Policy / Terms Modal */}
        {legalModalType && (
          <div className="absolute inset-0 z-50 bg-[#080E1B]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
            <div className="w-full max-w-sm bg-[#111A2E] border border-[#253659] rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#F7F2E8] font-['Outfit']">
                  {legalModalType === 'privacy' ? 'Política de Privacidade' : 'Termos de Uso'}
                </h2>
                <button
                  type="button"
                  onClick={() => setLegalModalType(null)}
                  className="p-2 -mr-2 text-[#A7B3C9] hover:text-[#F7F2E8] rounded-full hover:bg-[#1E2C4D] transition-colors cursor-pointer"
                  aria-label="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="text-xs text-[#C5CEDF] leading-relaxed space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {legalModalType === 'privacy' ? (
                  <>
                    <p>
                      O CrediControl utiliza criptografia em trânsito (HTTPS/TLS) e autenticação gerenciada pelo Firebase Authentication para proteger credenciais e sessões de acesso.
                    </p>
                    <p>
                      Dados cadastrais e financeiros de clientes e contratos são armazenados no Cloud Firestore com controle de acesso por função e trilha de auditoria.
                    </p>
                    <p>
                      Suas credenciais não são compartilhadas com terceiros para fins comerciais e podem ter sua sessão encerrada a qualquer momento nas configurações ou ao sair do sistema.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      O acesso ao CrediControl é restrito a administradores e colaboradores previamente autorizados para operação interna de gestão de contratos e cobranças.
                    </p>
                    <p>
                      Cada usuário é responsável pela guarda de suas credenciais de acesso e pelos registros financeiros realizados sob sua sessão autenticada.
                    </p>
                    <p>
                      Tentativas de acesso indevido, uso não autorizado de dados de clientes ou violação das políticas internas resultam na revogação imediata da conta.
                    </p>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLegalModalType(null)}
                className="w-full h-11 rounded-full bg-[#1E2C4D] hover:bg-[#273861] text-[#F7F2E8] text-xs font-semibold transition-colors cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Forgot Password Modal */}
      <ForgotPasswordModal
        isOpen={isForgotPasswordOpen}
        onClose={() => setIsForgotPasswordOpen(false)}
        initialEmail={email}
      />

      {/* Employee Status Modal (Pending, Denied, Suspended) */}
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

      {/* Real-time Session Suspended / Revoked Modal */}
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

      {/* Complementary Information Modal after first-time OAuth */}
      {googleModalData && (
        <GoogleComplementaryModal
          isOpen={!!googleModalData}
          onClose={() => setGoogleModalData(null)}
          googleData={googleModalData}
          onSubmit={handleGoogleComplementarySubmit}
        />
      )}
    </div>
  );
};
