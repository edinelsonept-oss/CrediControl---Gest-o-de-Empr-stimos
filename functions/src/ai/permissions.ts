import { adminAuth, adminDb, getAiSettings } from '../services/firestore';

export interface AuthenticatedActor {
  uid: string;
  email: string;
  name: string;
  role: 'admin' | 'employee';
}

export async function authenticateRequest(authHeader?: string): Promise<AuthenticatedActor> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw Object.assign(new Error('Autenticação Firebase obrigatória.'), { status: 401 });
  }
  const token = authHeader.slice(7).trim();
  const decoded = await adminAuth.verifyIdToken(token);
  const email = (decoded.email || '').trim().toLowerCase();

  const authorizedAdminEmail =
    process.env.VITE_ADMIN_EMAIL?.trim().toLowerCase() || 'edinelsonept@gmail.com';
  const isAdmin =
    decoded.admin === true ||
    (email === authorizedAdminEmail && decoded.email_verified === true);

  if (isAdmin) {
    return {
      uid: decoded.uid,
      email,
      name: decoded.name || 'Administrador',
      role: 'admin',
    };
  }

  let empDoc: Record<string, any> | undefined;
  const byUidSnap = await adminDb.collection('employees').doc(decoded.uid).get();
  if (byUidSnap.exists) {
    empDoc = byUidSnap.data();
  } else if (email) {
    const empSnap = await adminDb
      .collection('employees')
      .where('email', '==', email)
      .limit(1)
      .get();
    empDoc = empSnap.docs[0]?.data();
  }

  if (!empDoc || (empDoc.status !== 'approved' && empDoc.status !== 'active')) {
    throw Object.assign(
      new Error('Acesso negado: funcionário não aprovado ou inativo.'),
      { status: 403 }
    );
  }

  return {
    uid: decoded.uid,
    email,
    name: String(empDoc.name || decoded.name || email),
    role: 'employee',
  };
}

export async function validateModulePermissionAndQuota(
  actor: AuthenticatedActor,
  module: string
) {
  const settings = await getAiSettings();

  if (!settings.enabled && actor.role !== 'admin') {
    throw Object.assign(new Error('CrediControl AI desativado pelo administrador.'), {
      status: 403,
    });
  }

  if (actor.role === 'employee') {
    if (module === 'settings') {
      throw Object.assign(new Error('Módulo exclusivo do administrador.'), { status: 403 });
    }
    const allowed: string[] = Array.isArray(settings.allowEmployeeModules)
      ? settings.allowEmployeeModules
      : [];
    if (!allowed.includes(module)) {
      throw Object.assign(new Error('Módulo restrito ao administrador.'), { status: 403 });
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const usageSnap = await adminDb
    .collection('ai_usage_logs')
    .where('userId', '==', actor.uid)
    .where('dateKey', '==', today)
    .get();

  const usedToday = usageSnap.docs.filter((d) => d.data().success !== false).length;
  const limit =
    actor.role === 'admin' ? settings.dailyRequestLimitAdmin : settings.dailyRequestLimitEmployee;

  if (usedToday >= limit) {
    throw Object.assign(new Error(`Limite diário de ${limit} requisições atingido.`), {
      status: 429,
    });
  }

  return { settings, usedToday, limit };
}
