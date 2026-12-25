import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({ admin: vi.fn(), fetch: vi.fn(), limit: vi.fn() }));
vi.mock("@local/lib/api-auth", () => ({ withCurrentAdmin: mocks.admin }));
vi.mock("@local/lib/source-import", () => ({ fetchRuleContentDirect: mocks.fetch }));
vi.mock("@local/lib/rate-limit", () => ({
  consumeLocalRateLimit: mocks.limit,
  localRateLimitResponse: () => Response.json({}, { status: 429 }),
}));

const request = (url = "https://example.test/list?token=private") => new Request("http://local.test/api/rules/preview", {
  method: "POST", body: JSON.stringify({ url }),
});

describe("local rule preview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.admin.mockImplementation((handler) => handler({ id: "admin-1" }));
    mocks.limit.mockReturnValue({ allowed: true });
    mocks.fetch.mockResolvedValue(Buffer.from("+.example.org"));
  });

  it("checks authentication, rate limits and URL syntax before any transport", async () => {
    mocks.admin.mockResolvedValueOnce(Response.json({}, { status: 401 }));
    expect((await POST(request())).status).toBe(401);
    mocks.limit.mockReturnValueOnce({ allowed: false, retryAfterSeconds: 60 });
    expect((await POST(request())).status).toBe(429);
    expect((await POST(request("file:///tmp/rules.txt"))).status).toBe(400);
    expect((await POST(request("https://a:b@example.test/list"))).status).toBe(400);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("uses the guarded transport without exposing the URL or caching content", async () => {
    const result = await POST(request());
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(await result.json()).toEqual({ items: ["+.example.org"], format: "text", behavior: "domain", truncated: false });
    expect(mocks.fetch).toHaveBeenCalledWith("https://example.test/list?token=private");
  });

  it("never echoes upstream errors or non-rule content", async () => {
    mocks.fetch.mockRejectedValueOnce(new Error("private details")).mockResolvedValueOnce(Buffer.from("password: private"));
    for (let i = 0; i < 2; i++) {
      const result = await POST(request());
      expect(result.status).toBe(422);
      expect(await result.text()).not.toContain("private");
    }
  });
});
