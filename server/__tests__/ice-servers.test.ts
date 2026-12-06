import test from "node:test";
import assert from "node:assert/strict";
import { getIceServers, clearIceCacheForTests } from "../iceServers";

test("no relay set up: Google STUN only", async () => {
  clearIceCacheForTests();
  const out = await getIceServers({} as any);
  assert.equal(out.relay, false);
  assert.equal(out.iceServers.length, 1);
});

test("fixed TURN details from env are used", async () => {
  const out = await getIceServers({ TURN_URLS: "turn:a.example:443, turns:a.example:443", TURN_USERNAME: "u", TURN_CREDENTIAL: "p" } as any);
  assert.equal(out.relay, true);
  assert.deepEqual(out.iceServers[1], { urls: ["turn:a.example:443", "turns:a.example:443"], username: "u", credential: "p" });
});

test("Metered key: fetches credentials once and caches them", async () => {
  clearIceCacheForTests();
  let calls = 0;
  const fake = (async (url: string) => { calls++; assert.match(url, /^https:\/\/kiyumart\.metered\.live\/api\/v1\/turn\/credentials\?apiKey=k1$/); return new Response(JSON.stringify([{ urls: "turn:standard.relay.metered.ca:80", username: "x", credential: "y" }])); }) as any;
  const env = { METERED_TURN_APP: "kiyumart", METERED_TURN_API_KEY: "k1" } as any;
  const a = await getIceServers(env, fake);
  const b = await getIceServers(env, fake);
  assert.equal(a.relay, true);
  assert.equal(a.iceServers.length, 2);
  assert.deepEqual(a, b);
  assert.equal(calls, 1);
});

test("Metered down: falls back to STUN without crashing", async () => {
  clearIceCacheForTests();
  const out = await getIceServers({ METERED_TURN_APP: "kiyumart", METERED_TURN_API_KEY: "k1" } as any, (async () => new Response("no", { status: 500 })) as any);
  assert.equal(out.relay, false);
});

test("bad app names are ignored (no request to other hosts)", async () => {
  clearIceCacheForTests();
  let called = false;
  const out = await getIceServers({ METERED_TURN_APP: "evil.com/x?", METERED_TURN_API_KEY: "k1" } as any, (async () => { called = true; return new Response("[]"); }) as any);
  assert.equal(called, false);
  assert.equal(out.relay, false);
});
