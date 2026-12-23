import { Router } from 'express';
import type { Server as SocketIOServer } from 'socket.io';
import { getErrMessage, getUserIdFromReq, toPublicUser } from '../httpHelpers.js';
import type { PartnerReplyTrigger } from '../socket.js';
import { store } from '../store.js';

export function createChatsRouter(
  io: SocketIOServer,
  triggerPartnerReply: PartnerReplyTrigger,
): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const userId = getUserIdFromReq(req) ?? store.getDemoUser().id;
    const conversations = store
      .listConversations(userId)
      .map((c) => ({ ...c, partner: toPublicUser(c.partner, userId) }));
    return res.json({ conversations });
  });

  router.post('/conversations', (req, res) => {
    try {
      const userId = getUserIdFromReq(req) ?? store.getDemoUser().id;
      const { partnerId } = req.body ?? {};
      if (!partnerId) return res.status(400).json({ error: 'partnerId is required.' });
      if (String(partnerId) === userId) {
        return res.status(400).json({ error: 'Cannot start a conversation with yourself.' });
      }
      const conversation = store.getOrCreateConversation(userId, String(partnerId));
      return res.status(201).json({
        conversation: { ...conversation, partner: toPublicUser(conversation.partner, userId) },
      });
    } catch (err) {
      return res.status(400).json({ error: getErrMessage(err, 'Could not start conversation.') });
    }
  });

  router.get('/conversations/:id/messages', (req, res) => {
    store.markConversationRead(req.params.id);
    return res.json({ messages: store.getMessages(req.params.id) });
  });

  router.post('/conversations/:id/messages', (req, res) => {
    try {
      const userId = getUserIdFromReq(req) ?? store.getDemoUser().id;
      const {
        id,
        text,
        audioDataUrl,
        audioDurationSec,
        language,
        triggerPartnerReply: shouldReply,
      } = req.body ?? {};
      if (!text && !audioDataUrl) {
        return res.status(400).json({ error: 'Message text or audio is required.' });
      }
      const message = store.addMessage({
        id: id ? String(id) : undefined,
        conversationId: req.params.id,
        senderId: userId,
        text: String(text ?? (audioDataUrl ? 'Voice note' : '')),
        audioDataUrl: audioDataUrl ? String(audioDataUrl) : undefined,
        audioDurationSec: typeof audioDurationSec === 'number' ? audioDurationSec : undefined,
        language: language ? String(language) : undefined,
      });
      io.to(req.params.id).emit('chat:message', message);

      if (shouldReply !== false) {
        void triggerPartnerReply(req.params.id, userId, message).catch(() => {
          // Error already emitted via chat:partner_error
        });
      }
      return res.status(201).json({ message });
    } catch (err) {
      return res.status(400).json({ error: getErrMessage(err, 'Could not send message.') });
    }
  });

  router.post('/conversations/:id/partner-reply', async (req, res) => {
    try {
      const userId = getUserIdFromReq(req) ?? store.getDemoUser().id;
      const history = store.getMessages(req.params.id);
      const latestUserMsg = [...history].reverse().find((m) => m.senderId === userId);
      if (!latestUserMsg) {
        return res.status(400).json({ error: 'Send a message first so your partner can reply.' });
      }
      const reply = await triggerPartnerReply(req.params.id, userId, latestUserMsg);
      if (!reply) {
        return res.status(400).json({ error: 'This partner does not support instant replies.' });
      }
      return res.json({ message: reply });
    } catch (err) {
      return res
        .status(502)
        .json({ error: getErrMessage(err, 'Could not generate partner reply right now.') });
    }
  });

  router.post('/messages/:id/correct', (req, res) => {
    try {
      const userId = getUserIdFromReq(req) ?? store.getDemoUser().id;
      const { correctedText, note } = req.body ?? {};
      if (!correctedText || !String(correctedText).trim()) {
        return res.status(400).json({ error: 'Please provide the corrected sentence.' });
      }
      const message = store.addCorrection(
        req.params.id,
        userId,
        String(correctedText),
        String(note ?? ''),
      );
      io.to(message.conversationId).emit('chat:message_updated', message);
      const author = store.getUserById(userId);
      if (author) io.emit('user:updated', toPublicUser(author));
      return res.json({ message, author });
    } catch (err) {
      return res.status(400).json({ error: getErrMessage(err, 'Could not save correction.') });
    }
  });

  router.post('/messages/:id/translation', (req, res) => {
    try {
      const { translation } = req.body ?? {};
      if (!translation || !translation.translation) {
        return res.status(400).json({ error: 'Invalid translation payload.' });
      }
      const message = store.setMessageTranslation(req.params.id, translation);
      io.to(message.conversationId).emit('chat:message_updated', message);
      return res.json({ message });
    } catch (err) {
      return res.status(400).json({ error: getErrMessage(err, 'Could not store translation.') });
    }
  });

  return router;
}
