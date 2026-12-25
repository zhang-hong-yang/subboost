import { zstdCompressSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { previewRuleContent } from "./preview";

function word(value: number) {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64BE(BigInt(value));
  return bytes;
}

function mrs(behavior: number, body: Buffer[]) {
  return zstdCompressSync(Buffer.concat([
    Buffer.from("MRS\x01"), Buffer.from([behavior]), word(2), word(0), Buffer.from([1]), ...body,
  ]));
}

describe("bounded rule-set preview", () => {
  it("combines the exact and suffix leaves of a breadth-first MRS trie", async () => {
    // Root has children a and b. Only a has its own child (the suffix dot).
    const bytes = mrs(0, [word(1), word(14), word(1), word(116), word(3), Buffer.from("ab.")]);
    expect(await previewRuleContent(bytes)).toEqual({
      format: "mrs", behavior: "domain", items: ["+.a", "b"], truncated: false,
    });
  });

  it("reads MRS ranges for IPv4-mapped and IPv6 addresses", async () => {
    const first = Buffer.from("00000000000000000000ffffc0000200", "hex");
    const last = Buffer.from("00000000000000000000ffffc00002ff", "hex");
    const ipv6 = Buffer.from("20010db8000000000000000000000001", "hex");
    const bytes = mrs(1, [word(2), first, last, ipv6, ipv6]);
    expect(await previewRuleContent(bytes)).toEqual({
      format: "mrs", behavior: "ipcidr", items: ["192.0.2.0 – 192.0.2.255", "2001:db8::1"], truncated: false,
    });
  });

  it("rejects truncated or malformed binary records before trusting length fields", async () => {
    await expect(previewRuleContent(mrs(1, [word(1_000_000)]))).rejects.toThrow();
    await expect(previewRuleContent(mrs(0, [word(1), word(14), word(1), word(0), word(3), Buffer.from("ab.")]))).rejects.toThrow();
    await expect(previewRuleContent(zstdCompressSync(Buffer.from("not a rule set")))).rejects.toThrow();
  });

  it("truncates large rule lists at a whole line and never returns raw comments", async () => {
    const preview = await previewRuleContent(Buffer.from("# header\n" + "+.example.test\n".repeat(110_000)));
    expect(preview).toMatchObject({ format: "text", behavior: "domain", truncated: true });
    expect(preview.items).toHaveLength(10_000);
    expect(preview.items[0]).toEqual("+.example.test");
    const long = await previewRuleContent(Buffer.from(("PROCESS-NAME," + "a".repeat(4000) + "\n").repeat(250)));
    expect(long.truncated).toBe(true);
    expect(long.items.at(-1)).toHaveLength(4013);
    expect(long.items.join("").length).toBeLessThanOrEqual(512 * 1024);
  });

  it("loads only valid YAML payloads, never subscriptions or alias trees", async () => {
    const preview = await previewRuleContent(Buffer.from("payload:\n  - 'DOMAIN,sub.example.org'\n"));
    expect(preview).toEqual({ format: "yaml", behavior: "classical", items: ["DOMAIN,sub.example.org"], truncated: false });
    await expect(previewRuleContent(Buffer.from("proxies: [{password: private}]"))).rejects.toThrow();
    await expect(previewRuleContent(Buffer.from("payload: &a [*a]"))).rejects.toThrow();
  });
});
