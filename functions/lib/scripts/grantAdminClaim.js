"use strict";
/**
 * CrediControl — Secure Backend Admin Custom Claims Provisioner
 *
 * Grants or revokes the Firebase Custom Claim `{ admin: true }` exclusively via
 * Firebase Admin SDK using Application Default Credentials (ADC) in a trusted
 * backend/CLI context. No passwords, keys, or hardcoded emails are stored here.
 *
 * Usage:
 *   npm run build
 *   node lib/scripts/grantAdminClaim.js --email <admin-email>
 *   node lib/scripts/grantAdminClaim.js --uid <firebase-uid>
 *   node lib/scripts/grantAdminClaim.js --email <admin-email> --revoke
 */
Object.defineProperty(exports, "__esModule", { value: true });
process.env.GOOGLE_CLOUD_PROJECT =
    process.env.GOOGLE_CLOUD_PROJECT || process.env.FIREBASE_PROJECT_ID || 'credicontrol-53d11';
const firestore_1 = require("../services/firestore");
function parseCliArgs(argv) {
    const args = { revoke: false };
    for (let i = 0; i < argv.length; i += 1) {
        const token = argv[i];
        if (token === '--email' && argv[i + 1]) {
            args.email = argv[i + 1].trim().toLowerCase();
            i += 1;
        }
        else if (token === '--uid' && argv[i + 1]) {
            args.uid = argv[i + 1].trim();
            i += 1;
        }
        else if (token === '--revoke') {
            args.revoke = true;
        }
    }
    return args;
}
async function main() {
    const { email, uid, revoke } = parseCliArgs(process.argv.slice(2));
    if (!email && !uid) {
        console.error('Uso obrigatório: node lib/scripts/grantAdminClaim.js (--email <email> | --uid <uid>) [--revoke]');
        process.exit(1);
    }
    const user = uid ? await firestore_1.adminAuth.getUser(uid) : await firestore_1.adminAuth.getUserByEmail(email);
    const existingClaims = { ...(user.customClaims || {}) };
    if (revoke) {
        delete existingClaims.admin;
    }
    else {
        existingClaims.admin = true;
    }
    await firestore_1.adminAuth.setCustomUserClaims(user.uid, existingClaims);
    await firestore_1.adminAuth.revokeRefreshTokens(user.uid);
    const auditId = `audit_claim_${Date.now()}`;
    await firestore_1.adminDb
        .collection('audit_logs')
        .doc(auditId)
        .set({
        id: auditId,
        action: revoke ? 'REVOKE_ADMIN_CLAIM' : 'GRANT_ADMIN_CLAIM',
        entityType: 'auth',
        entityId: user.uid,
        userId: 'admin_sdk_cli',
        userName: 'Firebase Admin SDK CLI',
        userEmail: user.email || '',
        userRole: 'system',
        timestamp: new Date().toISOString(),
        details: {
            targetUid: user.uid,
            targetEmail: user.email || null,
            admin: !revoke,
        },
    })
        .catch((err) => {
        console.warn('Aviso ao gravar audit_logs no Firestore:', err instanceof Error ? err.message : String(err));
    });
    console.log(JSON.stringify({
        success: true,
        uid: user.uid,
        email: user.email || null,
        admin: !revoke,
        tokensRevoked: true,
    }));
}
main().catch((err) => {
    console.error('Erro ao atualizar Custom Claim via Firebase Admin SDK:', err instanceof Error ? err.message : String(err));
    process.exit(1);
});
//# sourceMappingURL=grantAdminClaim.js.map