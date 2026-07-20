import test from "node:test";
import assert from "node:assert/strict";

import { repairControlChars, scan } from "../src/checker.ts";

test("accepts a compact object", () => {
  assert.equal(scan('{"id":1,"ok":true}').ok, true);
});

test("reports a trailing comma at the closing brace", () => {
  const result = scan('{"id":1,}');
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.index, 8);
  assert.match(result.reason, /object key/);
});

test("reports the column of a bad escape", () => {
  const result = scan('{"reply":"\\q"}');
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.column, 12);
  assert.match(result.reason, /invalid escape/);
});

test("rejects raw newlines inside strings", () => {
  const result = scan('{"reply":"a\nb"}');
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.reason, /control character/);
});

test("repairs control characters in place", () => {
  const repaired = repairControlChars('{"reply":"a\nb\tc"}');
  assert.equal(repaired.repaired, 2);
  assert.equal(repaired.text, '{"reply":"a\\nb\\tc"}');
  assert.equal(scan(repaired.text).ok, true);
});
