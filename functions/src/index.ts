import { onRequest } from 'firebase-functions/v2/https';
import { adminAuth, adminDb } from './services/firestore';

export const credicontrolAdminApi = onRequest(
  {
    region: 'southamerica-east1',
    cors: [
      /^https:\/\/credicontrol-53d11\.(web\.app|firebaseapp\.com)$/,
      /^https:\/\/[a-z0-9-]+\.run\.app$/,
      /^https:\/\/[a-z0-9-]+\.aistudio\.google\.com$/,
      /^http:\/\/localhost(:\d+)?$/,
    ],
    maxInstances: 5,
  },
  async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        res.status(401).json({ code: 'UNAUTHENTICATED', message: 'Autenticação Firebase obrigatória.' });
        return;
      }

      const token = authHeader.slice(7).trim();
      const decoded = await adminAuth.verifyIdToken(token);
      const email = (decoded.email || '').trim().toLowerCase();
      const authorizedAdminEmail =
        process.env.VITE_ADMIN_EMAIL?.trim().toLowerCase() || 'edinelsonept@gmail.com';
      const isAdmin =
        decoded.admin === true ||
        (email === authorizedAdminEmail && decoded.email_verified === true);

      if (!isAdmin) {
        res.status(403).json({
          code: 'ADMIN_ONLY',
          message: 'Apenas administradores autorizados podem acessar esta rota.',
        });
        return;
      }

      const path = (req.path || '/').replace(/^\/api/, '') || '/';
      const method = req.method.toUpperCase();

      if (method === 'POST' && path === '/admin/claims') {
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

        if (targetUser.uid === decoded.uid && grantAdmin === false) {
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
          userId: decoded.uid,
          userName: decoded.name || 'Administrador',
          userEmail: email,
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
      console.error('[credicontrolAdminApi] Error:', err instanceof Error ? err.message : String(err));
      res.status(status).json({
        code: status === 401 ? 'UNAUTHENTICATED' : status === 403 ? 'FORBIDDEN' : 'INTERNAL_ERROR',
        message: 'Erro ao processar requisição no servidor.',
      });
    }
  }
);
