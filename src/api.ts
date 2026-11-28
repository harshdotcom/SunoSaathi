import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import { getFunctions, httpsCallable } from 'firebase/functions';
const env = (import.meta as any).env;
export const configured = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_DATABASE_URL && env.VITE_FIREBASE_PROJECT_ID);
const app = configured ? initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL,
  projectId: env.VITE_FIREBASE_PROJECT_ID
}) : null;
export const database = app ? getDatabase(app) : null;
export const auth = app ? getAuth(app) : null;
let pendingLogin: ReturnType<typeof signInAnonymously> | null = null;
export async function login() {
  if (!auth) throw new Error('Firebase configuration is required.');
  if (auth.currentUser) return auth.currentUser;
  pendingLogin ??= signInAnonymously(auth);
  try {
    return (await pendingLogin).user;
  } finally {
    pendingLogin = null;
  }
}
export async function call<T = any>(name: string, data: object): Promise<T> {
  if (!app) throw new Error('Firebase configuration is required.');
  await login();
  const result = await httpsCallable(getFunctions(app, env.VITE_FUNCTIONS_REGION || 'asia-southeast1'), name)(data);
  return result.data as T;
}
