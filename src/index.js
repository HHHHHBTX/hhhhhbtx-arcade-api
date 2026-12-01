import 'dotenv/config';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { connectDB } from './db.js';
import auth, { initAuth } from './auth.js';
import games from './battleship.js';

const app = new Hono();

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

serve({
  fetch: app.fetch,
  port
}, () => {
  console.log(`Server running on port ${port}`);
});