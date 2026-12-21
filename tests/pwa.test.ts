import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import manifest from "../app/manifest";

const origin = "https://crux.test";
const clientAsset = "/_next/static/chunks/site.js";
const source = readFileSync("scripts/worker.js", "utf8");

function worker() {
  const stored = new Set<string>();
  const listeners: Record<string, (event: object) => void> = {};
  const cache = {
    keys: async () => [...stored].map(path => new Request(origin + path)),
    match: async (path: string) => stored.has(path) ? path : undefined,
    addAll: async (files: Request[]) => files.forEach(file => {
      assert.equal(file.credentials, "omit");
      stored.add(new URL(file.url).pathname);
    }),
    put: async (path: string) => stored.add(path),
  };
  let policy = "public";
  vm.runInNewContext(source, {
    ASSETS: [clientAsset], BUILD_ID: "build-test", URL,
    Request: class extends Request {
      constructor(path: string, init: RequestInit) { super(origin + path, init); }
    },
    self: { location: { origin }, addEventListener: (key: string, cb: (e: object) => void) => { listeners[key] = cb; } },
    caches: { open: async () => cache },
    fetch: async (path: string, init: RequestInit) => {
      assert.equal(path, "/");
      assert.equal(init.credentials, "omit");
      return new Response("shell", { headers: { "Content-Type": "text/html", "Cache-Control": policy } });
    },
  });
  function dispatch(type: string, params: object = {}) {
    let response: Promise<unknown> | undefined;
    const collect = (promise: Promise<unknown>) => { response = promise; };
    listeners[type]({ waitUntil: collect, respondWith: collect, ...params });
    return response;
  }
  return {
    install: (header = "public") => {
      policy = header;
      return dispatch("install")!;
    },
    readiness: async () => {
      let ready = false;
      await dispatch("message", {
        data: "crux:check-shell",
        ports: [{ postMessage: (value: boolean) => { ready = value; } }],
      });
      return ready;
    },
    request: (path: string, extra: object = {}) => dispatch("fetch", {
      request: { url: new URL(path, origin).href, headers: new Headers(), method: "GET", mode: "navigate", ...extra },
    }),
    stored,
  };
}

test("manifest includes installable PNGs at the declared sizes", () => {
  const meta = manifest();
  assert.equal(meta.start_url, "/");
  assert.equal(meta.display, "standalone");
  const icons = meta.icons!.filter(icon => icon.type === "image/png");
  assert.deepEqual(new Set(icons.map(i => i.sizes)), new Set(["192x192", "512x512"]));
  for (const icon of icons) {
    const file = readFileSync("public" + icon.src);
    assert.equal(icon.sizes, file.readUInt32BE(16) + "x" + file.readUInt32BE(20));
  }
});

test("offline readiness requires the full public shell, with no private fallback caching", async () => {
  const sw = worker();
  await assert.rejects(sw.install("private, no-store"));
  assert.equal(await sw.readiness(), false);
  await sw.install();
  assert.equal(await sw.readiness(), true);
  assert.equal(await sw.request("/"), "/");
  assert.equal(await sw.request(clientAsset + "?dpl=abc"), clientAsset);
  sw.stored.delete(clientAsset);
  assert.equal(await sw.readiness(), false);
});

test("auth, API, cross-origin, non-navigation root requests and writes bypass the worker", () => {
  const sw = worker();
  for (const path of ["/api/sync", "/?code=test", "/?_rsc=test", "/private", "https://elsewhere.test/"]) {
    assert.equal(sw.request(path), undefined);
  }
  assert.equal(sw.request("/", { mode: "cors" }), undefined);
  assert.equal(sw.request("/", { method: "POST" }), undefined);
  assert.equal(sw.request(clientAsset, { headers: new Headers({ Authorization: "example" }) }), undefined);
});
