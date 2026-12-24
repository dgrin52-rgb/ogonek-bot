import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'club.db');
const outDir = path.join(root, 'deploy-out');
const out = path.join(outDir, 'club.db');

if (!existsSync(src)) {
  console.error('club.db не найден:', src);
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
if (existsSync(out)) rmSync(out);

const db = new DatabaseSync(src);
db.exec(`VACUUM INTO '${out.replace(/\\/g, '/').replace(/'/g, "''")}'`);
db.close();

console.log('Консистентная копия БД:', out);
