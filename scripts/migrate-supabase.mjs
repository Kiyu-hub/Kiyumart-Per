import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client } from "pg";
import { config as loadEnv } from "dotenv";

loadEnv();

const args = new Set(process.argv.slice(2));
const restoreMode = args.has("--restore");
const unknownArgs = [...args].filter((arg) => arg !== "--restore" && arg !== "--help");

if (args.has("--help")) {
  console.log("Read-only preflight: npm run db:migrate-supabase");
  console.log("Copy public schema/data to an empty target: npm run db:migrate-supabase -- --restore");
  console.log("Requires SOURCE_DATABASE_URL and TARGET_DATABASE_URL in the local environment.");
  process.exit(0);
}

if (unknownArgs.length > 0) {
  throw new Error(`Unsupported arguments: ${unknownArgs.join(", ")}`);
}

const sourceUrl = process.env.SOURCE_DATABASE_URL?.trim();
const targetUrl = process.env.TARGET_DATABASE_URL?.trim();
if (!sourceUrl || !targetUrl) {
  throw new Error("Set SOURCE_DATABASE_URL and TARGET_DATABASE_URL in your local .env before running the preflight.");
}

function parseConnection(value, label) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${label} must be a valid PostgreSQL connection URL.`);
  }

  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new Error(`${label} must use the postgres:// or postgresql:// protocol.`);
  }

  const database = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  const host = url.hostname.toLowerCase();
  if (!host || !database || !url.username || !url.password) {
    throw new Error(`${label} must include a host, database, username, and password.`);
  }

  return {
    url,
    host,
    port: Number(url.port || 5432),
    database,
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    isLocal: host === "localhost" || host === "127.0.0.1" || host === "::1",
  };
}

const source = parseConnection(sourceUrl, "SOURCE_DATABASE_URL");
const target = parseConnection(targetUrl, "TARGET_DATABASE_URL");
if (
  source.host === target.host &&
  source.port === target.port &&
  source.database === target.database
) {
  throw new Error("Source and target resolve to the same database; refusing to proceed.");
}

function createClient(connection) {
  return new Client({
    connectionString: connection.url.toString(),
    ssl: connection.isLocal ? false : { rejectUnauthorized: true },
    connectionTimeoutMillis: 10000,
    query_timeout: 30000,
  });
}

async function inspectDatabase(label, connection) {
  const client = createClient(connection);
  await client.connect();
  try {
    const info = await client.query(`
      SELECT current_setting('server_version') AS postgres_version,
             pg_database_size(current_database())::text AS database_size_bytes
    `);
    const tables = await client.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `);
    console.log(
      `[${label}] PostgreSQL ${info.rows[0].postgres_version}; ` +
      `${(Number(info.rows[0].database_size_bytes) / (1024 * 1024)).toFixed(1)} MiB; ` +
      `${tables.rowCount} public tables.`,
    );
    return { tables: tables.rows.map((row) => row.table_name), connection };
  } finally {
    await client.end();
  }
}

const sourceInfo = await inspectDatabase("source", source);
const targetInfo = await inspectDatabase("target", target);

if (sourceInfo.tables.length === 0) {
  throw new Error("The source database has no public tables; refusing to migrate an empty schema.");
}

if (!restoreMode) {
  console.log("Read-only preflight complete. No schema or data was changed.");
  console.log("The restore mode copies only the public schema; Supabase Auth/Storage are not included.");
  console.log("Restore mode requires the target public schema to have zero tables.");
  process.exit(0);
}

if (targetInfo.tables.length > 0) {
  throw new Error(
    `The target public schema contains ${targetInfo.tables.length} table(s); ` +
    "restore mode only runs against an empty target and never drops existing tables.",
  );
}

function runPostgresTool(command, toolArgs, connection) {
  const childEnv = {
    ...process.env,
    PGHOST: connection.host,
    PGPORT: String(connection.port),
    PGUSER: connection.username,
    PGPASSWORD: connection.password,
    PGDATABASE: connection.database,
    PGSSLMODE: connection.isLocal ? "disable" : "require",
  };
  delete childEnv.DATABASE_URL;
  delete childEnv.SOURCE_DATABASE_URL;
  delete childEnv.TARGET_DATABASE_URL;

  const result = spawnSync(command, toolArgs, {
    stdio: "inherit",
    env: childEnv,
  });

  if (result.error) {
    throw new Error(`${command} could not start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`${command} failed with exit code ${result.status ?? "unknown"}.`);
  }
}

