import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { repairControlChars, scan } from "./checker.ts";

const USAGE = [
  "Usage: jmode <file.jsonl> [options]",
  "",
  "Options:",
  "  --fix-newlines   escape raw control characters inside strings",
  "  --json           print a machine readable report",
  "  --quiet          suppress the summary line",
  "  -h, --help       show this message",
].join("\n");

export type Options = {
  file: string;
  fixNewlines: boolean;
  json: boolean;
  quiet: boolean;
  help: boolean;
};

type Finding = { line: number; column: number; index: number; reason: string };

class UsageError extends Error {}

export function parseArgs(argv: string[]): Options {
  const options: Options = { file: "", fixNewlines: false, json: false, quiet: false, help: false };
  for (const arg of argv) {
    if (arg === "--fix-newlines") options.fixNewlines = true;
    else if (arg === "--json") options.json = true;
    else if (arg === "--quiet") options.quiet = true;
    else if (arg === "-h" || arg === "--help") options.help = true;
    else if (arg.startsWith("-")) throw new UsageError(`unknown flag: ${arg}`);
    else if (options.file === "") options.file = arg;
    else throw new UsageError("only one input file is supported");
  }
  return options;
}

function snippet(line: string, index: number): string {
  const start = Math.max(0, index - 12);
  const end = Math.min(line.length, index + 12);
  return JSON.stringify(line.slice(start, end));
}

export function run(argv: string[]): number {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(error.message);
      console.error(USAGE);
      return 2;
    }
    throw error;
  }

  if (options.help) {
    console.log(USAGE);
    return 0;
  }
  if (options.file === "") {
    console.error(USAGE);
    return 2;
  }

  let raw: string;
  try {
    raw = readFileSync(resolve(options.file), "utf8");
  } catch {
    console.error(`cannot read ${options.file}`);
    return 2;
  }

  let text = raw;
  let repaired = 0;
  if (options.fixNewlines) {
    const result = repairControlChars(raw);
    text = result.text;
    repaired = result.repaired;
  }

  const lines = text.split("\n");
  const findings: Finding[] = [];
  let checked = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === "") continue;
    checked += 1;
    const outcome = scan(line);
    if (!outcome.ok) {
      findings.push({ line: i + 1, column: outcome.column, index: outcome.index, reason: outcome.reason });
    }
  }

  if (options.json) {
    console.log(JSON.stringify({ file: options.file, checked, repaired, findings }, null, 2));
  } else {
    for (const finding of findings) {
      const source = lines[finding.line - 1] ?? "";
      console.error(`${options.file}:${finding.line}:${finding.column}: ${finding.reason}`);
      console.error(`  near ${snippet(source, finding.index)}`);
    }
    if (!options.quiet) {
      console.log(`${checked} lines checked, ${findings.length} invalid, ${repaired} control chars escaped`);
    }
  }
  return findings.length === 0 ? 0 : 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = run(process.argv.slice(2));
}
