"use client";

import { HomeSurface, type HomeSurfaceAdapter } from "@subboost/ui/product/home/home-surface";
import { readJsonResponse, readSourceImportResponse } from "@subboost/ui/product/client-response";
import { createRulesProductApi, type QuickTemplateDetail } from "@subboost/ui/product/api-adapter";
import { LOCAL_AUTO_UPDATE_POLICY } from "@local/lib/auto-update-policy";
import { MANUAL_IMPORT_TIMEOUT_MS } from "@local/lib/source-import-limits";

type TemplateListResponse = {
  templates?: Array<{ id: string; name?: string; description?: string }>;
};

const localHomeAdapter: HomeSurfaceAdapter = {
  loginHref: "/login",
  templateUploadHref: "/templates?upload=1",
  productApi: {
    sourceImport: {
      importSource: async (request) => {
        // Give the server time to return its own diagnostic before aborting the browser request.
        const signal = AbortSignal.timeout(MANUAL_IMPORT_TIMEOUT_MS + 5_000);
        try {
          const response = await fetch("/api/source-import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(request),
            signal,
          });
          const data = await readSourceImportResponse(response);
          signal.throwIfAborted();
          return {
            content: typeof data.content === "string" ? data.content : "",
            headers: data.headers || {},
            parseResult: data.parseResult,
          };
        } catch (error) {
          if (signal.aborted) throw new Error("订阅导入超时，请检查 SubBoost 服务及网络后重试");
          throw error;
        }
      },
    },
    templates: {
      catalogEnabled: false,
      builtinEngagementEnabled: false,
      loadMyTemplates: async () => {
        const data = await readJsonResponse<TemplateListResponse>(
          await fetch("/api/templates?type=my", { cache: "no-store" })
        );
        return (data.templates || []).map((template) => ({
          id: template.id,
          name: template.name || "未命名模板",
          description: template.description || "",
        }));
      },
      loadTemplateDetail: async (id) => {
        const response = await fetch(`/api/templates/${encodeURIComponent(id)}`, { cache: "no-store" });
        if (response.status === 404) return null;
        const data = await readJsonResponse<{ template?: QuickTemplateDetail }>(response);
        return data.template ?? null;
      },
    },
    rules: createRulesProductApi(),
  },
  loadSubscription: (id) => fetch(`/api/subscriptions/${encodeURIComponent(id)}`, { cache: "no-store" }),
  subscription: {
    loginHref: "/login",
    autoUpdateIntervalPolicy: LOCAL_AUTO_UPDATE_POLICY,
    saveSubscription: ({ isEditing, subscriptionId, payload }) => {
      const endpoint =
        isEditing && subscriptionId
          ? `/api/subscriptions/${encodeURIComponent(subscriptionId)}`
          : "/api/subscriptions";
      return fetch(endpoint, {
        method: isEditing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    },
  },
};

export default function Page() {
  return <HomeSurface adapter={localHomeAdapter} />;
}
