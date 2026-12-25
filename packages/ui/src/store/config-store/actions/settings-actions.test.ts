import { describe, expect, it, vi } from "vitest";
import { createSettingsActions } from "./settings-actions";

function createStore(initial: Record<string, unknown> = {}) {
  let state = { ...initial };
  const set = vi.fn((next: any) => {
    const patch = typeof next === "function" ? next(state) : next;
    state = { ...state, ...patch };
  });
  const setAndGenerateConfig = vi.fn((updater: any) => {
    state = { ...state, ...updater(state) };
  });
  const get = vi.fn(() => state);
  return { get, set, setAndGenerateConfig, state: () => state };
}

describe("config store settings actions", () => {
  it("applies a health-check change once and clears omitted overrides on reset", () => {
    const store = createStore();
    const actions = createSettingsActions(store.set as any, store.get as any, store.setAndGenerateConfig as any);
    const base = { testUrl: "https://test.example.org", testInterval: 90 };
    const extras = { testTimeout: 1200, testTolerance: 0, testLazy: false, testExpectedStatus: "200-204" };

    actions.setHealthCheckOptions({ ...base, ...extras });
    expect(store.state()).toEqual({ ...base, ...extras });
    expect(store.setAndGenerateConfig).toHaveBeenCalledTimes(1);

    actions.setHealthCheckOptions(base);
    for (const key of Object.keys(extras)) expect(store.state()[key]).toBeUndefined();
    expect(store.state()).toMatchObject(base);
    expect(store.setAndGenerateConfig).toHaveBeenCalledTimes(2);
  });

  it("updates generated config settings through the generation path", () => {
    const store = createStore();
    const actions = createSettingsActions(store.set as any, store.get as any, store.setAndGenerateConfig as any);

    actions.setDnsYaml("dns: {}");
    actions.setMixedPort(7890);
    actions.setAllowLan(true);
    actions.setTestUrl("https://cp.cloudflare.com/generate_204");
    actions.setTestInterval(600);
    actions.setRuleProviderBaseUrl("https://rules.example.com");
    actions.setNodeNameFilter({
      enabled: true,
      excludeRegexes: ["  expire  ", "expire", ""],
    });
    actions.setCnIpNoResolve(true);
    actions.setExperimentalCnUseCnRuleSet(1 as unknown as boolean);

    expect(store.state()).toEqual({
      dnsYaml: "dns: {}",
      mixedPort: 7890,
      allowLan: true,
      testUrl: "https://cp.cloudflare.com/generate_204",
      testInterval: 600,
      ruleProviderBaseUrl: "https://rules.example.com",
      nodeNameFilter: {
        enabled: true,
        excludeRegexes: ["expire"],
      },
      cnIpNoResolve: true,
      experimentalCnUseCnRuleSet: true,
    });
    expect(store.setAndGenerateConfig).toHaveBeenCalledTimes(9);
    expect(store.set).not.toHaveBeenCalled();
  });

  it("rejects invalid node-name filters before updating generated config", () => {
    const store = createStore();
    const actions = createSettingsActions(
      store.set as any,
      store.get as any,
      store.setAndGenerateConfig as any
    );

    expect(() =>
      actions.setNodeNameFilter({
        enabled: true,
        excludeRegexes: ["("],
      })
    ).toThrow("第 1 行");
    expect(store.state()).toEqual({});
  });
});
