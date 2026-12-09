#!/usr/bin/env node
/**
 * Starts the local database and the Next.js dev server together.
 *   npm run dev
 */
import { spawn } from "node:child_process";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const port = process.env.PGLITE_PORT ?? "5434";

const db = spawn(process.execPath, ["scripts/pglite-server.mjs", port, path.join(root, ".data", "pglite")], {
  cwd: root,
  stdio: "inherit",
});

const env = {
  ...process.env,
  DATABASE_URL: process.env.DATABASE_URL ?? `postgresql://postgres@127.0.0.1:${port}/postgres`,
  PAYMENTS_SANDBOX: process.env.PAYMENTS_SANDBOX ?? "1",
};

const next = spawn(process.execPath.includes("node") ? "npx" : "npx", ["next", "dev", "-H", "0.0.0.0", "-p", "3001"], {
  cwd: root,
  stdio: "inherit",
  env,
});

const stop = () => {
  next.kill("SIGTERM");
  db.kill("SIGTERM");
  setTimeout(() => process.exit(0), 300);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
