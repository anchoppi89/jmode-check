# jmode-check

`jmode` checks that model output is strict JSON and reports the first
offending byte. It reads JSONL, one document per line, and exits non-zero
when any line fails.

## Quick start

```
node --experimental-strip-types src/cli.ts out.jsonl
```

Repair raw newlines that leaked into a prompt bundle before scanning:

```
node --experimental-strip-types src/cli.ts out.jsonl --fix-newlines
```

## Flags

| Flag | Default | Meaning |
| --- | --- | --- |
| `--fix-newlines` | off | escape raw control characters inside strings before scanning |
| `--json` | off | print a JSON report instead of human lines |
| `--quiet` | off | suppress the summary line |
| `-h`, `--help` | | print usage and exit 0 |

## Sample

Input:

```
{"id":1,"reply":"ok"}
{"id":2,"reply":"line one
line two"}
```

Output:

```
out.jsonl:2:24: raw control character inside string
  near "line one"
2 lines checked, 1 invalid, 0 control chars escaped
```

The second record is split by a literal newline, so the scanner flags the
byte where the string continues. With `--fix-newlines` the newline becomes
an escape sequence and both records validate.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | every non-empty line is strict JSON |
| 1 | at least one line failed the scan |
| 2 | usage error or unreadable file |

## Tests

```
npm test
```

The suite covers scanner offsets, escape handling, and the CLI return codes.
