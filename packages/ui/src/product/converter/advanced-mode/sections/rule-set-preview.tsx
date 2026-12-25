"use client";

import * as React from "react";
import { Eye, Loader2, Search } from "lucide-react";
import type { RuleProvider } from "@subboost/core/types/config";
import { Button } from "@subboost/ui/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@subboost/ui/components/ui/dialog";
import { IconButton } from "@subboost/ui/components/ui/icon-button";
import { Input } from "@subboost/ui/components/ui/input";
import { useProductApiAdapter, type RuleSetPreview } from "@subboost/ui/product/api-adapter";

const PAGE_SIZE = 50;

export function RuleSetPreviewItems({ preview }: { preview: RuleSetPreview }) {
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(0);
  const query = search.trim().toLowerCase();
  const matches = React.useMemo(
    () => query ? preview.items.filter((item) => item.toLowerCase().includes(query)) : preview.items,
    [preview.items, query]
  );
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const start = page * PAGE_SIZE;
  const label = preview.behavior === "domain" ? "域名" : preview.behavior === "ipcidr" ? "IP 范围" : "混合规则";

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-xs text-fg-65">
        <span className="font-mono uppercase text-fg">{preview.format}</span>
        <span>{label}</span>
        <span>{preview.truncated ? `仅预览部分内容（${preview.items.length} 条）` : `共 ${preview.items.length} 条`}</span>
      </div>
      <div className="relative">
        <Search aria-hidden="true" className="absolute left-3 top-3 h-4 w-4 text-fg-50" />
        <Input
          type="search"
          placeholder="在已加载的规则中搜索"
          aria-label="搜索规则集内容"
          className="pl-9 pr-24"
          value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(0); }}
        />
        <span role="status" className="pointer-events-none absolute right-8 top-3 text-xs tabular-nums text-fg-60">
          {query && `${matches.length} 条`}
        </span>
      </div>
      <DialogBody key={page + ":" + query} className="mx-0 overscroll-contain rounded-lg border border-ink/10 bg-shade/20 p-0">
        {matches.length === 0 && <p className="py-8 text-center text-sm text-fg-60">预览中没有匹配的规则</p>}
        {matches.slice(start, start + PAGE_SIZE).map((rule, index) => (
          <div key={start + index} className="flex gap-3 border-b border-ink/5 py-1.5 pr-3 font-mono text-xs leading-5 last:border-0 hover:bg-ink/5">
            <span className="w-12 shrink-0 select-none text-right tabular-nums text-fg-50">{start + index + 1}</span>
            <span className="min-w-0 select-text break-all text-fg">{rule}</span>
          </div>
        ))}
      </DialogBody>
      {pages > 1 && (
        <div className="flex items-center justify-between gap-2 text-xs tabular-nums text-fg-60">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>上一页</Button>
          <span>{page + 1} / {pages}</span>
          <Button size="sm" variant="outline" disabled={page + 1 === pages} onClick={() => setPage(page + 1)}>下一页</Button>
        </div>
      )}
    </>
  );
}

function PreviewContent({ url }: { url: string }) {
  const { rules } = useProductApiAdapter();
  const [data, setData] = React.useState<RuleSetPreview>();
  const [error, setError] = React.useState("");
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => {
      ctrl.abort();
      setError("读取规则集超时，请稍后重试");
    }, 20_000);

    async function load() {
      try {
        if (!rules?.previewRuleSet) throw new Error("当前服务不支持预览规则集");
        const result = await rules.previewRuleSet({ url, signal: ctrl.signal });
        if (!Array.isArray(result.items)) throw new Error("规则集预览数据无效");
        if (!ctrl.signal.aborted) setData(result);
      } catch (cause) {
        if (!ctrl.signal.aborted) setError(cause instanceof Error ? cause.message : "读取规则集失败");
      } finally {
        window.clearTimeout(timer);
      }
    }
    void load();
    return () => { window.clearTimeout(timer); ctrl.abort(); };
  }, [url, rules, attempt]);

  if (data) return <RuleSetPreviewItems preview={data} />;
  if (error) return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-ink/5 p-3 text-sm text-fg-65">
      <p role="alert">{error}</p>
      <Button size="sm" variant="outline" onClick={() => { setError(""); setAttempt(attempt + 1); }}>重试</Button>
    </div>
  );
  return (
    <p role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-fg-65">
      <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />正在读取规则集…
    </p>
  );
}

export function RuleSetPreviewButton({ id, provider, custom }: { id: string; provider?: RuleProvider; custom?: boolean }) {
  const url = provider?.url;
  if (!url || typeof url !== "string") return null;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <IconButton label={`预览规则集 ${id}`} variant="ghost" className="h-7 w-7 shrink-0 rounded-md">
          <Eye aria-hidden="true" />
        </IconButton>
      </DialogTrigger>
      <DialogContent className="flex max-w-2xl flex-col gap-3 overflow-hidden">
        <DialogHeader className="pr-6">
          <DialogTitle>规则集预览</DialogTitle>
          <DialogDescription className="break-all">
            <span className="font-mono">{id}</span>
            {custom && " · 可在「代理组」的「已添加规则集」中编辑"}
          </DialogDescription>
        </DialogHeader>
        <PreviewContent key={url} url={url} />
      </DialogContent>
    </Dialog>
  );
}
