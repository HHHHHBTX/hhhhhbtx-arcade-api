import { randomBytes, createHash } from 'node:crypto';
import { getDB } from './db.js';

export async function githubLogin(c) {
  const { code } = await c.req.json().catch(() => ({}));
  if (typeof code !== 'string' || !code) return c.json({error:'Missing code'},400);
  const { GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, GITHUB_REDIRECT_URI } = process.env;
  if (!GITHUB_CLIENT_ID || !GITHUB_CLIENT_SECRET || !GITHUB_REDIRECT_URI) return c.json({error:'OAuth not configured'},503);
  const response = await fetch('https://github.com/login/oauth/access_token', {
    method:'POST', headers:{Accept:'application/json','Content-Type':'application/json'},
    body:JSON.stringify({client_id:GITHUB_CLIENT_ID,client_secret:GITHUB_CLIENT_SECRET,redirect_uri:GITHUB_REDIRECT_URI,code})
  });
  const grant = await response.json();
  if (!response.ok || !grant.access_token) return c.json({error:'GitHub authorization failed'},401);
  const headers = {Authorization:`Bearer ${grant.access_token}`,Accept:'application/vnd.github+json','User-Agent':'Arcade'};
  const profileResponse = await fetch('https://api.github.com/user',{headers});
  if (!profileResponse.ok) return c.json({error:'GitHub profile unavailable'},401);
  const profile = await profileResponse.json();
  if (!Number.isSafeInteger(profile.id)) return c.json({error:'Invalid GitHub profile'},401);
  const db = getDB();
  // Separate provider identity; never automatically link an existing password account by email.
  const email = `github-${profile.id}@users.noreply.github.com`;
  const githubId = String(profile.id);
  const users = db.collection('users');
  let user = await users.findOne({githubId});
  if (!user) {
    try {
      const inserted = await users.insertOne({email,githubId,createdAt:new Date()});
      user = {_id:inserted.insertedId,email};
    } catch (err) {
      if (err.code !== 11000) throw err;
      user = await users.findOne({githubId});
      if (!user) return c.json({error:'Account conflict'},409);
    }
  }
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now()+7*86400000);
  await db.collection('sessions').insertOne({tokenHash:createHash('sha256').update(token).digest('hex'),userId:user._id,createdAt:new Date(),expiresAt});
  return c.json({token,expiresAt,user:{id:user._id.toString(),email:user.email}});
}
