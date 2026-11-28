import test from "node:test";
import assert from "node:assert/strict";
import { detectProvider } from "../src/providers.js";

test("detects known shortener domains and subdomains", () => {
  assert.equal(detectProvider("linkvertise.com"), "linkvertise");
  assert.equal(detectProvider("www.loot-link.com"), "lootlinks");
  assert.equal(detectProvider("abc.work.ink"), "work.ink");
});

test("does not match deceptive suffixes", () => {
  assert.equal(detectProvider("notlinkvertise.com"), "unknown");
  assert.equal(detectProvider("example.org"), "unknown");
});
