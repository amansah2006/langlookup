import { Router } from 'express';
import { getFirebaseProjectId, isFirebaseTokenVerifierReady } from '../firebaseAuth.js';

export function createHealthRouter(): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    return res.json({
      status: 'ok',
      database: isFirebaseTokenVerifierReady() ? 'cloud-firestore' : 'local-json',
      firebaseProjectId: getFirebaseProjectId(),
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  return router;
}
