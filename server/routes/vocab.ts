import { Router } from 'express';
import { getErrMessage, getUserIdFromReq } from '../httpHelpers.js';
import { store } from '../store.js';

export function createVocabRouter(): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const userId = getUserIdFromReq(req) ?? store.getDemoUser().id;
    return res.json({ items: store.listVocab(userId) });
  });

  router.post('/', (req, res) => {
    try {
      const userId = getUserIdFromReq(req) ?? store.getDemoUser().id;
      const { phrase, translation, transliteration, language, source } = req.body ?? {};
      if (!phrase || !translation) {
        return res.status(400).json({ error: 'Phrase and translation are required.' });
      }
      const item = store.addVocab({
        userId,
        phrase: String(phrase),
        translation: String(translation),
        transliteration: transliteration ? String(transliteration) : undefined,
        language: String(language || 'Spanish'),
        source: source ? String(source) : undefined,
      });
      return res.status(201).json({ item });
    } catch (err) {
      return res.status(400).json({ error: getErrMessage(err, 'Could not save phrase.') });
    }
  });

  router.patch('/:id', (req, res) => {
    try {
      const userId = getUserIdFromReq(req) ?? store.getDemoUser().id;
      const item = store.toggleVocabMastered(req.params.id, userId);
      return res.json({ item });
    } catch (err) {
      return res.status(404).json({ error: getErrMessage(err, 'Vocab item not found.') });
    }
  });

  router.delete('/:id', (req, res) => {
    const userId = getUserIdFromReq(req) ?? store.getDemoUser().id;
    const removed = store.deleteVocab(req.params.id, userId);
    if (!removed) return res.status(404).json({ error: 'Vocab item not found.' });
    return res.json({ ok: true });
  });

  return router;
}
