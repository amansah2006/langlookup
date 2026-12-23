import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

let projectId: string | null = null;

try {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: string };
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      projectId = parsed.projectId;
    }
  }
} catch {
  projectId = null;
}

/**
 * Verifies Firebase ID tokens strictly using public JWKS keys via projectId.
 * Does NOT require IAM or server-side Firestore access (works on Starter Tier).
 */
export function isFirebaseTokenVerifierReady(): boolean {
  return Boolean(projectId);
}

export function getFirebaseProjectId(): string | null {
  return projectId;
}

function getAdminAuth() {
  if (!projectId) {
    throw new Error('Firebase projectId is not configured.');
  }
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

export async function verifyBearerIdToken(authorizationHeader?: string): Promise<DecodedIdToken | null> {
  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authorizationHeader.slice('Bearer '.length).trim();
  if (!token || !projectId) return null;
  try {
    return await getAdminAuth().verifyIdToken(token);
  } catch {
    return null;
  }
}
