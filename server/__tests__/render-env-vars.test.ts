import assert from "node:assert/strict";
import { parseRenderEnvVarPage, upsertRenderEnvVar } from "../renderEnvVars";

const parsed = parseRenderEnvVarPage([
  { envVar: { key: "DATABASE_URL", value: "postgres://example" }, cursor: "cursor-1" },
  { envVar: { key: "NODE_ENV", value: "production" }, cursor: "cursor-2" },
]);
assert.deepEqual(parsed, {
  envVars: [
    { key: "DATABASE_URL", value: "postgres://example" },
    { key: "NODE_ENV", value: "production" },
  ],
  nextCursor: "cursor-2",
});

assert.deepEqual(upsertRenderEnvVar(parsed.envVars, "SETTINGS_ENCRYPTION_KEY", "generated-key"), [
  ...parsed.envVars,
  { key: "SETTINGS_ENCRYPTION_KEY", value: "generated-key" },
]);
assert.deepEqual(
  upsertRenderEnvVar(
    [...parsed.envVars, { key: "SETTINGS_ENCRYPTION_KEY", value: "old-key" }],
    "SETTINGS_ENCRYPTION_KEY",
    "new-key",
  ),
  [...parsed.envVars, { key: "SETTINGS_ENCRYPTION_KEY", value: "new-key" }],
);

assert.throws(
  () => parseRenderEnvVarPage([{ cursor: "cursor-without-env-var" }]),
  /without a key/,
);
console.log("✅ render-env-vars.test passed");
