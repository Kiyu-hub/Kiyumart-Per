import { cpSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(projectRoot, "attached_assets");
const destination = path.join(projectRoot, "dist", "public", "attached_assets");

mkdirSync(path.dirname(destination), { recursive: true });
cpSync(source, destination, { recursive: true, force: true });
