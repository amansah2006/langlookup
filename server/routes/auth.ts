import { Router } from 'express';
import { getErrMessage, getUserIdFromReq } from '../httpHelpers.js';
import { store } from '../store.js';

export function createAuthRouter(): Router {
  const router = Router();

  router.post('/register', (req, res) => {
    try {
      const { email, password, displayName } = req.body ?? {};
      if (!email || !password || !displayName) {
        return res.status(400).json({ error: 'Name, email, and password are required.' });
      }
      const user = store.register(String(email), String(password), String(displayName));
      return res.status(201).json({ user });
    } catch (err) {
      return res.status(400).json({ error: getErrMessage(err, 'Registration failed.') });
    }
  });

  router.post('/login', (req, res) => {
    try {
      const { email, password } = req.body ?? {};
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }
      const user = store.login(String(email), String(password));
      return res.json({ user });
    } catch (err) {
      return res.status(401).json({ error: getErrMessage(err, 'Invalid credentials.') });
    }
  });

  router.post('/demo', (_req, res) => {
    return res.json({ user: store.getDemoUser() });
  });

  router.get('/me', (req, res) => {
    const userId = getUserIdFromReq(req);
    if (!userId) return res.status(401).json({ error: 'Not signed in.' });
    return res.json({ user: store.getUserById(userId) });
  });

  return router;
}
