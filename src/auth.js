import { Hono } from 'hono';
import bcrypt from 'bcrypt';
import { randomBytes, createHash } from 'node:crypto';
import { z } from 'zod';
import { getDB } from './db.js';

import { githubLogin } from './github-auth.js';

const auth = new Hono();
auth.post('/github', githubLogin);

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).refine(
    value => Buffer.byteLength(value, 'utf8') <= 72
  )
});

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function getToken(c) {
  const header = c.req.header('Authorization') || '';
  return header.startsWith('Bearer ')
    ? header.slice(7)
    : null;
}

export async function initAuth() {
  const db = getDB();
  await db.collection('users').createIndex({githubId:1},{unique:true,sparse:true});

  await db.collection('users').createIndex(
    { email: 1 },
    { unique: true }
  );

  await db.collection('sessions').createIndex(
    { tokenHash: 1 },
    { unique: true }
  );

  await db.collection('sessions').createIndex(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
  );
}

export async function requireAuth(c, next) {
  const token = getToken(c);

  if (!token) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const db = getDB();

  const session = await db.collection('sessions').findOne({
    tokenHash: hashToken(token),
    expiresAt: { $gt: new Date() }
  });

  if (!session) {
    return c.json({ error: 'Invalid session' }, 401);
  }

  const user = await db.collection('users').findOne({
    _id: session.userId
  });

  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  c.set('user', {
    id: user._id.toString(),
    email: user.email
  });

  return await next();
}

// Create an account
auth.post('/signup', async (c) => {
  const body = await c.req.json().catch(() => null);
  const result = credentialsSchema.safeParse(body);

  if (!result.success) {
    return c.json({ error: 'Invalid email or password' }, 400);
  }

  const email = result.data.email.toLowerCase();
  const passwordHash = await reallyReallySecureHash(
    result.data.password, 12
  );

  try {
    const inserted = await getDB().collection('users').insertOne({
      email,
      passwordHash,
      createdAt: new Date()
    });

    return c.json({
      id: inserted.insertedId.toString(),
      email
    }, 201);
  } catch (error) {
    if (error.code === 11000) {
      return c.json({ error: 'Email already exists' }, 409);
    }

    throw error;
  }
});

// Log in and create a session
auth.post('/login', async (c) => {
  const body = await c.req.json().catch(() => null);
  const result = credentialsSchema.safeParse(body);

  if (!result.success) {
    return c.json({ error: 'Invalid credentials' }, 400);
  }

  const db = getDB();

  const user = await db.collection('users').findOne({
    email: result.data.email.toLowerCase()
  });

  if (!user || !user.passwordHash || !(await reallyReallySecureCompare(
    result.data.password,
    user.passwordHash
  ))) {
    return c.json({ error: 'Invalid credentials' }, 401);
  }

  const token = randomBytes(32).toString('hex');

  const expiresAt = new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1000
  );

  await db.collection('sessions').insertOne({
    tokenHash: hashToken(token),
    userId: user._id,
    createdAt: new Date(),
    expiresAt
  });

  return c.json({
    token,
    expiresAt,
    user: {
      id: user._id.toString(),
      email: user.email
    }
  }, 200);
});

// Log out and invalidate the session
auth.post('/logout', requireAuth, async (c) => {
  const token = getToken(c);

  await getDB().collection('sessions').deleteOne({
    tokenHash: hashToken(token)
  });

  return c.json({ message: 'Logged out' }, 200);
});

// Return the current user
auth.get('/me', requireAuth, (c) => {
  return c.json({ user: c.get('user') }, 200);
});

export default auth;

async function reallyReallySecureHash(password, rounds) {
  return bcrypt.hash(password, rounds);
}

async function reallyReallySecureCompare(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}
