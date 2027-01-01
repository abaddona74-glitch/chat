// npx tsx --test apps/server/tests/linkPreview.test.ts
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import zlib from "node:zlib";
import { readMeta, readTitle } from "../src/lib/htmlMeta.js";
import { MAX_PAGE_BYTES, PreviewCache, readPage } from "../src/lib/linkPreview.js";
import { guardedLookup, isPublicAddress } from "../src/lib/publicAddress.js";

const PAGE = `<html><head><title>Oddiy</title><meta property="og:title" content="Oddiy sahifa"></head></html>`;
const RESERVED = /reserved/;

let port = 0;
/** What reached the server, with the address it came to. */
let seen: string[] = [];
/** Stands in for the internet: only this one local address counts as public. */
const local = { isAllowed: (address: string) => address === "127.0.0.1", anyPort: true };
const at = (path: string) => `http://127.0.0.1:${port}${path}`;

const server = http.createServer((req, res) => {
  seen.push(`${req.socket.localAddress}${req.url}`);
  const html = { "content-type": "text/html; charset=utf-8" };
  const to = new URL(req.url!, "http://x").searchParams.get("to");
  if (to) return void res.writeHead(302, { location: to }).write("x".repeat(100_000));
  if (req.url === "/loop") return void res.writeHead(302, { location: "/loop" }).end();
  if (req.url === "/gzip") return void res.writeHead(200, { ...html, "content-encoding": "gzip" }).end(zlib.gzipSync(PAGE));
  if (req.url === "/bomb") {
    return void res.writeHead(200, { ...html, "content-encoding": "gzip" }).end(zlib.gzipSync(Buffer.alloc(50_000_000, "a")));
  }
  if (req.url === "/image") return void res.writeHead(200, { "content-type": "image/png" }).end("png");
  if (req.url === "/endless") {
    res.writeHead(200, html);
    const more = () => {
      while (!res.destroyed && res.write("a".repeat(65_536)));
    };
    res.on("drain", more);
    return more();
  }
  res.writeHead(200, html).end(PAGE);
});

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, "0.0.0.0", resolve));
  port = (server.address() as AddressInfo).port;
});
after(() => {
  server.closeAllConnections();
  server.close();
});

test("tells public addresses from inner ones", () => {
  for (const address of ["8.8.8.8", "172.15.0.1", "172.32.0.1", "2606:4700:4700::1111"]) {
    assert.equal(isPublicAddress(address), true, address);
  }
  for (const address of [
    "127.0.0.1", "10.1.2.3", "172.17.0.2", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0",
    "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::"
  ]) {
    assert.equal(isPublicAddress(address), false, address);
  }
});

test("refuses private addresses however they are written", async () => {
  seen = [];
  for (const host of [
    "127.0.0.1", "127.1", "2130706433", "0x7f000001", "0177.0.0.1", "0.0.0.0", "10.0.0.1", "172.17.0.1",
    "192.168.0.1", "169.254.169.254", "[::1]", "[::ffff:127.0.0.1]", "[fd00::1]", "localhost"
  ]) {
    await assert.rejects(readPage(`http://${host}:${port}/`, { anyPort: true }), RESERVED, host);
  }
  assert.deepEqual(seen, []);
});

test("a name is refused when any of its addresses is inner", async () => {
  const lookup = guardedLookup(isPublicAddress);
  await new Promise<void>((resolve) =>
    lookup("localhost", { all: true }, (error) => {
      assert.match(String(error), RESERVED);
      resolve();
    })
  );
});

test("refuses other schemes, ports and credentials", async () => {
  await assert.rejects(readPage("file:///etc/passwd"), /only http/);
  await assert.rejects(readPage("ftp://example.com/"), /only http/);
  await assert.rejects(readPage("http://user:pass@example.com/"), /credentials/);
  await assert.rejects(readPage("http://example.com:5432/"), /port/);
});

test("reads an ordinary page, also a packed one and through a redirect", async () => {
  for (const path of ["/", "/gzip", "/?to=/page", `/?to=${encodeURIComponent(at("/page"))}`]) {
    const html = await readPage(at(path), local);
    assert.equal(readMeta(html!, "og:title"), "Oddiy sahifa", path);
    assert.equal(readTitle(html!), "Oddiy", path);
  }
  assert.equal(await readPage(at("/image"), local), null);
});

test("a redirect to a private address is not followed", async () => {
  for (const target of [
    `http://127.0.0.2:${port}/secret`, `http://[::1]:${port}/secret`, "http://10.0.0.1/",
    "http://169.254.169.254/latest/meta-data/"
  ]) {
    seen = [];
    await assert.rejects(readPage(at(`/?to=${encodeURIComponent(target)}`), local), RESERVED, target);
    assert.equal(seen.length, 1, target);
  }
  await assert.rejects(readPage(at("/?to=file:///etc/passwd"), local), /only http/);
  await assert.rejects(readPage(at("/loop"), local), /too many redirects/);
});

test("reads only the start of a long page", async () => {
  assert.equal((await readPage(at("/endless"), local))!.length, MAX_PAGE_BYTES);
  assert.equal((await readPage(at("/bomb"), local))!.length, MAX_PAGE_BYTES);
});

test("a hostile page doesn't hold the server up", () => {
  const started = Date.now();
  for (const part of ["<meta", "<meta ", `<meta property="og:title" `, `property="og:title" `, `<meta a="`, "<title"]) {
    const html = `<meta ${part.repeat(Math.ceil(MAX_PAGE_BYTES / part.length))}`;
    readMeta(html, "og:title");
    readTitle(html);
  }
  assert.ok(Date.now() - started < 2000);
});

test("the cache stays small and forgets", async () => {
  const cache = new PreviewCache(30, 2, 100);
  cache.set("a", { title: "a" });
  cache.set("b", { title: "b" });
  cache.set("c", { title: "c" });
  cache.set("long", { title: "x".repeat(200) });
  assert.equal(cache.size, 2);
  assert.equal(cache.get("a"), undefined);
  assert.equal(cache.get("long"), undefined);
  assert.deepEqual(cache.get("c"), { title: "c" });
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(cache.get("c"), undefined);
});
