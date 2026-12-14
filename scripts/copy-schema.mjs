// Copies the canonical migration into lib/schema.sql so the serverless bundle
// always contains the schema even when only app files are traced.
import fs from "node:fs";

const source = new URL("../supabase/migrations/0001_init.sql", import.meta.url);
const target = new URL("../lib/schema.sql", import.meta.url);
fs.copyFileSync(source, target);
console.log("copied supabase/migrations/0001_init.sql -> lib/schema.sql");
