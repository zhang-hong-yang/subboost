"use client";

import { useMemo } from "react";
import { getGeneratedConfigPreview } from "@subboost/ui/store/config-store/generated-policy-targets";

export function DnsPreview({ yaml }: { yaml: string }) {
  const config = useMemo(() => getGeneratedConfigPreview(yaml)?.config, [yaml]);
  if (!config) return <p className="p-5 text-center text-sm text-fg-60">生成有效配置后可查看基础与 DNS 设置。</p>;

  const dns = config.dns;
  const sections = [
    { title: "基础配置", fields: [
      ["混合端口", "mixed-port", config["mixed-port"]],
      ["运行模式", "mode", config.mode],
      ["允许局域网连接", "allow-lan", config["allow-lan"]],
      ["IPv6", "ipv6", config.ipv6],
      ["日志级别", "log-level", config["log-level"]],
    ] },
    { title: "DNS", fields: [
      ["启用 DNS", "enable", dns?.enable],
      ["增强模式", "enhanced-mode", dns?.["enhanced-mode"]],
      ["DNS IPv6", "ipv6", dns?.ipv6],
      ["解析服务器", "nameserver", Array.isArray(dns?.nameserver) ? dns.nameserver.length + " 个" : undefined],
      ["备用服务器", "fallback", Array.isArray(dns?.fallback) ? dns.fallback.length + " 个" : undefined],
    ] },
  ] as const;
  return (
    <div className="h-full space-y-5 overflow-auto overscroll-contain p-4 text-xs custom-scrollbar">
      {sections.map(({ title, fields }) => (
        <section key={title}>
          <h3 className="mb-1 text-sm font-medium">{title}</h3>
          <dl className="divide-y divide-ink/10">
            {fields.map(([label, key, value]) => (
              <div className="flex items-center justify-between gap-3 py-2.5" key={key}>
                <dt className="flex flex-wrap items-baseline gap-x-2 text-fg-75">{label}<code className="text-[11px] text-fg-50">{key}</code></dt>
                <dd className="break-all text-right font-medium">
                  {typeof value === "boolean" ? (value ? "开启" : "关闭") :
                    typeof value === "string" || typeof value === "number" ? value : <span className="text-fg-50">未配置</span>}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
