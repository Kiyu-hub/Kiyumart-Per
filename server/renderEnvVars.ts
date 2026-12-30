export interface RenderEnvVar {
  key: string;
  value: string;
}

export function parseRenderEnvVarPage(payload: unknown): {
  envVars: RenderEnvVar[];
  nextCursor: string | null;
} {
  if (!Array.isArray(payload)) {
    throw new Error("Render returned an invalid environment variable list.");
  }

  const envVars: RenderEnvVar[] = [];
  let nextCursor: string | null = null;

  for (const item of payload) {
    if (!item || typeof item !== "object") {
      throw new Error("Render returned an invalid environment variable entry.");
    }

    const entry = item as Record<string, unknown>;
    const envVar = entry.envVar && typeof entry.envVar === "object"
      ? entry.envVar as Record<string, unknown>
      : entry;
    const key = typeof envVar.key === "string" ? envVar.key.trim() : "";
    if (!key) {
      throw new Error("Render returned an environment variable without a key. No environment changes were submitted.");
    }
    if (typeof envVar.value !== "string") {
      throw new Error(`Render returned an invalid value for environment variable ${key}. No environment changes were submitted.`);
    }

    envVars.push({ key, value: envVar.value });
    if (typeof entry.cursor === "string" && entry.cursor) {
      nextCursor = entry.cursor;
    }
  }

  return { envVars, nextCursor };
}

export function upsertRenderEnvVar(
  envVars: RenderEnvVar[],
  key: string,
  value: string,
): RenderEnvVar[] {
  return [
    ...envVars.filter((envVar) => envVar.key !== key),
    { key, value },
  ];
}
