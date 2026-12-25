"use client";

import { EMPTY_HEALTH_CHECK, normalizeHealthCheckOptions } from "@subboost/core/config/health-check";
import { DEFAULT_SUBBOOST_CONFIG } from "@subboost/core/config/defaults";
import type { HealthCheckOptions, ProxyGroupGroupType } from "@subboost/core/types/config";
import { Button } from "@subboost/ui/components/ui/button";
import { FormField } from "@subboost/ui/components/ui/form-field";
import { Input } from "@subboost/ui/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@subboost/ui/components/ui/select";
import { useConfigStore } from "@subboost/ui/store/config-store";

export function createHealthDraft(options: HealthCheckOptions) {
  return {
    testUrl: options.testUrl ?? "",
    testInterval: String(options.testInterval ?? ""),
    legacyZeroInterval: options.testInterval === 0,
    testTimeout: String(options.testTimeout ?? ""),
    testTolerance: String(options.testTolerance ?? ""),
    testExpectedStatus: options.testExpectedStatus ?? "",
    testLazy: String(options.testLazy ?? "default"),
  };
}

type HealthDraft = ReturnType<typeof createHealthDraft>;

export function parseHealthDraft(draft: HealthDraft, groupType?: ProxyGroupGroupType) {
  const number = (raw: string) => /^\d+$/.test(raw.trim()) ? Number(raw) : undefined;
  const value: HealthCheckOptions = {
    ...EMPTY_HEALTH_CHECK,
    ...normalizeHealthCheckOptions({
      testUrl: draft.testUrl,
      testInterval: number(draft.testInterval),
      testTimeout: number(draft.testTimeout),
      testTolerance: number(draft.testTolerance),
      testExpectedStatus: draft.testExpectedStatus,
      testLazy: draft.testLazy === "default" ? undefined : draft.testLazy === "true",
    }),
  };
  const errors: Partial<Record<keyof HealthCheckOptions, string>> = {};
  if (draft.testUrl.trim() && !value.testUrl) errors.testUrl = "请输入不含账号密码的 HTTP/HTTPS 地址";
  if (draft.testInterval.trim() && (value.testInterval === undefined || (value.testInterval === 0 && !draft.legacyZeroInterval))) {
    errors.testInterval = "请输入正整数秒数";
  }
  if (draft.testTimeout.trim() && !value.testTimeout) errors.testTimeout = "请输入正整数毫秒数";
  if ((!groupType || groupType === "url-test") && draft.testTolerance.trim() && value.testTolerance === undefined) {
    errors.testTolerance = "请输入 0 到 65535 的整数";
  }
  if (draft.testExpectedStatus.trim() && !value.testExpectedStatus) errors.testExpectedStatus = "可填 204、200/302、200-299 或 *";
  return { valid: Object.keys(errors).length === 0, value, errors };
}

export function HealthCheckFields({ draft, onChange, groupType, isDialer }: {
  draft: HealthDraft;
  onChange: (value: HealthDraft) => void;
  groupType?: ProxyGroupGroupType;
  isDialer?: boolean;
}) {
  const settings = useConfigStore();
  const defaults: HealthCheckOptions = groupType ? settings : DEFAULT_SUBBOOST_CONFIG;
  const { errors, value } = parseHealthDraft(draft, groupType);
  const interval = errors.testInterval ? undefined : value.testInterval ?? defaults.testInterval;
  const inheritedLazy = defaults.testLazy ?? (groupType !== "url-test" || isDialer);
  const whenUsed = "使用代理组时检测";
  const always = "始终定时检测";
  const change = (key: keyof HealthCheckOptions, value: string) => onChange({ ...draft, [key]: value });
  const tolerance = !groupType || groupType === "url-test";
  const numeric = (key: "testInterval" | "testTimeout" | "testTolerance", label: string, fallback: number) => (
    <FormField label={label} error={errors[key]} className="min-w-0 gap-1.5">
      <Input className="h-9 text-xs" inputMode="numeric" placeholder={String(defaults[key] ?? fallback)}
        value={draft[key]} onChange={(e) => change(key, e.target.value)} />
    </FormField>
  );
  return (
    <div className="space-y-3">
      {groupType && (
        <div className="flex flex-wrap items-center justify-between gap-1">
          <p className="text-xs text-fg-65">健康检查 · 留空沿用全局设置</p>
          <Button type="button" variant="ghost" size="sm" className="h-6 px-1 text-xs" onClick={() => onChange(createHealthDraft({}))}>
            全部跟随全局
          </Button>
        </div>
      )}
      <FormField label="测速地址" className="gap-1.5" error={errors.testUrl}
        labelAction={
          <div className="flex flex-wrap gap-1">
            <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-[11px]"
              onClick={() => change("testUrl", DEFAULT_SUBBOOST_CONFIG.testUrl)}>Google</Button>
            <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-[11px]"
              onClick={() => change("testUrl", "https://cp.cloudflare.com/generate_204")}>Cloudflare</Button>
          </div>
        }>
        <Input className="h-9 text-xs" inputMode="url" spellCheck={false} placeholder={defaults.testUrl}
          value={draft.testUrl} onChange={(e) => change("testUrl", e.target.value)} />
      </FormField>
      <div className="grid min-w-0 grid-cols-2 gap-3">
        {numeric("testInterval", "检测间隔（秒）", DEFAULT_SUBBOOST_CONFIG.testInterval)}
        {numeric("testTimeout", "单次超时（毫秒）", 5000)}
        {tolerance && numeric("testTolerance", "切换容差（毫秒）", 0)}
        <FormField label="期望状态码" error={errors.testExpectedStatus} className="min-w-0 gap-1.5">
          <Input className="h-9 text-xs" placeholder={defaults.testExpectedStatus ?? "*"}
            value={draft.testExpectedStatus} onChange={(e) => change("testExpectedStatus", e.target.value)} />
        </FormField>
      </div>
      <Select value={draft.testLazy} onValueChange={(v) => change("testLazy", v)}>
        <FormField label="检测时机" className="gap-1.5" description={
          <span className="grid gap-1 text-fg-65">
            <span>客户端启动时先测一次，之后按间隔检测。切换代理组不会立即触发测速。</span>
            <span><strong className="mr-2 font-medium text-fg">{whenUsed}</strong>{interval ? `最近 ${interval} 秒` : "上个检测周期"}内用过该组才测，闲置时省流量。</span>
            <span><strong className="mr-2 font-medium text-fg">{always}</strong>{interval ? `每 ${interval} 秒测一次` : "按间隔测速"}，闲置时也能发现节点故障。</span>
            {!groupType && draft.testLazy === "default" && (
              <span>默认仅非中转的自动测速组始终检测，其他组按使用情况检测。</span>
            )}
          </span>
        }>
          <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
        </FormField>
        <SelectContent>
          <SelectItem value="default">{groupType ? `跟随全局（${inheritedLazy ? whenUsed : always}）` : "沿用各组原有默认值"}</SelectItem>
          <SelectItem value="true">{whenUsed}</SelectItem>
          <SelectItem value="false">{always}</SelectItem>
        </SelectContent>
      </Select>
      <p className="text-xs leading-5 text-fg-60">
        {tolerance && "自动测速时，延迟差超过容差才会切到更快的节点。"}
        {groupType === "fallback" && "故障切换按组内顺序优先使用可用节点。"}
        状态码填 * 表示不限，也可填 204 或 200-299。
      </p>
    </div>
  );
}
