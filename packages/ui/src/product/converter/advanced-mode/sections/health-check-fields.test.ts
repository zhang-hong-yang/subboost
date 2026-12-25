import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EMPTY_HEALTH_CHECK } from "@subboost/core/config/health-check";
import { createHealthDraft, HealthCheckFields, parseHealthDraft } from "./health-check-fields";

describe("health check editor", () => {
  it("explains both schedules with the current interval and avoids invalid examples", () => {
    const render = (testInterval: string) => renderToStaticMarkup(createElement(HealthCheckFields, {
      draft: { ...createHealthDraft({}), testInterval }, onChange: () => {},
    }));
    const html = render("60");
    expect(html).toContain("最近 60 秒内用过该组才测");
    expect(html).toContain("每 60 秒测一次");
    expect(html).toContain("切换代理组不会立即触发测速");
    expect(render("0")).not.toContain("每 0 秒");
  });

  it("clears overrides while preserving explicit false and zero", () => {
    expect(parseHealthDraft(createHealthDraft({})).value).toStrictEqual(EMPTY_HEALTH_CHECK);
    const options = { testTolerance: 0, testLazy: false, testExpectedStatus: "200/204" };
    expect(parseHealthDraft(createHealthDraft(options))).toMatchObject({ valid: true, value: options });
  });

  it("keeps legacy zero intervals but requires positive intervals for new settings", () => {
    expect(parseHealthDraft(createHealthDraft({ testInterval: 0 }))).toMatchObject({ valid: true, value: { testInterval: 0 } });
    expect(parseHealthDraft({ ...createHealthDraft({}), testInterval: "0" }).valid).toBe(false);
  });

  it("rejects invalid fields without blocking fallback on hidden tolerance", () => {
    const draft = { ...createHealthDraft({}), testTolerance: "65536" };
    expect(parseHealthDraft(draft, "fallback").valid).toBe(true);
    const { errors } = parseHealthDraft({
      ...draft, testInterval: "2.3", testTimeout: "-1", testExpectedStatus: "299-200",
      testUrl: "https://user:pass@example.com/",
    }, "url-test");
    expect(Object.keys(errors).sort()).toEqual(["testExpectedStatus", "testInterval", "testTimeout", "testTolerance", "testUrl"]);
  });
});
