import { onRequest } from 'firebase-functions/v2/https';
import { adminAuth, adminDb, getAiSettings } from './services/firestore';
import { openAiApiKey } from './services/openai';
import { authenticateRequest, validateModulePermissionAndQuota } from './ai/permissions';
import { handleAssistantChat } from './ai/assistant';
import { handleFinancialAnalysis } from './ai/financialAnalysis';
import { handleLoanAnalysis, handleClientAnalysis } from './ai/loanAnalysis';
import { handleDocumentAnalysis } from './ai/documentAnalysis';
import { handleSmartReport } from './ai/reportGenerator';
import { handleCollectionMessage } from './ai/collectionAssistant';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export const credicontrolAiApi = onRequest(
  {
    region: 'southamerica-east1',
    cors: [
      /^https:\/\/credicontrol-53d11\.(web\.app|firebaseapp\.com)$/,
      /^https:\/\/[a-z0-9-]+\.run\.app$/,
      /^https:\/\/[a-z0-9-]+\.aistudio\.google\.com$/,
      /^http:\/\/localhost(:\d+)?$/,
    ],
    secrets: [openAiApiKey],
    maxInstances: 10,
  },
  async (req, res) => {
    try {
      const actor = await authenticateRequest(req.headers.authorization);
      const path = (req.path || '/').replace(/^\/api\/ai/, '') || '/';
      const method = req.method.toUpperCase();

      if (method === 'GET' && path === '/status') {
        const settings = await getAiSettings();
        const today = new Date().toISOString().slice(0, 10);
        const usageSnap = await adminDb
          .collection('ai_usage_logs')
          .where('userId', '==', actor.uid)
          .where('dateKey', '==', today)
          .get();
        const usedToday = usageSnap.docs.filter((d) => d.data().success !== false).length;
        const limit =
          actor.role === 'admin' ? settings.dailyRequestLimitAdmin : settings.dailyRequestLimitEmployee;

        res.json({
          authenticated: true,
          authorized: true,
          role: actor.role,
          userEmail: actor.email,
          openAiConfigured: Boolean(openAiApiKey.value()),
          firestoreConnected: true,
          dailyRequestsUsed: usedToday,
          dailyRequestLimit: limit,
          settings,
        });
        return;
      }

      if (method === 'POST' && path === '/chat') {
        const { settings } = await validateModulePermissionAndQuota(actor, 'assistant');
        res.json(await handleAssistantChat(actor, settings, req.body || {}));
        return;
      }

      if (method === 'POST' && path === '/financial-analysis') {
        const { settings } = await validateModulePermissionAndQuota(actor, 'financial');
        res.json(await handleFinancialAnalysis(actor, settings, req.body || {}));
        return;
      }

      if (method === 'POST' && path === '/loan-analysis') {
        const { settings } = await validateModulePermissionAndQuota(actor, 'loans');
        res.json(await handleLoanAnalysis(actor, settings, req.body || {}));
        return;
      }

      if (method === 'POST' && path === '/client-analysis') {
        const { settings } = await validateModulePermissionAndQuota(actor, 'clients');
        res.json(await handleClientAnalysis(actor, settings, req.body || {}));
        return;
      }

      if (method === 'POST' && path === '/smart-report') {
        const { settings } = await validateModulePermissionAndQuota(actor, 'reports');
        res.json(await handleSmartReport(actor, settings, req.body || {}));
        return;
      }

      if (method === 'POST' && path === '/scanner-analysis') {
        const { settings } = await validateModulePermissionAndQuota(actor, 'scanner');
        res.json(await handleDocumentAnalysis(actor, settings, req.body || {}));
        return;
      }

      if (method === 'POST' && path === '/collection-message') {
        const { settings } = await validateModulePermissionAndQuota(actor, 'collection');
        res.json(await handleCollectionMessage(actor, settings, req.body || {}));
        return;
      }

      if (method === 'GET' && path === '/conversations') {
        const snap = await adminDb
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
        const docRef = adminDb.collection('ai_conversations').doc(convId);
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
        res.json({ settings: await getAiSettings() });
        return;
      }

      if (method === 'PUT' && path === '/settings') {
        if (actor.role !== 'admin') {
          res.status(403).json({ code: 'ADMIN_ONLY', message: 'Exclusivo do Administrador.' });
          return;
        }
        const current = await getAiSettings();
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
          temperature:
            typeof body.temperature === 'number'
              ? Math.max(0, Math.min(1, body.temperature))
              : current.temperature,
          maxOutputTokens:
            typeof body.maxOutputTokens === 'number'
              ? Math.max(250, Math.min(4000, Math.round(body.maxOutputTokens)))
              : current.maxOutputTokens,
          dailyRequestLimitAdmin:
            typeof body.dailyRequestLimitAdmin === 'number'
              ? Math.max(10, Math.min(2000, Math.round(body.dailyRequestLimitAdmin)))
              : current.dailyRequestLimitAdmin,
          dailyRequestLimitEmployee:
            typeof body.dailyRequestLimitEmployee === 'number'
              ? Math.max(5, Math.min(500, Math.round(body.dailyRequestLimitEmployee)))
              : current.dailyRequestLimitEmployee,
          maskPiiBeforeAI:
            typeof body.maskPiiBeforeAI === 'boolean'
              ? body.maskPiiBeforeAI
              : current.maskPiiBeforeAI,
          collectionTone: allowedTones.includes(body.collectionTone)
            ? body.collectionTone
            : current.collectionTone,
          allowEmployeeModules: Array.isArray(body.allowEmployeeModules)
            ? body.allowEmployeeModules.filter((m: unknown) => allowedEmpModules.includes(String(m)))
            : current.allowEmployeeModules,
          updatedAt: new Date().toISOString(),
          updatedBy: actor.email,
        };
        await adminDb.collection('ai_settings').doc('config').set(updated);
        res.json({ settings: updated });
        return;
      }

      if (method === 'GET' && path === '/usage') {
        const snap = await adminDb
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
        const targetEmail =
          typeof body.targetEmail === 'string' ? body.targetEmail.trim().toLowerCase() : '';
        const grantAdmin = body.grantAdmin;

        if (typeof grantAdmin !== 'boolean' || (!targetUid && !targetEmail)) {
          res.status(400).json({
            code: 'BAD_REQUEST',
            message: 'Informe targetUid ou targetEmail e grantAdmin (boolean).',
          });
          return;
        }

        const targetUser = targetUid
          ? await adminAuth.getUser(targetUid)
          : await adminAuth.getUserByEmail(targetEmail);

        if (targetUser.uid === actor.uid && grantAdmin === false) {
          res.status(400).json({
            code: 'SELF_REVOKE_BLOCKED',
            message: 'Não é permitido revogar a própria Custom Claim administrativa nesta rota.',
          });
          return;
        }

        const nextClaims = { ...(targetUser.customClaims || {}) } as Record<string, unknown>;
        if (grantAdmin) {
          nextClaims.admin = true;
        } else {
          delete nextClaims.admin;
        }

        await adminAuth.setCustomUserClaims(targetUser.uid, nextClaims);
        await adminAuth.revokeRefreshTokens(targetUser.uid);

        const auditId = `audit_claim_${Date.now()}`;
        await adminDb.collection('audit_logs').doc(auditId).set({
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
    } catch (err: any) {
      const status = typeof err?.status === 'number' ? err.status : 500;
      console.error('[credicontrolAiApi] Error:', err instanceof Error ? err.message : String(err));
      res.status(status).json({
        code: status === 401 ? 'UNAUTHENTICATED' : status === 403 ? 'FORBIDDEN' : status >= 500 ? 'INTERNAL_ERROR' : 'AI_ERROR',
        message:
          status >= 500
            ? 'Erro interno ao processar requisição no servidor.'
            : err instanceof Error
              ? err.message
              : 'Requisição inválida.',
      });
    }
  }
);
