// Fastest bulk IBAN checksum validator (Node 22, standard library only).
//
// One pass over the input bytes. Spaces are skipped, letters are read
// case-insensitively through a 256-entry value table (digit -> 0..9,
// letter -> 10..35, anything else -> -1), and the ISO 13616 mod-97 is
// accumulated with deferred reduction: the tail (characters from index 4)
// is folded into one number that is only reduced once it grows large, and
// the four head characters contribute head * 10^6 at the end, because the
// rearranged number is tail followed by the six expanded head digits.
// No regex, no BigInt, no per-line strings; answers are written as bytes
// into one preallocated buffer.

import { readFileSync, writeFileSync, readdirSync } from "node:fs";

const VAL = new Int8Array(256).fill(-1);
for (let i = 0; i < 10; i++) VAL[48 + i] = i; // 0-9
for (let i = 0; i < 26; i++) {
  VAL[65 + i] = 10 + i; // A-Z
  VAL[97 + i] = 10 + i; // a-z
}

function solve(buf: Buffer): Buffer {
  // Worst case every input byte is a newline answering "XX INVALID\n".
  const out = Buffer.allocUnsafe(buf.length * 11 + 11);
  let o = 0;
  let n = 0; // stripped length of the current line
  let c1 = 88; // 'X'
  let c2 = 88;
  let ok = 1; // pattern still possible
  let ccOk = 0; // first two stripped characters are both ASCII letters
  let firstOk = 0;
  let head = 0; // expanded value of the first four characters
  let acc = 0; // mod-97 accumulator over the tail, reduced lazily
  let lineBytes = 0; // any byte seen since the last newline

  for (let i = 0; i < buf.length; i++) {
    const b = buf[i];
    if (b === 10) {
      // End of line: emit the answer.
      out[o++] = ccOk === 1 ? c1 : 88;
      out[o++] = ccOk === 1 ? c2 : 88;
      if (ok === 1 && n >= 15 && n <= 34 && ((acc % 97) * 27 + head) % 97 === 1) {
        out[o++] = 32; out[o++] = 86; out[o++] = 65; out[o++] = 76;
        out[o++] = 73; out[o++] = 68; out[o++] = 10; // " VALID\n"
      } else {
        out[o++] = 32; out[o++] = 73; out[o++] = 78; out[o++] = 86;
        out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68;
        out[o++] = 10; // " INVALID\n"
      }
      n = 0; c1 = 88; c2 = 88; ok = 1; ccOk = 0; firstOk = 0; head = 0; acc = 0; lineBytes = 0;
      continue;
    }
    lineBytes = 1;
    if (b === 32) continue; // spaces are stripped
    const v = VAL[b];
    if (n < 4) {
      if (n === 0) {
        if (v >= 10) { c1 = b & 0xdf; firstOk = 1; } else ok = 0;
      } else if (n === 1) {
        if (v >= 10) { c2 = b & 0xdf; ccOk = firstOk; } else ok = 0;
      } else if (v < 0 || v > 9) {
        ok = 0; // check digits must be digits
      }
      if (v >= 0) head = head * (v >= 10 ? 100 : 10) + v;
      else ok = 0;
    } else if (v >= 0) {
      acc = acc * (v >= 10 ? 100 : 10) + v;
      if (acc >= 1e13) acc %= 97;
    } else {
      ok = 0;
    }
    n++;
  }
  if (lineBytes === 1) {
    // Last line without a trailing newline still gets its answer.
    out[o++] = ccOk === 1 ? c1 : 88;
    out[o++] = ccOk === 1 ? c2 : 88;
    if (ok === 1 && n >= 15 && n <= 34 && ((acc % 97) * 27 + head) % 97 === 1) {
      out[o++] = 32; out[o++] = 86; out[o++] = 65; out[o++] = 76;
      out[o++] = 73; out[o++] = 68; out[o++] = 10;
    } else {
      out[o++] = 32; out[o++] = 73; out[o++] = 78; out[o++] = 86;
      out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68;
      out[o++] = 10;
    }
  }
  return out.subarray(0, o);
}

// Graded runs: the only file in /input is <id>.in, answer to /output/<id>.out.
// Locally (no /input), read stdin and write stdout, as the brief's sample does.
let inputName: string | undefined;
try {
  inputName = readdirSync("/input").find((f) => f.endsWith(".in"));
} catch {
  inputName = undefined;
}
if (inputName !== undefined) {
  const data = readFileSync("/input/" + inputName);
  writeFileSync("/output/" + inputName.slice(0, -3) + ".out", solve(data));
} else {
  writeFileSync(1, solve(readFileSync(0)));
}
