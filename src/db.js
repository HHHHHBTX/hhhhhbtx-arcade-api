import 'dotenv/config';
import dns from 'node:dns';
import { MongoClient } from 'mongodb';

if (process.env.NODE_ENV !== 'production') {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
}

const uri = process.env.MONGODB_URI;

if (!uri) {
  throw new Error('MONGODB_URI is missing');
}

const client = new MongoClient(uri);
let db;

export async function connectDB() {
  if (!db) {
    await client.connect();
    const database = client.db(process.env.DB_NAME || 'arcade');
    await database.command({ ping: 1 });
    db = database;
    console.log('MongoDB connected successfully');
  }

  return db;
}

export function getDB() {
  if (!db) {
    throw new Error('Database is not connected');
  }

  return db;
}

export async function closeDB() {
  await client.close();
  db = undefined;
}