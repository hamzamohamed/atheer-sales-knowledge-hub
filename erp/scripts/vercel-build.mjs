/**
 * Hosted build (Vercel): generate client -> apply pending migrations (non-destructive,
 * forward-only) -> optional idempotent seed (only when SEED_PASSWORD is set) -> next build.
 */
import { execSync } from "node:child_process";

const run = (cmd) => { console.log(`\n$ ${cmd}`); execSync(cmd, { stdio: "inherit" }); };

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Connect a PostgreSQL database to this Vercel project first.");
  process.exit(1);
}
run("npx prisma generate");
run("npx prisma migrate deploy");
if (process.env.SEED_PASSWORD) run("npx tsx prisma/seed.ts");
else console.log("SEED_PASSWORD not set: skipping seed.");
run("npx next build");
