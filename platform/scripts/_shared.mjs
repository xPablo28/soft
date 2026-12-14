/**
 * Shared helpers for the command line scripts: .env loading, password hashing
 * (same scrypt parameters as the application) and small formatting utilities.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, "..");

export function loadEnv() {
  for (const name of [".env.local", ".env"]) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) continue;
    const contents = fs.readFileSync(file, "utf8");
    for (const line of contents.split("\n")) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (!match) continue;
      const [, key, raw] = match;
      if (process.env[key] !== undefined) continue;
      process.env[key] = raw.replace(/^["']|["']$/g, "");
    }
  }
}

const N = 16384;
const r = 8;
const p = 1;
const KEY_LENGTH = 64;

export function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16);
    crypto.scrypt(
      password.normalize("NFKC"),
      salt,
      KEY_LENGTH,
      { N, r, p, maxmem: 64 * 1024 * 1024 },
      (error, derived) => {
        if (error) reject(error);
        else resolve(`scrypt$${N}$${r}$${p}$${salt.toString("base64url")}$${derived.toString("base64url")}`);
      },
    );
  });
}

export function connectionString() {
  return process.env.DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5434/postgres";
}

export const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3001";
