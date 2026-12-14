import 'dotenv/config';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serve } from '@hono/node-server';
import { connectDB } from './db.js';
import auth, { initAuth } from './auth.js';
import games from './battleship.js';

import { installDice, attachDice } from './liarsdice-ws.js';
const app = new Hono();
installDice(app);

// Allow frontend requests
app.use('/api/*', cors({
  origin: [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
    'http://127.0.0.1:4173',
    'https://hhhhhbtx.github.io',
    ...(process.env.FRONTEND_URL
      ? [process.env.FRONTEND_URL]
      : [])
  ],
  allowMethods: [
    'GET',
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
    'OPTIONS'
  ],
  allowHeaders: [
    'Content-Type',
    'Authorization'
  ],
  maxAge: 86400
}));

app.get('/', (c) => {
  return c.json({
    message: 'Arcade API is running'
  }, 200);
});

app.get('/api/health', async (c) => {
  const db = await connectDB();
  await db.command({ ping: 1 });

  return c.json({
    status: 'ok',
    database: 'connected'
  }, 200);
});

app.route('/api/auth', auth);
app.route('/api/games', games);

app.notFound((c) => {
  return c.json({ error: 'Not found' }, 404);
});

app.onError((err, c) => {
  console.error(err);

  return c.json({
    error: 'Internal server error'
  }, 500);
});

await connectDB();
await initAuth();

const port = Number(process.env.PORT || 3000);

const server = serve({
  fetch: app.fetch,
  port
}, () => {
  console.log(`Server running on port ${port}`);
});
attachDice(server);
