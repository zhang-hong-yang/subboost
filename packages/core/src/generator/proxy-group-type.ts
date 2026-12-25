import {
  DEFAULT_LOAD_BALANCE_STRATEGY,
  type HealthCheckOptions,
  type LoadBalanceStrategy,
  type ProxyGroup,
  type ProxyGroupGroupType,
} from "@subboost/core/types/config";

type BuildTypedProxyGroupOptions = HealthCheckOptions & {
  name: string;
  groupType: ProxyGroupGroupType;
  proxies: string[];
  testUrl: string;
  testInterval: number;
  strategy?: LoadBalanceStrategy;
  extraFields?: Record<string, unknown>;
  urlTestLazy?: boolean;
};

export function uniqueProxyNames(values: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

export function buildTypedProxyGroup({
  name,
  groupType,
  proxies,
  testUrl,
  testInterval,
  testTimeout,
  testTolerance,
  testExpectedStatus,
  testLazy,
  strategy,
  extraFields = {},
  urlTestLazy = false,
}: BuildTypedProxyGroupOptions): ProxyGroup {
  const base: ProxyGroup = {
    name,
    type: "select",
    proxies,
    ...extraFields,
  };

  if (groupType !== "url-test" && groupType !== "fallback" && groupType !== "load-balance") return base;

  const group: ProxyGroup = { ...base, type: groupType, url: testUrl, interval: testInterval };
  if (testTimeout !== undefined) group.timeout = testTimeout;
  if (testExpectedStatus) group["expected-status"] = testExpectedStatus;
  if (testLazy !== undefined || groupType === "url-test") group.lazy = testLazy ?? urlTestLazy;
  if (groupType === "url-test" && testTolerance !== undefined) group.tolerance = testTolerance;
  if (groupType === "load-balance") group.strategy = strategy ?? DEFAULT_LOAD_BALANCE_STRATEGY;
  return group;
}
