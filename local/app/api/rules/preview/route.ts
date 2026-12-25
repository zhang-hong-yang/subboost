import { parseRuleSetUrl } from "@subboost/core/rules/rule-model";
import { previewRuleContent } from "@subboost/server-core/rules/preview";
import { withCurrentAdmin } from "@local/lib/api-auth";
import { apiError, getStringField, jsonBodyError, LOCAL_JSON_BODY_LIMITS, readJsonBody } from "@local/lib/http";
import { consumeLocalRateLimit, localRateLimitResponse } from "@local/lib/rate-limit";
import { fetchRuleContentDirect } from "@local/lib/source-import";

export async function POST(request: Request) {
  return withCurrentAdmin(async (admin) => {
    const rate = consumeLocalRateLimit("rule-preview", admin.id, { limit: 60, windowMs: 60_000 });
    if (!rate.allowed) return localRateLimitResponse("预览过于频繁，请稍后重试", rate.retryAfterSeconds);
    const body = await readJsonBody(request, LOCAL_JSON_BODY_LIMITS.small);
    if (!body.ok) return jsonBodyError(body);

    let url: string;
    try {
      url = parseRuleSetUrl(getStringField(body.value, "url")).path;
    } catch {
      return apiError("无效的规则集地址", "BAD_REQUEST", 400);
    }

    const bytes = await fetchRuleContentDirect(url).catch(() => null);
    if (!bytes) return apiError("无法读取规则集，请检查来源或稍后重试", "VALIDATION_ERROR", 422);
    try {
      const preview = await previewRuleContent(bytes);
      return Response.json(preview, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return apiError("规则集格式不支持或内容超出预览限制", "VALIDATION_ERROR", 422);
    }
  });
}
