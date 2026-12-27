import assert from "node:assert/strict";
import test from "node:test";

const site = "https://startupsphere-mern.vercel.app";
const backend = "https://startupsphere-mern.onrender.com";

// Use a fresh anonymous request each time. No production test accounts or secrets.
async function check(url, expected) {
  const response = await fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(90000),
  });
  assert.equal(response.status, expected, url + " returned " + response.status);
  return response;
}

test("Render redirects visitors to the React frontend", async () => {
  const redirect = await check(backend, 302);
  assert.equal(new URL(redirect.headers.get("location")).origin, site);
  const html = await (await check(site, 200)).text();
  assert.match(html, /<title>StartupSphere/);
  const bundle = html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.ok(bundle, "Missing frontend bundle");
  const js = await check(site + bundle, 200);
  assert.match(js.headers.get("content-type"), /javascript/);
});

test("Vercel reaches the workspace and Atlas via Render", async () => {
  const live = await check(site + "/live", 200);
  assert.equal((await live.json()).mode, "workspace");
  const health = await check(site + "/health", 200);
  assert.equal((await health.json()).ok, true);
});

test("Anonymous workspace requests are denied and never cached", async () => {
  const response = await check(site + "/api/state", 401);
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.equal((await response.json()).error, "Please sign in.");
});
