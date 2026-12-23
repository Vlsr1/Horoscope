import assert from "node:assert/strict";
import { test } from "node:test";
import { shareUrl } from "../web/frontend/src/share.mjs";

test("points a shared link at the chosen sign and drops other query parameters", () => {
  assert.equal(
    shareUrl("http://127.0.0.1:3000/?sign=leo&utm=x#top", { sign: "virgo" }),
    "http://127.0.0.1:3000/?sign=virgo#top",
  );
});

test("keeps an address without a sign unchanged", () => {
  assert.equal(
    shareUrl("http://127.0.0.1:3000/history/2026-12-21#sign-leo"),
    "http://127.0.0.1:3000/history/2026-12-21#sign-leo",
  );
  assert.equal(shareUrl("http://127.0.0.1:3000/"), "http://127.0.0.1:3000/");
});

test("ignores a sign the site does not know and an address that is not a URL", () => {
  assert.equal(shareUrl("http://127.0.0.1:3000/", { sign: "ophiuchus" }), "http://127.0.0.1:3000/");
  assert.equal(shareUrl("not a url", { sign: "leo" }), null);
});
