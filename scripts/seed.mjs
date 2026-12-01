// Applies db/setup.sql (schema + day calendar) and db/prompts.sql to DATABASE_URL during the Vercel
// build, so new prompt files go live with a deploy. Both files are idempotent
// (CREATE IF NOT EXISTS / upserts). Skips quietly when no database is set.
import { readFileSync } from "node:fs";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.log("seed: DATABASE_URL not set, skipping");
  process.exit(0);
}
const client = new pg.Client({ connectionString: url, ssl: url.includes("localhost") ? false : { rejectUnauthorized: false } });
await client.connect();
try {
  for (const file of ["db/setup.sql", "db/prompts.sql"]) {
    await client.query(readFileSync(file, "utf8"));
    console.log(`seed: applied ${file}`);
  }
  const { rows } = await client.query("SELECT count(DISTINCT day) AS days, count(*) AS prompts FROM prompts");
  console.log(`seed: ${rows[0].days} days, ${rows[0].prompts} prompts in the database`);
} finally {
  await client.end();
}
