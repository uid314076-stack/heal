import './lib/env.js';
import { createApp } from './app.js';
import { prisma } from './lib/prisma.js';

const portRaw = process.env.PORT ?? '4000';
const port = Number(portRaw);
if (!Number.isInteger(port) || port <= 0 || port > 65535) {
  console.error(`Invalid PORT value: ${portRaw}`);
  process.exit(1);
}

const nodeEnv = process.env.NODE_ENV ?? 'development';
const app = createApp();
const server = app.listen(port, () => {
  console.log(`HEAL API listening on http://localhost:${port} (${nodeEnv})`);
});

function shutdown(signal: string): void {
  console.log(`\n${signal} received, closing HEAL API...`);
  server.close(() => {
    void prisma.$disconnect().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
