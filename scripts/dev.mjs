#!/usr/bin/env node
/**
 * Development launcher.
 *
 * Starts a PGlite database server (PostgreSQL wire protocol) so that the
 * application speaks to a real database over the network. This avoids sharing
 * one embedded database directory between the Next.js dev processes, which
 * would corrupt the data when two instances open it at the same time.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import net from "node:net";

const port = Number(process.env.PGLITE_PORT ?? 5433);
const dataDir = process.env.PGLITE_DATA_DIR ?? path.join(process.cwd(), ".data", "pglite");
fs.mkdirSync(dataDir, { recursive: true });

function portFree(p) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => server.close(() => resolve(true)));
    server.listen(p, "127.0.0.1");
  });
}

async function main() {
  let dbProcess = null;
  if (await portFree(port)) {
    dbProcess = spawn(process.execPath, [path.join("scripts", "pglite-server.mjs"), String(port), dataDir], {
      stdio: "inherit",
      env: process.env,
    });
    // Wait until the port is listening.
    for (let i = 0; i < 100; i += 1) {
      if (!(await portFree(port))) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    console.log(`[dev] local database listening on 127.0.0.1:${port}`);
  } else {
    console.log(`[dev] using the database already listening on 127.0.0.1:${port}`);
  }

  const next = spawn(process.execPath, [path.join("node_modules", "next", "dist", "bin", "next"), "dev", ...process.argv.slice(2)], {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: process.env.DATABASE_URL ?? `postgresql://postgres@127.0.0.1:${port}/postgres`,
      DATABASE_POOL_MAX: process.env.DATABASE_POOL_MAX ?? "2",
    },
  });

  const shutdown = () => {
    next.kill("SIGTERM");
    dbProcess?.kill("SIGTERM");
    setTimeout(() => process.exit(0), 300);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  next.on("exit", (code) => {
    dbProcess?.kill("SIGTERM");
    process.exit(code ?? 0);
  });
}

main().catch((error) => {
  console.error("[dev] failed to start", error);
  process.exit(1);
});
