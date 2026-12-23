import type express from 'express';
import type { UserProfile } from '../src/types/index.js';
import { verifyBearerIdToken } from './firebaseAuth.js';
import { store } from './store.js';

export function getUserIdFromReq(req: express.Request): string | null {
  const header = req.header('x-user-id');
  if (header && store.getUserById(header)) {
    return header;
  }
  return null;
}

export function getErrMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message;
  return fallback;
}

/**
 * Removes private email PII from public partner/directory responses.
 */
export function toPublicUser(user: UserProfile, viewerId?: string | null): UserProfile {
  if (viewerId && user.id === viewerId) return user;
  return { ...user, email: '' };
}

/**
 * Verifies an attached Firebase Bearer ID token if present.
 * Returns `false` and writes a 401 response when the token is invalid/expired.
 */
export async function validateOptionalFirebaseBearer(
  req: express.Request,
  res: express.Response,
): Promise<boolean> {
  const authHeader = req.header('authorization');
  if (!authHeader) return true;
  const decoded = await verifyBearerIdToken(authHeader);
  if (!decoded) {
    res.status(401).json({ error: 'Invalid or expired Firebase authentication token.' });
    return false;
  }
  return true;
}