const temporaryDirectory = mkdtempSync(path.join(os.tmpdir(), "kiyumart-supabase-migration-"), {
  mode: 0o700,
});

try {
  const dumpPath = path.join(temporaryDirectory, "public.dump");
  console.log("Exporting the source public schema and data to a temporary local dump...");
  runPostgresTool("pg_dump", [
    "--format=custom",
    "--no-owner",
    "--no-privileges",
    "--schema=public",
    `--file=${dumpPath}`,
  ], source);

  const childEnv = {
    ...process.env,
    PGHOST: target.host,
    PGPORT: String(target.port),
    PGUSER: target.username,
    PGPASSWORD: target.password,
    PGDATABASE: target.database,
    PGSSLMODE: target.isLocal ? "disable" : "require",
  };
  delete childEnv.DATABASE_URL;
  delete childEnv.SOURCE_DATABASE_URL;
  delete childEnv.TARGET_DATABASE_URL;

  const listResult = spawnSync("pg_restore", ["--list", dumpPath], {
    encoding: "utf8",
    env: childEnv,
  });
  if (listResult.error) {
    throw new Error(`pg_restore could not start: ${listResult.error.message}`);
  }
  if (listResult.status !== 0) {
    throw new Error(`pg_restore --list failed with exit code ${listResult.status ?? "unknown"}.`);
  }

  const restoreList = listResult.stdout
    .split(/\r?\n/)
    .filter((line) => !/^\d+;\s+\d+\s+\d+\s+SCHEMA\s+-\s+public(?:\s|$)/.test(line));
  if (restoreList.length === listResult.stdout.split(/\r?\n/).length) {
    throw new Error("The dump did not contain the expected public schema entry; refusing to restore.");
  }
  const restoreListPath = path.join(temporaryDirectory, "restore.list");
  writeFileSync(restoreListPath, restoreList.join("\n"), { mode: 0o600 });

  console.log("Restoring into the empty target in a single transaction...");
  runPostgresTool("pg_restore", [
    "--exit-on-error",
    "--single-transaction",
    "--no-owner",
    "--no-privileges",
    `--use-list=${restoreListPath}`,
    `--dbname=${target.database}`,
    dumpPath,
  ], target);
} finally {
  rmSync(temporaryDirectory, { recursive: true, force: true });
}

async function getRowCounts(connection, tableNames) {
  const client = createClient(connection);
  await client.connect();
  try {
    const counts = new Map();
    for (const tableName of tableNames) {
      const escapedName = tableName.replace(/"/g, '""');
      const result = await client.query(`SELECT count(*)::text AS row_count FROM public."${escapedName}"`);
      counts.set(tableName, result.rows[0].row_count);
    }
    return counts;
  } finally {
    await client.end();
  }
}

const [sourceCounts, targetInfoAfterRestore] = await Promise.all([
  getRowCounts(source, sourceInfo.tables),
  inspectDatabase("restored target", target),
]);
const sourceTableNames = [...sourceInfo.tables].sort();
const targetTableNames = [...targetInfoAfterRestore.tables].sort();
if (JSON.stringify(sourceTableNames) !== JSON.stringify(targetTableNames)) {
  throw new Error("Post-restore table names differ from the source; verify the destination before switching traffic.");
}

const targetCounts = await getRowCounts(target, targetInfoAfterRestore.tables);
const countMismatches = sourceTableNames.filter((tableName) => sourceCounts.get(tableName) !== targetCounts.get(tableName));
if (countMismatches.length > 0) {
  throw new Error(`Post-restore row counts differ in: ${countMismatches.join(", ")}`);
}

console.log(`Migration and table row-count verification passed for ${sourceTableNames.length} public tables.`);
console.log("The source was not modified. Switch application traffic only after independent acceptance checks.");
