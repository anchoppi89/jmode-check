/**
 * Strict JSON scanner that reports the first offending byte.
 * Model output is often near-JSON, so the offset matters more than a
 * generic parser complaint.
 */

export type ScanError = {
  ok: false;
  index: number;
  line: number;
  column: number;
  reason: string;
};

export type ScanResult = { ok: true; bytes: number } | ScanError;

const WHITESPACE = new Set([" ", "\t", "\n", "\r"]);
const NUMBER = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;
const HEX = /^[0-9a-fA-F]{4}$/;
const SIMPLE_ESCAPES = new Set(['"', "\\", "/", "b", "f", "n", "r", "t"]);

class SyntaxProblem extends Error {
  index: number;
  reason: string;

  constructor(index: number, reason: string) {
    super(reason);
    this.index = index;
    this.reason = reason;
  }
}

class Scanner {
  text: string;
  pos: number;

  constructor(text: string) {
    this.text = text;
    this.pos = 0;
  }

  run(): number {
    this.skipWhitespace();
    this.readValue();
    this.skipWhitespace();
    if (this.pos !== this.text.length) {
      this.fail("trailing data after top-level value");
    }
    return this.pos;
  }

  fail(reason: string): never {
    throw new SyntaxProblem(this.pos, reason);
  }

  peek(): string {
    return this.pos < this.text.length ? this.text[this.pos] : "";
  }

  skipWhitespace(): void {
    while (WHITESPACE.has(this.peek())) {
      this.pos += 1;
    }
  }

  readValue(): void {
    const ch = this.peek();
    if (ch === "{") this.readObject();
    else if (ch === "[") this.readArray();
    else if (ch === '"') this.readString();
    else if (ch === "-" || (ch >= "0" && ch <= "9")) this.readNumber();
    else if (ch === "t") this.readLiteral("true");
    else if (ch === "f") this.readLiteral("false");
    else if (ch === "n") this.readLiteral("null");
    else if (ch === "") this.fail("unexpected end of input, expected a value");
    else this.fail(`unexpected character ${JSON.stringify(ch)}, expected a value`);
  }

  readObject(): void {
    this.pos += 1;
    this.skipWhitespace();
    if (this.peek() === "}") {
      this.pos += 1;
      return;
    }
    for (;;) {
      this.skipWhitespace();
      if (this.peek() !== '"') this.fail("expected a double-quoted object key");
      this.readString();
      this.skipWhitespace();
      if (this.peek() !== ":") this.fail("expected ':' after object key");
      this.pos += 1;
      this.skipWhitespace();
      this.readValue();
      this.skipWhitespace();
      const ch = this.peek();
      if (ch === ",") {
        this.pos += 1;
        continue;
      }
      if (ch === "}") {
        this.pos += 1;
        return;
      }
      this.fail("expected ',' or '}' in object");
    }
  }

  readArray(): void {
    this.pos += 1;
    this.skipWhitespace();
    if (this.peek() === "]") {
      this.pos += 1;
      return;
    }
    for (;;) {
      this.skipWhitespace();
      this.readValue();
      this.skipWhitespace();
      const ch = this.peek();
      if (ch === ",") {
        this.pos += 1;
        continue;
      }
      if (ch === "]") {
        this.pos += 1;
        return;
      }
      this.fail("expected ',' or ']' in array");
    }
  }

  readString(): void {
    this.pos += 1;
    for (;;) {
      const ch = this.peek();
      if (ch === "") this.fail("unterminated string");
      if (ch === '"') {
        this.pos += 1;
        return;
      }
      if (ch === "\\") {
        this.pos += 1;
        this.readEscape();
        continue;
      }
      if (ch.charCodeAt(0) < 0x20) this.fail("raw control character inside string");
      this.pos += 1;
    }
  }

  readEscape(): void {
    const ch = this.peek();
    if (ch === "") this.fail("unterminated escape sequence");
    if (SIMPLE_ESCAPES.has(ch)) {
      this.pos += 1;
      return;
    }
    if (ch === "u") {
      const digits = this.text.slice(this.pos + 1, this.pos + 5);
      if (!HEX.test(digits)) this.fail("expected four hex digits after \\u");
      this.pos += 5;
      return;
    }
    this.fail(`invalid escape sequence \\${ch}`);
  }

  readNumber(): void {
    NUMBER.lastIndex = this.pos;
    const match = NUMBER.exec(this.text);
    if (match === null) {
      return this.fail("malformed number");
    }
    this.pos += match[0].length;
  }

  readLiteral(word: string): void {
    if (this.text.startsWith(word, this.pos)) {
      this.pos += word.length;
      return;
    }
    this.fail(`expected literal ${word}`);
  }
}

function locate(text: string, index: number): { line: number; column: number } {
  let line = 1;
  let column = 1;
  const limit = Math.min(index, text.length);
  for (let i = 0; i < limit; i += 1) {
    if (text[i] === "\n") {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
  }
  return { line, column };
}

export function scan(text: string): ScanResult {
  const scanner = new Scanner(text);
  try {
    return { ok: true, bytes: scanner.run() };
  } catch (error) {
    if (error instanceof SyntaxProblem) {
      const { line, column } = locate(text, error.index);
      return { ok: false, index: error.index, line, column, reason: error.reason };
    }
    throw error;
  }
}

const CONTROL_ESCAPES: Record<string, string> = {
  "\n": "\\n",
  "\r": "\\r",
  "\t": "\\t",
  "\b": "\\b",
  "\f": "\\f",
};

export type RepairResult = { text: string; repaired: number };

export function repairControlChars(text: string): RepairResult {
  const out: string[] = [];
  let repaired = 0;
  let inString = false;
  let escaped = false;
  for (const ch of text) {
    if (!inString) {
      if (ch === '"') inString = true;
      out.push(ch);
      continue;
    }
    if (escaped) {
      escaped = false;
      out.push(ch);
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      out.push(ch);
      continue;
    }
    if (ch === '"') {
      inString = false;
      out.push(ch);
      continue;
    }
    const code = ch.codePointAt(0) ?? 0;
    if (code < 0x20) {
      repaired += 1;
      out.push(CONTROL_ESCAPES[ch] ?? `\\u${code.toString(16).padStart(4, "0")}`);
      continue;
    }
    out.push(ch);
  }
  return { text: out.join(""), repaired };
}
