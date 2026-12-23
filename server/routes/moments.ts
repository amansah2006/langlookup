import { Router } from 'express';
import type { Server as SocketIOServer } from 'socket.io';
import { getErrMessage, getUserIdFromReq, toPublicUser } from '../httpHelpers.js';
import { store } from '../store.js';

export function createMomentsRouter(io: SocketIOServer): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    return res.json({ moments: store.listMoments() });
  });

  router.post('/', (req, res) => {
    try {
      const userId = getUserIdFromReq(req) ?? store.getDemoUser().id;
      const { language, category, content, imageUrl } = req.body ?? {};
      if (!content || !String(content).trim()) {
        return res.status(400).json({ error: 'Please write something to share.' });
      }
      const moment = store.createMoment({
        authorId: userId,
        language: String(language || 'English'),
        category: category || 'Practice',
        content: String(content),
        imageUrl: imageUrl ? String(imageUrl) : undefined,
      });
      io.emit('moment:created', moment);
      return res.status(201).json({ moment });
    } catch (err) {
      return res.status(400).json({ error: getErrMessage(err, 'Could not publish moment.') });
    }
  });

  router.post('/:id/like', (req, res) => {
    try {
      const userId = getUserIdFromReq(req) ?? store.getDemoUser().id;
      const moment = store.toggleLikeMoment(req.params.id, userId);
      io.emit('moment:updated', moment);
      return res.json({ moment });
    } catch (err) {
      return res.status(400).json({ error: getErrMessage(err, 'Could not update like.') });
    }
  });

  router.post('/:id/comments', (req, res) => {
    try {
      const userId = getUserIdFromReq(req) ?? store.getDemoUser().id;
      const { text, isCorrection, originalText, correctedText, correctionNote } = req.body ?? {};
      if (!isCorrection && (!text || !String(text).trim())) {
        return res.status(400).json({ error: 'Comment text cannot be empty.' });
      }
      if (isCorrection && (!correctedText || !String(correctedText).trim())) {
        return res.status(400).json({ error: 'Please enter the corrected version.' });
      }
      const moment = store.addMomentComment(req.params.id, userId, {
        text: String(text ?? ''),
        isCorrection: Boolean(isCorrection),
        originalText: originalText ? String(originalText) : undefined,
        correctedText: correctedText ? String(correctedText) : undefined,
        correctionNote: correctionNote ? String(correctionNote) : undefined,
      });
      io.emit('moment:updated', moment);
      const author = store.getUserById(userId);
      if (author) io.emit('user:updated', toPublicUser(author));
      return res.status(201).json({ moment, author });
    } catch (err) {
      return res.status(400).json({ error: getErrMessage(err, 'Could not add comment.') });
    }
  });

  router.post('/:id/translation', (req, res) => {
    try {
      const { translation } = req.body ?? {};
      if (!translation || !translation.translation) {
        return res.status(400).json({ error: 'Invalid translation payload.' });
      }
      const moment = store.setMomentTranslation(req.params.id, translation);
      io.emit('moment:updated', moment);
      return res.json({ moment });
    } catch (err) {
      return res.status(400).json({ error: getErrMessage(err, 'Could not save translation.') });
    }
  });

  return router;
}
