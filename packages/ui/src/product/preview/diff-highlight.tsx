"use client";

import * as React from "react";
import { Button } from "@subboost/ui/components/ui/button";
import { cn } from "@subboost/ui/lib/utils";

/**
 * YAML 语法高亮（简单版本）
 */
type YamlRenderMode = "highlight" | "plain";

const YAML_RENDER_LIMITS = {
  lineCount: 2500,
  charCount: 300000,
  longestLine: 4000,
} as const;

type YamlRenderStats = {
  lineCount: number;
  charCount: number;
  longestLine: number;
  shouldUsePlain: boolean;
};

function analyzeYamlRenderStats(content: string): YamlRenderStats {
  const charCount = content.length;
  if (!content) {
    return {
      lineCount: 0,
      charCount: 0,
      longestLine: 0,
      shouldUsePlain: false,
    };
  }

  let lineCount = 1;
  let longestLine = 0;
  let currentLineLength = 0;

  for (let i = 0; i < content.length; i += 1) {
    const ch = content.charCodeAt(i);
    if (ch === 10) {
      if (currentLineLength > longestLine) longestLine = currentLineLength;
      currentLineLength = 0;
      lineCount += 1;
      continue;
    }
    if (ch !== 13) currentLineLength += 1;
  }

  if (currentLineLength > longestLine) longestLine = currentLineLength;

  const shouldUsePlain =
    lineCount > YAML_RENDER_LIMITS.lineCount ||
    charCount > YAML_RENDER_LIMITS.charCount ||
    longestLine > YAML_RENDER_LIMITS.longestLine;

  return { lineCount, charCount, longestLine, shouldUsePlain };
}

export type YamlRuleFocus = { index: number; line: string };

export type YamlFocusSection = "overview" | "proxies" | "chain" | "proxy-groups" | "rules" | "dns";

function sectionLine(lines: string[], section: YamlFocusSection, node?: string) {
  if (section === "overview") return -1;
  if (section === "dns") {
    const dns = lines.findIndex((line) => line.startsWith("dns:"));
    return dns >= 0 ? dns : lines.findIndex((line) => /^[^\s#]/.test(line));
  }
  if (section !== "chain" && section !== "proxies") return lines.lastIndexOf(section + ":");

  // configToYaml 每个节点独占一行，name 在开头，dialer-proxy 在末尾。避免切换节点时重新解析整份 YAML。
  const start = lines.indexOf("proxies:");
  if (start >= 0 && (section === "chain" || node)) {
    const name = node && JSON.stringify(node).replace(/[\u007f-\u009f\u2028\u2029]/g,
      (ch) => "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0"));
    for (let i = start + 1; i < lines.length && lines[i].startsWith("  - "); i++) {
      if (section === "chain"
        ? /, dialer-proxy: (?:"(?:[^"\\]|\\.)*"|[^",{}]+)}$/.test(lines[i])
        : lines[i].startsWith("  - {name: " + name + ",")) return i;
    }
  }
  return section === "chain" ? lines.indexOf("proxy-groups:") : start;
}

