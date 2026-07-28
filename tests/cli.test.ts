import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { run } from "../src/cli.ts";

function fixture(name: string, body: string): string {
  const dir = mkdtempSync(join(tmpdir(), "jmode-"));
  const path = join(dir, name);
  writeFileSync(path, body);
  return path;
}

test("returns 0 for clean jsonl", () => {
  const path = fixture("clean.jsonl", '{"id":1}\n{"id":2}\n');
  assert.equal(run([path, "--quiet"]), 0);
});

test("returns 1 for a broken line", () => {
  const path = fixture("broken.jsonl", '{"id":1}\n{"id":}\n');
  assert.equal(run([path, "--quiet"]), 1);
});

test("repairs escaped newlines before scanning", () => {
  const path = fixture("wrapped.jsonl", '{"id":1,"reply":"a\nb"}\n');
  assert.equal(run([path, "--quiet"]), 1);
  assert.equal(run([path, "--quiet", "--fix-newlines"]), 0);
});

test("returns 2 for a missing file", () => {
  assert.equal(run(["missing.jsonl", "--quiet"]), 2);
});

test("returns 2 on unknown flags", () => {
  assert.equal(run(["--nope"]), 2);
});
