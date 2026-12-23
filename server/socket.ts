import type { Server as SocketIOServer } from 'socket.io';
import type { ChatMessage } from '../src/types/index.js';
import { generatePartnerReply } from './gemini.js';
import { getErrMessage } from './httpHelpers.js';
import { store } from './store.js';

export type PartnerReplyTrigger = (
  conversationId: string,
  senderId: string,
  message: { id: string; text: string; audioDataUrl?: string; audioDurationSec?: number },
) => Promise<ChatMessage | null>;

/**
 * Attaches real-time presence, typing indicators, room management, and
 * de-duplicated AI partner replies to the Socket.io server instance.
 */
export function setupSocketHandlers(io: SocketIOServer): {
  triggerPartnerReply: PartnerReplyTrigger;
} {
  const socketUsers = new Map<string, string>();
  const activePartnerReplies = new Set<string>();

  const triggerPartnerReply: PartnerReplyTrigger = async (conversationId, senderId, message) => {
    const lockKey = `${conversationId}:${message.id}`;
    if (activePartnerReplies.has(lockKey)) return null;

    const conversations = store.listConversations(senderId);
    const conv = conversations.find((c) => c.id === conversationId);
    const partner = conv?.partner;
    const user = store.getUserById(senderId);

    if (!partner?.isSeededPartner || !user) return null;

    activePartnerReplies.add(lockKey);
    io.to(conversationId).emit('chat:typing', {
      conversationId,
      userId: partner.id,
      isTyping: true,
    });

    try {
      const history = store.getMessages(conversationId);
      const replyText = await generatePartnerReply(
        partner,
        user,
        history,
        message.audioDataUrl
          ? `[Sent a ${message.audioDurationSec ?? 2}-second voice note: "${message.text}"]`
          : message.text,
      );
      const replyMsg = store.addMessage({
        conversationId,
        senderId: partner.id,
        text: replyText,
        language: partner.nativeLanguage,
      });
      io.to(conversationId).emit('chat:typing', {
        conversationId,
        userId: partner.id,
        isTyping: false,
      });
      io.to(conversationId).emit('chat:message', replyMsg);
      return replyMsg;
    } catch (aiErr) {
      io.to(conversationId).emit('chat:typing', {
        conversationId,
        userId: partner.id,
        isTyping: false,
      });
      io.to(conversationId).emit('chat:partner_error', {
        conversationId,
        error: getErrMessage(
          aiErr,
          'Could not generate partner reply right now. Please try again.',
        ),
      });
      throw aiErr;
    } finally {
      activePartnerReplies.delete(lockKey);
    }
  };

  io.on('connection', (socket) => {
    socket.on('auth:identify', (userId: string) => {
      if (!userId || !store.getUserById(userId)) return;
      socketUsers.set(socket.id, userId);
      store.setUserOnline(userId, true);
      io.emit('presence:update', { userId, isOnline: true });
    });

    socket.on('chat:join', (conversationId: string) => {
      if (!conversationId) return;
      socket.join(conversationId);
    });

    socket.on('chat:leave', (conversationId: string) => {
      if (!conversationId) return;
      socket.leave(conversationId);
    });

    socket.on(
      'chat:typing',
      (payload: { conversationId: string; userId: string; isTyping: boolean }) => {
        if (!payload?.conversationId) return;
        socket.to(payload.conversationId).emit('chat:typing', payload);
      },
    );

    socket.on(
      'chat:send',
      async (payload: {
        id?: string;
        conversationId: string;
        senderId: string;
        text: string;
        audioDataUrl?: string;
        audioDurationSec?: number;
        language?: string;
        triggerPartnerReply?: boolean;
      }) => {
        try {
          if (!payload?.conversationId || !payload?.senderId) return;
          const message = store.addMessage({
            id: payload.id,
            conversationId: payload.conversationId,
            senderId: payload.senderId,
            text: payload.text || (payload.audioDataUrl ? 'Voice note' : ''),
            audioDataUrl: payload.audioDataUrl,
            audioDurationSec: payload.audioDurationSec,
            language: payload.language,
          });
          io.to(payload.conversationId).emit('chat:message', message);

          if (payload.triggerPartnerReply !== false) {
            await triggerPartnerReply(payload.conversationId, payload.senderId, message).catch(
              () => {
                // Already broadcast via chat:partner_error
              },
            );
          }
        } catch (err) {
          socket.emit('chat:partner_error', {
            conversationId: payload?.conversationId,
            error: getErrMessage(err, 'Failed to deliver message.'),
          });
        }
      },
    );

    socket.on('disconnect', () => {
      const userId = socketUsers.get(socket.id);
      if (userId) {
        socketUsers.delete(socket.id);
        const stillConnected = Array.from(socketUsers.values()).includes(userId);
        if (!stillConnected) {
          store.setUserOnline(userId, false);
          io.emit('presence:update', { userId, isOnline: false });
        }
      }
    });
  });

  return { triggerPartnerReply };
}
