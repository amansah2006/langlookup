import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Server as SocketIOServer } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { createAiRouter } from './server/routes/ai.js';
import { createAuthRouter } from './server/routes/auth.js';
import { createChatsRouter } from './server/routes/chats.js';
import { createHealthRouter } from './server/routes/health.js';
import { createMomentsRouter } from './server/routes/moments.js';
import { createUsersRouter } from './server/routes/users.js';
import { createVocabRouter } from './server/routes/vocab.js';
import { setupSocketHandlers } from './server/socket.js';

const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.use(express.json({ limit: '6mb' }));

const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: { origin: true, credentials: true },
  maxHttpBufferSize: 6e6,
});

// Real-time Socket.io presence, typing, and message delivery
const { triggerPartnerReply } = setupSocketHandlers(io);

// Modular REST API routes
app.use('/api/health', createHealthRouter());
app.use('/api/auth', createAuthRouter());
app.use('/api/users', createUsersRouter(io));
app.use('/api/chats', createChatsRouter(io, triggerPartnerReply));
app.use('/api/moments', createMomentsRouter(io));
app.use('/api/vocab', createVocabRouter());
app.use('/api/ai', createAiRouter(io));

// Fallback JSON 404 for unknown /api routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function bootstrap() {
  const isProd =
    process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist/index.html'));

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // Vite 8 emits /@vite/client with an unconditional WebSocket connect to port 24678
    // even when hmr/ws are false. Strip only that dead connect call so CSS/runtime helpers work
    // cleanly without proxy WebSocket errors.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code.replace(
          /transport\.connect\(createHMRHandler\(handleMessage\)\);?/,
          '/* Vite HMR WebSocket disabled */',
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        return res.send(patched);
      } catch (err) {
        return next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`LangLookup server listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
