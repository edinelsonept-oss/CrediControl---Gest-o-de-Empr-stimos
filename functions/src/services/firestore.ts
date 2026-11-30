import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

export const FIRESTORE_DATABASE_ID =
  'ai-studio-credicontrolgest-1b35079c-48d6-486c-b59e-21d376b619f7';

const app = getApps().length ? getApp() : initializeApp();

export const adminAuth = getAuth(app);
export const adminDb = getFirestore(app, FIRESTORE_DATABASE_ID);

export const DEFAULT_AI_SETTINGS = {
  id: 'config',
  enabled: true,
  model: 'gpt-4.1-mini' as 'gpt-4.1-mini' | 'gpt-4.1' | 'gpt-4o-mini',
  temperature: 0.3,
  maxOutputTokens: 1200,
  dailyRequestLimitAdmin: 200,
  dailyRequestLimitEmployee: 50,
  maskPiiBeforeAI: true,
  collectionTone: 'profissional' as 'amigavel' | 'profissional' | 'firme' | 'negociacao',
  allowEmployeeModules: ['assistant', 'loans', 'clients', 'scanner', 'collection'],
  updatedAt: new Date().toISOString(),
};

export async function getAiSettings() {
  const snap = await adminDb.collection('ai_settings').doc('config').get();
  if (!snap.exists) {
    return { ...DEFAULT_AI_SETTINGS };
  }
  return { ...DEFAULT_AI_SETTINGS, ...(snap.data() || {}) };
}
