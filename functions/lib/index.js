"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.credicontrolAiApi = void 0;
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("./services/firestore");
const openai_1 = require("./services/openai");
const permissions_1 = require("./ai/permissions");
const assistant_1 = require("./ai/assistant");
const financialAnalysis_1 = require("./ai/financialAnalysis");
const loanAnalysis_1 = require("./ai/loanAnalysis");
const documentAnalysis_1 = require("./ai/documentAnalysis");
const reportGenerator_1 = require("./ai/reportGenerator");
const collectionAssistant_1 = require("./ai/collectionAssistant");
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
exports.credicontrolAiApi = (0, https_1.onRequest)({
    region: 'southamerica-east1',
    cors: [
        /^https:\/\/credicontrol-53d11\.(web\.app|firebaseapp\.com)$/,
        /^https:\/\/[a-z0-9-]+\.run\.app$/,
        /^https:\/\/[a-z0-9-]+\.aistudio\.google\.com$/,
        /^http:\/\/localhost(:\d+)?$/,
    ],
    secrets: [openai_1.openAiApiKey],
    maxInstances: 10,
}, async (req, res) => {
    try {
        const actor = await (0, permissions_1.authenticateRequest)(req.headers.authorization);
        const path = (req.path || '/').replace(/^\/api\/ai/, '') || '/';
        const method = req.method.toUpperCase();
        if (method === 'GET' && path === '/status') {
            const settings = await (0, firestore_1.getAiSettings)();
            const today = new Date().toISOString().slice(0, 10);
            const usageSnap = await firestore_1.adminDb
                .collection('ai_usage_logs')
                .where('userId', '==', actor.uid)
                .where('dateKey', '==', today)
                .get();
            const usedToday = usageSnap.docs.filter((d) => d.data().success !== false).length;
            const limit = actor.role === 'admin' ? settings.dailyRequestLimitAdmin : settings.dailyRequestLimitEmployee;
            res.json({
                authenticated: true,
                authorized: true,
                role: actor.role,
                userEmail: actor.email,
                openAiConfigured: Boolean(openai_1.openAiApiKey.value()),
                firestoreConnected: true,
                dailyRequestsUsed: usedToday,
                dailyRequestLimit: limit,
                settings,
            });
            return;
        }
        if (method === 'POST' && path === '/chat') {
            const { settings } = await (0, permissions_1.validateModulePermissionAndQuota)(actor, 'assistant');
            res.json(await (0, assistant_1.handleAssistantChat)(actor, settings, req.body || {}));
            return;
        }
        if (method === 'POST' && path === '/financial-analysis') {
            const { settings } = await (0, permissions_1.validateModulePermissionAndQuota)(actor, 'financial');
            res.json(await (0, financialAnalysis_1.handleFinancialAnalysis)(actor, settings, req.body || {}));
            return;
        }
        if (method === 'POST' && path === '/loan-analysis') {
            const { settings } = await (0, permissions_1.validateModulePermissionAndQuota)(actor, 'loans');
            res.json(await (0, loanAnalysis_1.handleLoanAnalysis)(actor, settings, req.body || {}));
            return;
        }
        if (method === 'POST' && path === '/client-analysis') {
            const { settings } = await (0, permissions_1.validateModulePermissionAndQuota)(actor, 'clients');
            res.json(await (0, loanAnalysis_1.handleClientAnalysis)(actor, settings, req.body || {}));
            return;
        }
        if (method === 'POST' && path === '/smart-report') {
            const { settings } = await (0, permissions_1.validateModulePermissionAndQuota)(actor, 'reports');
            res.json(await (0, reportGenerator_1.handleSmartReport)(actor, settings, req.body || {}));
            return;
        }
        if (method === 'POST' && path === '/scanner-analysis') {
            const { settings } = await (0, permissions_1.validateModulePermissionAndQuota)(actor, 'scanner');
            res.json(await (0, documentAnalysis_1.handleDocumentAnalysis)(actor, settings, req.body || {}));
            return;
        }
        if (method === 'POST' && path === '/collection-message') {
            const { settings } = await (0, permissions_1.validateModulePermissionAndQuota)(actor, 'collection');
            res.json(await (0, collectionAssistant_1.handleCollectionMessage)(actor, settings, req.body || {}));
            return;
        }
        if (method === 'GET' && path === '/conversations') {
            const snap = await firestore_1.adminDb
                .collection('ai_conversations')
                .orderBy('updatedAt', 'desc')
                .limit(100)
                .get();
            const conversations = snap.docs
                .map((d) => d.data())
                .filter((d) => actor.role === 'admin' || d.userId === actor.uid);
            res.json({ conversations });
            return;
        }
        if (method === 'DELETE' && path.startsWith('/conversations/')) {
            const convId = decodeURIComponent(path.replace('/conversations/', '').trim());
            if (!SAFE_ID_REGEX.test(convId)) {
                res.status(400).json({ code: 'BAD_REQUEST', message: 'ID da conversa inválido.' });
                return;
            }
            const docRef = firestore_1.adminDb.collection('ai_conversations').doc(convId);
            const snap = await docRef.get();
            if (snap.exists && actor.role !== 'admin' && snap.data()?.userId !== actor.uid) {
                res.status(403).json({ code: 'FORBIDDEN', message: 'Sem permissão para excluir.' });
                return;
            }
            await docRef.delete();
            res.json({ deleted: true, id: convId });
            return;
        }
        if (method === 'GET' && path === '/settings') {
            res.json({ settings: await (0, firestore_1.getAiSettings)() });
            return;
        }
        if (method === 'PUT' && path === '/settings') {
            if (actor.role !== 'admin') {
                res.status(403).json({ code: 'ADMIN_ONLY', message: 'Exclusivo do Administrador.' });
                return;
            }
            const current = await (0, firestore_1.getAiSettings)();
            const body = req.body || {};
            const allowedModels = ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini'];
            const allowedTones = ['amigavel', 'profissional', 'firme', 'negociacao'];
            const allowedEmpModules = [
                'assistant',
                'financial',
                'loans',
                'clients',
                'reports',
                'scanner',
                'collection',
            ];
            const updated = {
                id: 'config',
                enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
                model: allowedModels.includes(body.model) ? body.model : current.model,
                temperature: typeof body.temperature === 'number'
                    ? Math.max(0, Math.min(1, body.temperature))
                    : current.temperature,
                maxOutputTokens: typeof body.maxOutputTokens === 'number'
                    ? Math.max(250, Math.min(4000, Math.round(body.maxOutputTokens)))
                    : current.maxOutputTokens,
                dailyRequestLimitAdmin: typeof body.dailyRequestLimitAdmin === 'number'
                    ? Math.max(10, Math.min(2000, Math.round(body.dailyRequestLimitAdmin)))
                    : current.dailyRequestLimitAdmin,
                dailyRequestLimitEmployee: typeof body.dailyRequestLimitEmployee === 'number'
                    ? Math.max(5, Math.min(500, Math.round(body.dailyRequestLimitEmployee)))
                    : current.dailyRequestLimitEmployee,
                maskPiiBeforeAI: typeof body.maskPiiBeforeAI === 'boolean'
                    ? body.maskPiiBeforeAI
                    : current.maskPiiBeforeAI,
                collectionTone: allowedTones.includes(body.collectionTone)
                    ? body.collectionTone
                    : current.collectionTone,
                allowEmployeeModules: Array.isArray(body.allowEmployeeModules)
                    ? body.allowEmployeeModules.filter((m) => allowedEmpModules.includes(String(m)))
                    : current.allowEmployeeModules,
                updatedAt: new Date().toISOString(),
                updatedBy: actor.email,
            };
            await firestore_1.adminDb.collection('ai_settings').doc('config').set(updated);
            res.json({ settings: updated });
            return;
        }
        if (method === 'GET' && path === '/usage') {
            const snap = await firestore_1.adminDb
                .collection('ai_usage_logs')
                .orderBy('createdAt', 'desc')
                .limit(200)
                .get();
            const logs = snap.docs
                .map((d) => d.data())
                .filter((l) => actor.role === 'admin' || l.userId === actor.uid);
            res.json({ logs });
            return;
        }
        if (method === 'POST' && path === '/admin/claims') {
            if (actor.role !== 'admin') {
                res.status(403).json({
                    code: 'ADMIN_ONLY',
                    message: 'Apenas administradores com Custom Claim admin: true podem gerenciar privilégios.',
                });
                return;
            }
            const body = req.body || {};
            const targetUid = typeof body.targetUid === 'string' ? body.targetUid.trim() : '';
            const targetEmail = typeof body.targetEmail === 'string' ? body.targetEmail.trim().toLowerCase() : '';
            const grantAdmin = body.grantAdmin;
            if (typeof grantAdmin !== 'boolean' || (!targetUid && !targetEmail)) {
                res.status(400).json({
                    code: 'BAD_REQUEST',
                    message: 'Informe targetUid ou targetEmail e grantAdmin (boolean).',
                });
                return;
            }
            const targetUser = targetUid
                ? await firestore_1.adminAuth.getUser(targetUid)
                : await firestore_1.adminAuth.getUserByEmail(targetEmail);
            if (targetUser.uid === actor.uid && grantAdmin === false) {
                res.status(400).json({
                    code: 'SELF_REVOKE_BLOCKED',
                    message: 'Não é permitido revogar a própria Custom Claim administrativa nesta rota.',
                });
                return;
            }
            const nextClaims = { ...(targetUser.customClaims || {}) };
            if (grantAdmin) {
                nextClaims.admin = true;
            }
            else {
                delete nextClaims.admin;
            }
            await firestore_1.adminAuth.setCustomUserClaims(targetUser.uid, nextClaims);
            await firestore_1.adminAuth.revokeRefreshTokens(targetUser.uid);
            const auditId = `audit_claim_${Date.now()}`;
            await firestore_1.adminDb.collection('audit_logs').doc(auditId).set({
                id: auditId,
                action: grantAdmin ? 'GRANT_ADMIN_CLAIM' : 'REVOKE_ADMIN_CLAIM',
                entityType: 'auth',
                entityId: targetUser.uid,
                userId: actor.uid,
                userName: actor.name,
                userEmail: actor.email,
                userRole: 'admin',
                timestamp: new Date().toISOString(),
                details: {
                    targetUid: targetUser.uid,
                    targetEmail: targetUser.email || null,
                    admin: grantAdmin,
                },
            });
            res.json({
                success: true,
                uid: targetUser.uid,
                email: targetUser.email || null,
                admin: grantAdmin,
                tokensRevoked: true,
            });
            return;
        }
        res.status(404).json({ code: 'NOT_FOUND', message: 'Rota não encontrada.' });
    }
    catch (err) {
        const status = typeof err?.status === 'number' ? err.status : 500;
        console.error('[credicontrolAiApi] Error:', err instanceof Error ? err.message : String(err));
        res.status(status).json({
            code: status === 401 ? 'UNAUTHENTICATED' : status === 403 ? 'FORBIDDEN' : status >= 500 ? 'INTERNAL_ERROR' : 'AI_ERROR',
            message: status >= 500
                ? 'Erro interno ao processar requisição no servidor.'
                : err instanceof Error
                    ? err.message
                    : 'Requisição inválida.',
        });
    }
});
//# sourceMappingURL=index.js.map