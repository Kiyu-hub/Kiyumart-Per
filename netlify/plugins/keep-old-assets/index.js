// Keeps code files (dist/public/assets) from previous deploys online for a while.
//
// Each deploy replaces the hashed code files. A visitor who still has the
// previous version open asks for an old file; without this it is gone, which
// used to show "Updating KiyuMart…" / "Something went wrong" and force a reload.
// Old files are restored from Netlify's build cache into the new deploy (never
// overwriting current files) and pruned `days` after they were last deployed.
import fs from "node:fs";
import path from "node:path";

const ASSETS = "dist/public/assets";
const HISTORY = ".asset-history";
const STAMPS = ".stamps.json";
const CODE_FILE = /\.(?:js|css|woff2?)$/;

export const onPostBuild = async ({ inputs, utils }) => {
    const days = Number(inputs.days) || 14;
    const maxAgeMs = days * 24 * 60 * 60 * 1000;
    const now = Date.now();

    // Files produced by THIS build (taken before anything is restored).
    const built = fs.readdirSync(ASSETS).filter((name) => CODE_FILE.test(name));

    await utils.cache.restore(HISTORY);
    fs.mkdirSync(HISTORY, { recursive: true });
    let stamps = {};
    try { stamps = JSON.parse(fs.readFileSync(path.join(HISTORY, STAMPS), "utf8")); } catch { stamps = {}; }

    // This build's files were deployed now.
    for (const name of built) {
      stamps[name] = now;
      const keep = path.join(HISTORY, name);
      if (!fs.existsSync(keep)) fs.copyFileSync(path.join(ASSETS, name), keep);
    }

    // Older files: drop when past the window, otherwise put back into this deploy.
    let restored = 0;
    let pruned = 0;
    for (const name of fs.readdirSync(HISTORY)) {
      if (name === STAMPS || !CODE_FILE.test(name)) continue;
      const lastDeployed = Number(stamps[name] || 0);
      if (!lastDeployed || now - lastDeployed > maxAgeMs) {
        fs.rmSync(path.join(HISTORY, name), { force: true });
        delete stamps[name];
        pruned += 1;
        continue;
      }
      const target = path.join(ASSETS, name);
      if (!fs.existsSync(target)) {
        fs.copyFileSync(path.join(HISTORY, name), target);
        restored += 1;
      }
    }

    fs.writeFileSync(path.join(HISTORY, STAMPS), JSON.stringify(stamps));
    await utils.cache.save(HISTORY);
    console.log(`[keep-old-assets] ${built.length} new, ${restored} older file(s) kept online, ${pruned} expired (window ${days} days)`);
};
