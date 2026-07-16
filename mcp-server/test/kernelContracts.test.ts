import assert from "node:assert/strict";
import test from "node:test";
import { canonicalJson, sha256Canonical } from "../src/kernel/canonicalJson.js";
import { detectSensitiveData, assertPayloadBounds } from "../src/kernel/sensitiveData.js";
import { MAX_GENE_STATEMENT_BYTES } from "../src/kernel/constants.js";

test("canonical JSON sorts object keys and preserves array order", () => {
  assert.equal(canonicalJson({ z: 1, nested: { b: 2, a: 1 }, items: [2, 1] }),
    '{"items":[2,1],"nested":{"a":1,"b":2},"z":1}');
  assert.equal(sha256Canonical({ b: 2, a: 1 }), sha256Canonical({ a: 1, b: 2 }));
});

test("sensitive detection reports classes without echoing secret text", () => {
  const input = "Authorization: Bearer ghp_1234567890abcdefghijklmnop";
  const matches = detectSensitiveData(input);
  assert.deepEqual(matches.map((item) => item.kind), ["github_token"]);
  assert.doesNotMatch(JSON.stringify(matches), /ghp_1234567890/);
});

test("gene statements enforce an exact UTF-8 byte limit", () => {
  assert.doesNotThrow(() => assertPayloadBounds("x".repeat(MAX_GENE_STATEMENT_BYTES), {
    label: "gene.statement",
    max_bytes: MAX_GENE_STATEMENT_BYTES
  }));
  assert.throws(() => assertPayloadBounds("x".repeat(MAX_GENE_STATEMENT_BYTES + 1), {
    label: "gene.statement",
    max_bytes: MAX_GENE_STATEMENT_BYTES
  }), /gene\.statement exceeds 512 bytes/);
});
