import { promisify } from "node:util";
import { constants, zstdDecompress } from "node:zlib";
import { parseRuleContent, RULE_CONTENT_MAX_BYTES } from "@subboost/core/rules/rule-content-detection";

const MAX_ROWS = 10_000;
const MAX_TEXT_BYTES = 512 * 1024;
const MAX_MRS_BYTES = 16 * 1024 * 1024;
const decompress = promisify(zstdDecompress);

function requireValid(condition: boolean) {
  if (!condition) throw new Error("规则集格式无效");
}

// MRS v1 domain keys are stored in reverse order in a breadth-first trie.
// Each bitmap word is big-endian, but its bits are numbered from the low end.
function readDomains(leaves: Buffer, branches: Buffer, labels: Buffer) {
  const bit = (words: Buffer, index: number) => (words[(index >>> 3) ^ 7] >>> (index & 7)) & 1;
  requireValid(labels.length > 0 && leaves.length * 8 > labels.length && branches.length * 8 > labels.length * 2);
  const parents = new Uint32Array(Math.min(labels.length + 1, 2_000_000));
  const names = new Map<string, string>();
  const name = Buffer.alloc(256);
  let edge = 0;
  let cursor = 0;
  for (let node = 0; node <= labels.length; node++) {
    if (node >= parents.length || names.size >= MAX_ROWS) {
      requireValid(names.size > 0);
      return { entries: [...names.values()], truncated: true };
    }
    requireValid(node <= edge);
    if (bit(leaves, node)) {
      let length = 0;
      for (let i = node; i > 0; i = parents[i]) {
        requireValid(length < name.length);
        name[length++] = labels[i - 1];
      }
      const rule = name.toString("utf8", 0, length);
      const domain = rule.replace(/^\+?\./, "");
      requireValid(Boolean(domain) && !/[\s/:\u0000-\u001f\ufffd]/.test(domain));
      // Both ".example.org" and "+.example.org" may be paired with an exact leaf.
      names.set(domain, names.has(domain) ? "+." + domain : rule);
    }
    while (!bit(branches, cursor++)) {
      requireValid(++edge <= labels.length);
      if (edge < parents.length) parents[edge] = node;
    }
  }
  requireValid(edge === labels.length && names.size > 0);
  return { entries: [...names.values()], truncated: false };
}

function address(bytes: Buffer) {
  const hex = bytes.toString("hex");
  if (hex.startsWith("00000000000000000000ffff")) return bytes.subarray(12).join(".");
  return new URL("http://[" + hex.match(/.{4}/g)!.join(":") + "]/").hostname.slice(1, -1);
}

// The compiled IP set contains merged inclusive ranges, not the original CIDR lines.
function readRanges(ranges: Buffer) {
  const entries: string[] = [];
  requireValid(ranges.length > 0);
  for (let offset = 0; offset < ranges.length && entries.length < MAX_ROWS; offset += 32) {
    const start = ranges.subarray(offset, offset + 16);
    const end = ranges.subarray(offset + 16, offset + 32);
    requireValid(start.compare(end) <= 0);
    entries.push(start.equals(end) ? address(start) : address(start) + " – " + address(end));
  }
  return { entries, truncated: ranges.length > entries.length * 32 };
}

async function readMrs(bytes: Uint8Array) {
  const raw = await decompress(bytes, {
    maxOutputLength: MAX_MRS_BYTES,
    params: { [constants.ZSTD_d_windowLogMax]: 24 },
  });
  requireValid(raw.toString("latin1", 0, 4) === "MRS\x01" && (raw[4] === 0 || raw[4] === 1));
  // Skip the declared rule count. Only lengths checked against the buffer are used.
  let offset = 13;
  const take = (stride: number) => {
    const length = Number(raw.readBigUInt64BE(offset)) * stride;
    offset += 8;
    requireValid(length <= raw.length - offset);
    const result = raw.subarray(offset, offset + length);
    offset += length;
    return result;
  };
  take(1); // reserved metadata
  requireValid(raw[offset++] === 1);
  const result = raw[4] === 0
    ? { behavior: "domain", ...readDomains(take(8), take(8), take(1)) }
    : { behavior: "ipcidr", ...readRanges(take(32)) };
  requireValid(offset === raw.length);
  return { format: "mrs", ...result };
}

function readText(bytes: Uint8Array) {
  // Cut only at a line boundary, before constructing any YAML nodes.
  const text = new TextDecoder().decode(bytes.subarray(0, MAX_TEXT_BYTES));
  const sample = bytes.length > MAX_TEXT_BYTES ? text.slice(0, Math.max(0, text.lastIndexOf("\n"))) : text;
  const prefix = sample.split("\n", MAX_ROWS + 1).join("\n");
  const result = parseRuleContent(prefix);
  return { ...result, truncated: bytes.length > MAX_TEXT_BYTES || prefix.length < sample.length };
}

export async function previewRuleContent(bytes: Uint8Array) {
  requireValid(bytes.byteLength > 0 && bytes.byteLength <= RULE_CONTENT_MAX_BYTES);
  const isZstd = bytes.length >= 4 && Buffer.from(bytes.subarray(0, 4)).readUInt32LE() === 0xfd2fb528;
  const { format, behavior, entries, truncated } = isZstd ? await readMrs(bytes) : readText(bytes);
  let size = 0;
  const items = [];
  for (const entry of entries) {
    size += Buffer.byteLength(entry);
    if (size > MAX_TEXT_BYTES || items.length === MAX_ROWS) break;
    items.push(entry);
  }
  return { format, behavior, items, truncated: truncated || items.length < entries.length };
}