export function YamlHighlight({ content, className, focusRule, focusSection, focusNode, nodeRequest }: {
  content: string;
  className?: string;
  focusRule?: YamlRuleFocus;
  focusSection?: YamlFocusSection;
  focusNode?: string;
  nodeRequest?: number;
}) {
  const [forceHighlight, setForceHighlight] = React.useState(false);
  const codeRef = React.useRef<HTMLPreElement>(null);

  const renderStats = React.useMemo(() => analyzeYamlRenderStats(content), [content]);

  React.useEffect(() => {
    setForceHighlight(false);
  }, [content]);

  const renderMode: YamlRenderMode =
    renderStats.shouldUsePlain && !forceHighlight ? "plain" : "highlight";

  const needsLines = renderMode === "highlight" || Boolean(focusRule || (focusSection && focusSection !== "overview"));
  const lines = React.useMemo(() => needsLines ? content.split("\n") : [], [content, needsLines]);
  const focusedLine = React.useMemo(() => {
    if (!focusRule) return focusSection ? sectionLine(lines, focusSection, focusNode) : -1;
    const start = lines.lastIndexOf("rules:") + 1;
    if (!start) return -1;
    const index = start + focusRule.index;
    return lines[index] === focusRule.line ? index : lines.indexOf(focusRule.line, start);
  }, [lines, focusRule, focusSection, focusNode]);

  const jump = focusRule ?? nodeRequest;
  React.useEffect(() => {
    const panel = codeRef.current?.parentElement;
    const target = codeRef.current?.querySelector('[aria-current="true"]');
    if (!panel) return;
    if (!jump && focusSection === "overview") {
      panel.scrollTop = panel.scrollLeft = 0;
      return;
    }
    if (!target) return;
    panel.scrollLeft = 0;
    panel.scrollTop += target.getBoundingClientRect().top - panel.getBoundingClientRect().top - (jump ? panel.clientHeight / 2 : 8);
  }, [jump, focusSection, focusedLine, renderMode]);

  // 窄屏下只在主动定位时跳到预览，继续调序时保留编辑区的位置。
  React.useEffect(() => {
    if (!jump) return;
    const target = codeRef.current?.querySelector('[aria-current="true"]');
    if (!target) return;
    const { top, bottom } = target.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) target.scrollIntoView({ block: "center", inline: "nearest" });
  }, [jump]);

  const highlightedLines = React.useMemo(() => {
    if (renderMode !== "highlight") return [];
    return lines.map((line, idx) => ({
      number: idx + 1,
      html: highlightYamlLine(line),
    }));
  }, [lines, renderMode]);

  const plainText = React.useMemo(() => {
    if (renderMode !== "plain" || focusedLine < 0) return content;
    return (
      <>
        {focusedLine > 0 && lines.slice(0, focusedLine).join("\n") + "\n"}
        <mark aria-current="true" className="bg-indigo-500/30 text-inherit">{lines[focusedLine]}</mark>
        {focusedLine + 1 < lines.length && "\n" + lines.slice(focusedLine + 1).join("\n")}
      </>
    );
  }, [content, lines, focusedLine, renderMode]);

  return (
    <div className={cn("overflow-auto", className)}>
      {focusNode && lines[focusedLine] === "proxies:" && (
        <p role="status" className="sticky top-0 z-10 break-all bg-code-panel px-3 py-2 text-xs text-amber-200">
          「{focusNode}」未出现在当前 YAML 的节点列表中。
        </p>
      )}
      {renderStats.shouldUsePlain && (
        <div className="mb-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
          <div className="flex items-center justify-between gap-2">
            <span>
              YAML 内容较大，已切换纯文本模式以避免卡顿
              {!forceHighlight &&
                `（${renderStats.lineCount} 行 / ${renderStats.charCount} 字符）`}
            </span>
            {forceHighlight ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setForceHighlight(false)}
                className="h-auto rounded border-amber-300/40 px-2 py-0.5 text-[10px] text-amber-100 hover:bg-amber-300/10"
              >
                恢复纯文本
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setForceHighlight(true)}
                className="h-auto rounded border-amber-300/40 px-2 py-0.5 text-[10px] text-amber-100 hover:bg-amber-300/10"
              >
                强制语法高亮
              </Button>
            )}
          </div>
        </div>
      )}

      {renderMode === "plain" ? (
        <pre ref={codeRef} className="px-3 py-2 text-xs font-mono whitespace-pre text-slate-200">{plainText}</pre>
      ) : (
        <pre ref={codeRef} className="w-max min-w-full text-xs font-mono">
          {highlightedLines.map(({ number, html }) => (
            <div
              key={number}
              aria-current={number === focusedLine + 1 ? "true" : undefined}
              className="flex hover:bg-ink/5 aria-current:bg-indigo-500/30 aria-current:shadow-[inset_3px_0_var(--color-indigo-400)]"
            >
              <span className="w-10 px-2 py-0.5 text-right text-fg-50 select-none border-r border-ink/10 flex-shrink-0">
                {number}
              </span>
              <span
                className="flex-1 px-3 py-0.5 whitespace-pre text-slate-200"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            </div>
          ))}
        </pre>
      )}
    </div>
  );
}

/**
 * 高亮单行 YAML
 */
function highlightYamlLine(line: string): string {
  // 注释
  if (line.trim().startsWith("#")) {
    return `<span class="text-fg-50">${escapeHtml(line)}</span>`;
  }

  // 空行
  if (!line.trim()) {
    return line;
  }

  // 数组项（必须在键值对之前检测，否则 `- {name: xxx}` 会被当作键值对）
  const arrayMatch = line.match(/^(\s*)(-)(\s+)(.*)$/);
  if (arrayMatch) {
    const [, indent, dash, space, value] = arrayMatch;
    const trimmedValue = value.trim();
    const highlightedValue = highlightYamlValue(trimmedValue);
    return `${escapeHtml(indent)}<span class="text-yellow-400">${dash}</span>${escapeHtml(space)}${highlightedValue}`;
  }

  // 键值对
  const keyMatch = line.match(/^(\s*)([^:]+)(:)(.*)$/);
  if (keyMatch) {
    const [, indent, key, colon, value] = keyMatch;
    const highlightedValue = highlightYamlValue(value.trim());
    return `${escapeHtml(indent)}<span class="text-cyan-400">${escapeHtml(key)}</span><span class="text-fg">${colon}</span> ${highlightedValue}`;
  }

  return escapeHtml(line);
}

/**
 * 高亮 YAML 值
 */
