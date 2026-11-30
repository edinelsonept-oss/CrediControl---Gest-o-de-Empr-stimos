"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticateRequest = authenticateRequest;
exports.validateModulePermissionAndQuota = validateModulePermissionAndQuota;
const firestore_1 = require("../services/firestore");
async function authenticateRequest(authHeader) {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw Object.assign(new Error('Autenticação Firebase obrigatória.'), { status: 401 });
    }
    const token = authHeader.slice(7).trim();
    const decoded = await firestore_1.adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').trim().toLowerCase();
    // Strictly require Firebase Custom Claim { admin: true }
    const isAdmin = decoded.admin === true;
    if (isAdmin) {
        return {
            uid: decoded.uid,
            email,
            name: decoded.name || 'Administrador',
            role: 'admin',
        };
    }
    let empDoc;
    const byUidSnap = await firestore_1.adminDb.collection('employees').doc(decoded.uid).get();
    if (byUidSnap.exists) {
        empDoc = byUidSnap.data();
    }
    else if (email) {
        const empSnap = await firestore_1.adminDb
            .collection('employees')
            .where('email', '==', email)
            .limit(1)
            .get();
        empDoc = empSnap.docs[0]?.data();
    }
    if (!empDoc || (empDoc.status !== 'approved' && empDoc.status !== 'active')) {
        throw Object.assign(new Error('Acesso negado: funcionário não aprovado ou inativo.'), { status: 403 });
    }
    return {
        uid: decoded.uid,
        email,
        name: String(empDoc.name || decoded.name || email),
        role: 'employee',
    };
}
async function validateModulePermissionAndQuota(actor, module) {
    const settings = await (0, firestore_1.getAiSettings)();
    if (!settings.enabled && actor.role !== 'admin') {
        throw Object.assign(new Error('CrediControl AI desativado pelo administrador.'), {
            status: 403,
        });
    }
    if (actor.role === 'employee') {
        if (module === 'settings') {
            throw Object.assign(new Error('Módulo exclusivo do administrador.'), { status: 403 });
        }
        const allowed = Array.isArray(settings.allowEmployeeModules)
            ? settings.allowEmployeeModules
            : [];
        if (!allowed.includes(module)) {
            throw Object.assign(new Error('Módulo restrito ao administrador.'), { status: 403 });
        }
    }
    const today = new Date().toISOString().slice(0, 10);
    const usageSnap = await firestore_1.adminDb
        .collection('ai_usage_logs')
        .where('userId', '==', actor.uid)
        .where('dateKey', '==', today)
        .get();
    const usedToday = usageSnap.docs.filter((d) => d.data().success !== false).length;
    const limit = actor.role === 'admin' ? settings.dailyRequestLimitAdmin : settings.dailyRequestLimitEmployee;
    if (usedToday >= limit) {
        throw Object.assign(new Error(`Limite diário de ${limit} requisições atingido.`), {
            status: 429,
        });
    }
    return { settings, usedToday, limit };
}
//# sourceMappingURL=permissions.js.map