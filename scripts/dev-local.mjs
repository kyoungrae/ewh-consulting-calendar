#!/usr/bin/env node
/**
 * Docker 없이 로컬 스모크 테스트용: in-memory Mongo(replica set) + API(3001) + 관리자 시드.
 * 프론트는 별도 `npm run dev` (5173, /api → 3001).
 */
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { MongoClient } from 'mongodb';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { hashPassword } from '../server/security.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const FRONT_ORIGIN = process.env.APP_ORIGIN || 'http://127.0.0.1:5173';
const API_PORT = Number(process.env.PORT || 3001);
const SESSION_SECRET = process.env.SESSION_SECRET || 'local-dev-session-secret-32chars-min!!';
const PII_KEY = process.env.PII_ENCRYPTION_KEY || 'local-dev-pii-encryption-key-32chars!!';

console.log('Starting MongoMemoryReplSet…');
const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' }
});
const uri = replSet.getUri();
const client = new MongoClient(uri);
await client.connect();
const db = client.db('ewh_consulting_local');

if (!(await db.collection('users').findOne({ userId: '805246' }))) {
    await db.collection('users').insertOne({
        _id: 'admin-local',
        uid: 'admin-local',
        userId: '805246',
        name: '관리자',
        email: 'admin@ewha.local',
        role: 'admin',
        status: 'approved',
        passwordHash: await hashPassword('admin1234'),
        authVersion: 0,
        createdAt: new Date(),
        updatedAt: new Date()
    });
    console.log('Seeded local admin 805246 / admin1234');
} else {
    console.log('Local admin 805246 already present');
}

await client.close();

writeFileSync(join(root, '.env.local-dev'), [
    `APP_ORIGIN=${FRONT_ORIGIN}`,
    'COOKIE_SECURE=false',
    'SESSION_TRANSPORT=cookie',
    'AUTH_PROVIDER=mongo',
    `SESSION_SECRET=${SESSION_SECRET}`,
    `PII_ENCRYPTION_KEY=${PII_KEY}`,
    `MONGODB_URI=${uri}`,
    'MONGODB_DB=ewh_consulting_local',
    `PORT=${API_PORT}`,
    'NODE_ENV=development',
    ''
].join('\n'));

console.log(`API → http://127.0.0.1:${API_PORT}`);
console.log(`Open frontend → ${FRONT_ORIGIN}`);
console.log('Login: 805246 / admin1234');

const child = spawn(process.execPath, ['--env-file=.env.local-dev', '--watch', 'server/index.mjs'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env }
});

const stop = async () => {
    try { child.kill('SIGTERM'); } catch { /* ignore */ }
    await replSet.stop();
    process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

child.on('exit', async (code) => {
    await replSet.stop();
    process.exit(code ?? 0);
});
