import { Router } from 'express';
import type { Server as SocketIOServer } from 'socket.io';
import type {
  ChatMessage,
  RoleplayScenario,
  RoleplayTurn,
  UserProfile,
} from '../../src/types/index.js';
import {
  checkGrammar,
  generatePartnerReply,
  generateRoleplayTurn,
  translateText,
} from '../gemini.js';
import { getErrMessage, validateOptionalFirebaseBearer } from '../httpHelpers.js';
import { store } from '../store.js';

export function createAiRouter(io: SocketIOServer): Router {
  const router = Router();

  // Verify Firebase Bearer ID token on all AI endpoints when provided
  router.use(async (req, res, next) => {
    const ok = await validateOptionalFirebaseBearer(req, res);
    if (ok) next();
  });

  router.post('/translate', async (req, res) => {
    try {
      const { text, targetLanguage, sourceLanguage, messageId, momentId } = req.body ?? {};
      if (!text || !targetLanguage) {
        return res.status(400).json({ error: 'Text and targetLanguage are required.' });
      }
      const result = await translateText(
        String(text),
        String(targetLanguage),
        sourceLanguage ? String(sourceLanguage) : undefined,
      );
      if (messageId) {
        const updated = store.setMessageTranslation(String(messageId), result);
        io.to(updated.conversationId).emit('chat:message_updated', updated);
      }
      if (momentId) {
        const updated = store.setMomentTranslation(String(momentId), result);
        io.emit('moment:updated', updated);
      }
      return res.json(result);
    } catch (err) {
      return res.status(502).json({
        error: getErrMessage(err, 'Translation service is unavailable right now.'),
      });
    }
  });

  router.post('/grammar', async (req, res) => {
    try {
      const { text, targetLanguage, nativeLanguage } = req.body ?? {};
      if (!text || !String(text).trim()) {
        return res.status(400).json({ error: 'Please type a message to check.' });
      }
      const result = await checkGrammar(
        String(text),
        String(targetLanguage || 'Spanish'),
        String(nativeLanguage || 'English'),
      );
      return res.json(result);
    } catch (err) {
      return res.status(502).json({
        error: getErrMessage(err, 'Grammar check service is unavailable right now.'),
      });
    }
  });

  router.post('/roleplay', async (req, res) => {
    try {
      const { scenario, targetLanguage, nativeLanguage, history, userMessage } = req.body ?? {};
      if (!scenario || !targetLanguage) {
        return res.status(400).json({ error: 'Scenario and targetLanguage are required.' });
      }
      const result = await generateRoleplayTurn(
        scenario as RoleplayScenario,
        String(targetLanguage),
        String(nativeLanguage || 'English'),
        Array.isArray(history) ? (history as RoleplayTurn[]) : [],
        userMessage ? String(userMessage) : undefined,
      );
      return res.json(result);
    } catch (err) {
      return res.status(502).json({
        error: getErrMessage(err, 'Roleplay assistant is unavailable right now.'),
      });
    }
  });

  router.post('/partner-reply', async (req, res) => {
    try {
      const { partner, user, history, latestUserMessage } = req.body ?? {};
      if (
        !partner?.displayName ||
        !partner?.nativeLanguage ||
        !user?.nativeLanguage ||
        !latestUserMessage
      ) {
        return res
          .status(400)
          .json({ error: 'partner, user, and latestUserMessage are required.' });
      }
      const safeHistory: ChatMessage[] = Array.isArray(history)
        ? (history as ChatMessage[]).slice(-12)
        : [];
      const reply = await generatePartnerReply(
        partner as UserProfile,
        user as UserProfile,
        safeHistory,
        String(latestUserMessage).slice(0, 2000),
      );
      return res.json({ reply });
    } catch (err) {
      return res.status(502).json({
        error: getErrMessage(err, 'Could not generate partner reply right now.'),
      });
    }
  });

  return router;
}