function highlightYamlValue(value: string): string {
  if (!value) return "";

  // 内联对象 {key: value, ...}
  if (value.startsWith("{") && value.endsWith("}")) {
    return highlightInlineObject(value);
  }

  // 内联数组 [item, ...]
  if (value.startsWith("[") && value.endsWith("]")) {
    return highlightInlineArray(value);
  }

  // 字符串（带引号）
  if (/^".*"$/.test(value)) {
    return `<span class="text-green-400">${escapeHtml(value)}</span>`;
  }

  // 数字
  if (/^-?\d+(\.\d+)?$/.test(value)) {
    return `<span class="text-orange-400">${escapeHtml(value)}</span>`;
  }

  // 布尔值
  if (/^(true|false)$/i.test(value)) {
    const color = value.toLowerCase() === "true" ? "text-emerald-400" : "text-rose-400";
    return `<span class="${color}">${escapeHtml(value)}</span>`;
  }

  // null
  if (/^(null|~)$/i.test(value)) {
    return `<span class="text-red-400">${escapeHtml(value)}</span>`;
  }

  // 协议类型关键词
  if (/^(ss|ssr|vmess|vless|trojan|anytls|hysteria2|hy2|socks5|socks4|http|https|relay|tailscale)$/.test(value)) {
    return `<span class="text-pink-400 font-medium">${escapeHtml(value)}</span>`;
  }

  // 特殊值关键词
  if (/^(auto|chrome|firefox|safari|edge|qq|random|tcp|ws|grpc|h2|quic)$/.test(value)) {
    return `<span class="text-sky-400">${escapeHtml(value)}</span>`;
  }

  return `<span class="text-slate-200">${escapeHtml(value)}</span>`;
}

/**
 * 高亮内联对象 {key: value, key2: value2}
 */
function highlightInlineObject(obj: string): string {
  const inner = obj.slice(1, -1);
  const parts: string[] = [];
  let current = "";
  let depth = 0;
  let inQuote = false;
  let quoteChar = "";

  for (let i = 0; i < inner.length; i++) {
    const char = inner[i];

    if (!inQuote && (char === '"' || char === "'")) {
      inQuote = true;
      quoteChar = char;
      current += char;
    } else if (inQuote && char === quoteChar && inner[i - 1] !== "\\") {
      inQuote = false;
      quoteChar = "";
      current += char;
    } else if (!inQuote && (char === "{" || char === "[")) {
      depth++;
      current += char;
    } else if (!inQuote && (char === "}" || char === "]")) {
      depth--;
      current += char;
    } else if (!inQuote && char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  if (current.trim()) parts.push(current.trim());

  const highlighted = parts.map((part) => {
    const colonIdx = part.indexOf(":");
    if (colonIdx === -1) return highlightYamlValue(part);

    const key = part.slice(0, colonIdx).trim();
    const val = part.slice(colonIdx + 1).trim();

    let keyColor = "text-cyan-400";
    if (["name", "type", "server", "port"].includes(key)) {
      keyColor = "text-amber-400 font-medium";
    } else if (["password", "uuid", "cipher", "auth-key"].includes(key)) {
      keyColor = "text-violet-400";
    } else if (["tls", "sni", "servername", "skip-cert-verify", "client-fingerprint"].includes(key)) {
      keyColor = "text-teal-400";
    } else if (key === "dialer-proxy") {
      keyColor = "text-rose-400 font-medium";
    }

    return `<span class="${keyColor}">${escapeHtml(key)}</span><span class="text-fg-60">:</span> ${highlightYamlValue(val)}`;
  });

  return `<span class="text-fg-40">{</span>${highlighted.join(`<span class="text-fg-40">,</span> `)}<span class="text-fg-40">}</span>`;
}

/**
 * 高亮内联数组 [item1, item2]
 */
function highlightInlineArray(arr: string): string {
  const inner = arr.slice(1, -1);
  const parts: string[] = [];
  let current = "";
  let depth = 0;
  let inQuote = false;
  let quoteChar = "";

  for (let i = 0; i < inner.length; i++) {
    const char = inner[i];

    if (!inQuote && (char === '"' || char === "'")) {
      inQuote = true;
      quoteChar = char;
      current += char;
    } else if (inQuote && char === quoteChar && inner[i - 1] !== "\\") {
      inQuote = false;
      quoteChar = "";
      current += char;
    } else if (!inQuote && (char === "{" || char === "[")) {
      depth++;
      current += char;
    } else if (!inQuote && (char === "}" || char === "]")) {
      depth--;
      current += char;
    } else if (!inQuote && char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  if (current.trim()) parts.push(current.trim());

  const highlighted = parts.map((part) => highlightYamlValue(part));
  return `<span class="text-fg-40">[</span>${highlighted.join(`<span class="text-fg-40">,</span> `)}<span class="text-fg-40">]</span>`;
}

/**
 * HTML 转义
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
