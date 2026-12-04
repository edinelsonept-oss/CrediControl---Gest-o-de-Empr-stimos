import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

export const FIRESTORE_DATABASE_ID =
  'ai-studio-credicontrolgest-1b35079c-48d6-486c-b59e-21d376b619f7';

const app = getApps().length ? getApp() : initializeApp();

export const adminAuth = getAuth(app);
export const adminDb = getFirestore(app, FIRESTORE_DATABASE_ID);
