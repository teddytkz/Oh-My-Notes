import { createPool } from 'mysql2/promise';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

async function main() {
  const host = process.env.DB_HOST;
  const database = process.env.DB_NAME;
  if (!host || !database) throw new Error('Missing DB_HOST or DB_NAME');
  const pool = createPool({
    host,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database,
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
    multipleStatements: true
  });
  const dir = fileURLToPath(new URL('./migrations/', import.meta.url));

  await pool.query(
    `CREATE TABLE IF NOT EXISTS _migrations (name varchar(255) PRIMARY KEY, applied_at timestamp NOT NULL DEFAULT now())`
  );

  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    const [rows] = await pool.query('SELECT name FROM _migrations WHERE name = ?', [file]);
    if (Array.isArray(rows) && rows.length) {
      console.log(`skip ${file}`);
      continue;
    }
    const sql = await readFile(`${dir}/${file}`, 'utf8');
    await pool.query(sql);
    await pool.query('INSERT INTO _migrations (name) VALUES (?)', [file]);
    console.log(`applied ${file}`);
  }
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
