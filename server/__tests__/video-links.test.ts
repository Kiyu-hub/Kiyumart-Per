import test from "node:test";
import assert from "node:assert/strict";
import { parseVideoLink, expandVideoLink, cleanVideoUrl, isShortVideoLink } from "../videoLinks";

test("accepts the social video sites, also when pasted with text around it", () => {
  assert.equal(parseVideoLink("https://www.tiktok.com/@amira/video/7312345678901234567")?.provider, "tiktok");
  assert.equal(parseVideoLink("Look at this https://vm.tiktok.com/ZMabc123/ so nice")?.provider, "tiktok");
  assert.equal(parseVideoLink("youtu.be/dQw4w9WgXcQ")?.provider, "youtube");
  assert.equal(parseVideoLink("https://www.instagram.com/reel/C1abcDEF/?igsh=xyz")?.provider, "instagram");
  assert.equal(parseVideoLink("https://fb.watch/abc/")?.provider, "facebook");
});

test("refuses everything else, including look-alike and internal addresses", () => {
  for (const bad of ["http://169.254.169.254/latest/meta-data", "https://localhost/x", "https://tiktok.com.evil.example/v", "https://eviltiktok.com/v", "ftp://youtube.com/x", "https://user:pw@youtube.com/watch?v=1", "https://youtube.com:8080/watch?v=1", "javascript:alert(1)", ""]) {
    assert.equal(parseVideoLink(bad), null, bad);
  }
});

test("short links are expanded, but redirects off the allowed sites are not followed", async () => {
  const hops: Record<string, Response> = {
    "https://vm.tiktok.com/ZMabc/": new Response(null, { status: 301, headers: { location: "https://www.tiktok.com/@amira/video/7312345678901234567?_r=1" } }),
    "https://www.tiktok.com/@amira/video/7312345678901234567?_r=1": new Response("ok"),
    "https://fb.watch/evil/": new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } }),
  };
  const fake = (async (u: string) => hops[u] ?? new Response("ok")) as any;
  const a = await expandVideoLink(new URL("https://vm.tiktok.com/ZMabc/"), fake);
  assert.equal(cleanVideoUrl(a), "https://www.tiktok.com/@amira/video/7312345678901234567");
  const b = await expandVideoLink(new URL("https://fb.watch/evil/"), fake);
  assert.equal(b.hostname, "fb.watch");
});

test("clean links keep the video id only", () => {
  assert.equal(cleanVideoUrl(new URL("https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=track&feature=share")), "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  assert.equal(isShortVideoLink(new URL("https://vm.tiktok.com/ZM1/")), true);
  assert.equal(isShortVideoLink(new URL("https://www.tiktok.com/@a/video/1")), false);
});
