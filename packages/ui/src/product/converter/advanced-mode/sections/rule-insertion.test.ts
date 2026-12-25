import { describe, expect, it } from "vitest";
import { buildGeneratedRuleEntries, type RulesGenerateOptions } from "@subboost/core/generator/rules";
import type { CustomRule } from "@subboost/core/types/config";
import { findEarlierDomainRule, orderBeforeConflict, previewRuleInsertion } from "./rule-insertion";

const broad: CustomRule = { id: "broad", type: "DOMAIN-SUFFIX", value: "Example.Org", target: "DIRECT" };
const draft: CustomRule = { id: "new", type: "DOMAIN", value: "api.example.org", target: "REJECT" };
const options: RulesGenerateOptions = {
  enabledModules: ["private", "github", "final"],
  customRules: [broad, { ...draft, id: "fixed", value: "fixed.test" }],
};

describe("manual rule insertion", () => {
  it.each([
    { order: [], customOnly: false },
    { order: ["custom-rule:fixed", "custom-rule:broad"], customOnly: true },
  ])(
    "uses the generated order and preserves locks and MATCH (custom only $customOnly)",
    ({ order, customOnly }) => {
      const config = { ...options, ruleOrder: order };
      const insertion = previewRuleInsertion(config, draft.type, draft.target);
      const after = { ...config, customRules: [...config.customRules, draft] };
      const actual = buildGeneratedRuleEntries(after);
      expect(actual[insertion.index].key).toBe("custom-rule:new");
      const conflict = findEarlierDomainRule(insertion, draft.type, draft.value);
      expect.assert(conflict);
      const fixed = "custom-rule:fixed";
      const ruleOrder = orderBeforeConflict(insertion, conflict.entry.key, draft.id, order, [fixed]);
      const keys = buildGeneratedRuleEntries({ ...after, ruleOrder }).map((entry) => entry.key);
      expect(keys[conflict.position - 1]).toBe("custom-rule:new");
      expect(keys.indexOf(fixed)).toBe(actual.findIndex((entry) => entry.key === fixed));
      expect(keys.at(-1)).toBe("special:match");
      expect(ruleOrder.every((key) => key.startsWith("custom-rule:"))).toBe(customOnly);
    },
  );

  it("does not warn when the full custom order already places the new rule first", () => {
    const config = { ...options, ruleOrder: ["module:github:github", "custom-rule:broad"] };
    const insertion = previewRuleInsertion(config, draft.type, draft.target);
    expect(insertion.index).toBeLessThan(insertion.entries.findIndex((entry) => entry.key === "custom-rule:broad"));
    expect(findEarlierDomainRule(insertion, draft.type, draft.value)).toBeUndefined();
  });

  it("recognizes only covering domain conditions and compares the first matching target", () => {
    const check = (rule: CustomRule, type: CustomRule["type"] = "DOMAIN", value = draft.value) => {
      const insertion = previewRuleInsertion({ ...options, customRules: [rule, broad] }, type, draft.target);
      return findEarlierDomainRule(insertion, type, value)?.position;
    };
    expect(check(draft)).toBeUndefined();
    expect(check({ ...draft, target: "DIRECT" })).toBeGreaterThan(0);
    expect(check(draft, "DOMAIN-SUFFIX")).toBeGreaterThan(0);
    expect(check(draft, "DOMAIN", "otherexample.org")).toBeUndefined();
    expect(check({ ...draft, type: "DOMAIN-KEYWORD", value: "Abc", target: "DIRECT" }, "DOMAIN", "www.abc.test")).toBeGreaterThan(0);
    expect(check(draft, "PROCESS-NAME")).toBeUndefined();
  });
});
