import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const eslintCli = path.join(projectRoot, "node_modules", "eslint", "bin", "eslint.js");
const result = spawnSync(
  process.execPath,
  [
    eslintCli,
    "--no-eslintrc",
    "-c",
    ".eslintrc.hooks.json",
    "--ext",
    ".ts,.tsx",
    "--no-inline-config",
    "client/src",
  ],
  {
    cwd: projectRoot,
    env: { ...process.env, ESLINT_USE_FLAT_CONFIG: "false" },
    stdio: "inherit",
  },
);

if (result.error) throw result.error;
process.exit(result.status ?? 1);
