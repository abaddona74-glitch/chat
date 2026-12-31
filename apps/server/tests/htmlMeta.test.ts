import assert from "node:assert/strict";
import { test } from "node:test";
import { readMeta, readTitle } from "../src/lib/htmlMeta.js";
import { callPage } from "../src/lib/callPage.js";

test("reads either order and either quote", () => {
  assert.equal(readMeta(`<meta property="og:title" content="Qo'ng'iroq">`, "og:title"), "Qo'ng'iroq");
  assert.equal(readMeta(`<meta content='a "b" c' name='description'/>`, "description"), 'a "b" c');
  assert.equal(readMeta(`<meta property="og:title" content="">`, "og:title"), null);
});

test("decodes entities once", () => {
  assert.equal(readMeta(`<meta property="og:image" content="/a?x=1&amp;y=2">`, "og:image"), "/a?x=1&y=2");
  assert.equal(readTitle("<title>Tom &#38; Jerry &amp;lt; &#x27;</title>"), "Tom & Jerry &lt; '");
  assert.equal(readTitle("<title>&#999999;x</title>"), "\u{F423F}x");
});

test("the call page is previewed with the whole name", () => {
  const html = callPage({ token: "x".repeat(22), name: `O'ktam "<b>"` }, "");
  assert.equal(readMeta(html, "og:title"), `O'ktam "<b>" sizni qo'ng'iroqqa chaqiryapti`);
  assert.ok(!html.includes("<b>"));
});
