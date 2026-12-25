import { describe, expect, it } from "vitest";
import { getGeneratedConfigPreview, getGeneratedPolicyTargetContext } from "./generated-policy-targets";

describe("generated policy targets", () => {
  it("uses the actual generated groups and nodes in their fallback order", () => {
    expect(getGeneratedPolicyTargetContext("proxy-groups:\n  - name: Regional\nproxies:\n  - name: module:cn\n"))
      .toEqual({ availablePolicyTargets: ["Regional", "module:cn", "DIRECT", "REJECT"], fallbackPolicyTarget: "Regional" });
    expect(getGeneratedPolicyTargetContext("proxy-groups: []\nproxies:\n  - name: Node\n"))
      .toEqual({ availablePolicyTargets: ["Node", "DIRECT", "REJECT"], fallbackPolicyTarget: "Node" });
    expect(getGeneratedPolicyTargetContext("proxy-groups: []\nproxies: []\n"))
      .toEqual({ availablePolicyTargets: ["DIRECT", "REJECT"], fallbackPolicyTarget: "DIRECT" });
  });

  it("does not infer a policy context from empty or invalid generated YAML", () => {
    expect(getGeneratedPolicyTargetContext("")).toBeUndefined();
    expect(getGeneratedConfigPreview("# draft")).toBeUndefined();
    expect(getGeneratedConfigPreview("proxy-groups: {}\nproxies: []")).toBeUndefined();
    expect(getGeneratedPolicyTargetContext("proxy-groups: [")).toBeUndefined();
    expect(getGeneratedPolicyTargetContext("proxy-groups: []")).toBeUndefined();
  });

  it("keeps rules visible when generated node and group lists are empty", () => {
    expect(getGeneratedConfigPreview("proxy-groups:\nproxies:\nrules:\n  - MATCH,DIRECT")).toMatchObject({
      nodes: [], proxyGroups: [], rules: ["MATCH,DIRECT"],
    });
  });

  it("ignores malformed generated entries while retaining real groups and nodes", () => {
    const yaml = [
      "proxy-groups:", "  - null", "  - not-a-group", "  - name: 42", "  - name: Regional",
      "proxies:", "  - null", "  - {}", "  - name: module:cn",
    ].join("\n");
    expect(getGeneratedPolicyTargetContext(yaml)).toEqual({
      availablePolicyTargets: ["Regional", "module:cn", "DIRECT", "REJECT"],
      fallbackPolicyTarget: "Regional",
    });
  });
});
