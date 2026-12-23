import { Router } from 'express';
import type { Server as SocketIOServer } from 'socket.io';
import { getErrMessage, getUserIdFromReq, toPublicUser } from '../httpHelpers.js';
import { store } from '../store.js';

export function createUsersRouter(io: SocketIOServer): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const viewerId = getUserIdFromReq(req);
    return res.json({ users: store.listUsers().map((u) => toPublicUser(u, viewerId)) });
  });

  router.get('/:id', (req, res) => {
    const user = store.getUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const viewerId = getUserIdFromReq(req);
    return res.json({ user: toPublicUser(user, viewerId) });
  });

  router.put('/me', (req, res) => {
    try {
      const userId = getUserIdFromReq(req);
      if (!userId) return res.status(401).json({ error: 'Not signed in.' });
      const updated = store.updateUser(userId, req.body ?? {});
      io.emit('user:updated', toPublicUser(updated));
      return res.json({ user: updated });
    } catch (err) {
      return res.status(400).json({ error: getErrMessage(err, 'Could not update profile.') });
    }
  });

  return router;
}
