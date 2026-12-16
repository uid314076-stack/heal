import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

// One .env lives at the repository root and is shared by API, Prisma and seed.
const envPath = fileURLToPath(new URL('../../../.env', import.meta.url));
dotenv.config({ path: envPath, quiet: true });
