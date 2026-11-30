"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_AI_SETTINGS = exports.adminDb = exports.adminAuth = exports.FIRESTORE_DATABASE_ID = void 0;
exports.getAiSettings = getAiSettings;
const app_1 = require("firebase-admin/app");
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
exports.FIRESTORE_DATABASE_ID = 'ai-studio-credicontrolgest-1b35079c-48d6-486c-b59e-21d376b619f7';
const app = (0, app_1.getApps)().length ? (0, app_1.getApp)() : (0, app_1.initializeApp)();
exports.adminAuth = (0, auth_1.getAuth)(app);
exports.adminDb = (0, firestore_1.getFirestore)(app, exports.FIRESTORE_DATABASE_ID);
exports.DEFAULT_AI_SETTINGS = {
    id: 'config',
    enabled: true,
    model: 'gpt-4.1-mini',
    temperature: 0.3,
    maxOutputTokens: 1200,
    dailyRequestLimitAdmin: 200,
    dailyRequestLimitEmployee: 50,
    maskPiiBeforeAI: true,
    collectionTone: 'profissional',
    allowEmployeeModules: ['assistant', 'loans', 'clients', 'scanner', 'collection'],
    updatedAt: new Date().toISOString(),
};
async function getAiSettings() {
    const snap = await exports.adminDb.collection('ai_settings').doc('config').get();
    if (!snap.exists) {
        return { ...exports.DEFAULT_AI_SETTINGS };
    }
    return { ...exports.DEFAULT_AI_SETTINGS, ...(snap.data() || {}) };
}
//# sourceMappingURL=firestore.js.map