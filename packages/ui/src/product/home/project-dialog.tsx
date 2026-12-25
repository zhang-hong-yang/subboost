"use client";

import * as React from "react";
import { Button } from "@subboost/ui/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@subboost/ui/components/ui/dialog";
import { toast } from "@subboost/ui/components/ui/toaster";
import { useConfigStore } from "@subboost/ui/store/config-store";
import { defaults, exportProject, maxProjectBytes, previewProject, readProject, sectionNames, sections, type Project, type Section } from "./project-file";

const hints: Record<Section, string> = {
  groups: "组顺序、成员、筛选、中转及组监听",
  providers: "自定义规则集、目标组和基础地址",
  rules: "手动规则、预设修改、优先级和锁定",
  base: "端口、模式、健康检查等全局设置",
  dns: "DNS、hosts 和域名解析策略",
  nodes: "当前节点及连接凭据、节点筛选和端口",
  sources: "订阅链接及原始输入，可能含完整节点",
};

function download(text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  link.download = "subboost-project.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function Changes({ changes, warnings }: ReturnType<typeof previewProject>) {
  return (
    <div className="space-y-2 text-xs" aria-live="polite">
      <h3 className="text-sm font-medium">导入差异 · 当前草稿 → 导入后</h3>
      {changes.map(({ key, added, modified, removed }) => (
        <details key={key} className="rounded-lg border border-ink/10 px-3 py-2">
          <summary className="cursor-pointer">
            {sectionNames[key]}
            <span className="ml-3 text-emerald-500">新增 {added.length}</span>
            <span className="ml-2 text-indigo-400">修改 {modified.length}</span>
            <span className="ml-2 text-rose-400">移除 {removed.length}</span>
          </summary>
          {([["新增", added], ["修改", modified], ["移除", removed]] as const).map(([label, rows]) =>
            rows.length > 0 && <p key={label} className="mt-2 break-all leading-5 text-fg-70">
              {label} · {rows.slice(0, 50).join("、")}{rows.length > 50 && "…（仅展示前 50 项）"}
            </p>
          )}
        </details>
      ))}
      {warnings.length > 0 && <p className="break-all leading-5 text-amber-500">
        请核对 {warnings.length} 处引用或重名问题。{warnings.slice(0, 8).join("、")}{warnings.length > 8 && "…"}
      </p>}
    </div>
  );
}

export function ProjectDialog({ close, trigger }: {
  close: () => void;
  trigger: React.RefObject<HTMLButtonElement | null>;
}) {
  const state = useConfigStore();
  const [importing, setImporting] = React.useState(false);
  const [selected, setSelected] = React.useState<Section[]>(defaults);
  const [file, setFile] = React.useState<Project>();
  const [error, setError] = React.useState("");
  const [decisions, setDecisions] = React.useState<Map<string, boolean>>();
  const [search, setSearch] = React.useState("");
  const [limit, setLimit] = React.useState(40);
  const request = React.useRef(0);

  function reset(mode: boolean) {
    request.current++;
    setDecisions(undefined);
    setSearch("");
    setLimit(40);
    setImporting(mode);
    setFile(undefined);
    setError("");
    setSelected(mode ? [] : defaults);
  }
  async function chooseFile(input: File) {
    reset(true);
    const id = request.current;
    try {
      if (input.size > maxProjectBytes) throw new Error("项目文件不能超过 16 MB。");
      const parsed = readProject(await input.text());
      if (id !== request.current) return;
      setFile(parsed);
      setSelected(defaults.filter(key => parsed[key]));
    } catch (e) {
      if (id === request.current) setError((e as Error).message);
    }
  }
  const result = React.useMemo(() => {
    if (!file || !selected.length) return;
    try {
      return { preview: previewProject(state, file, selected, decisions) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [file, selected, state, decisions]);
  const preview = result?.preview;
  const changed = preview?.changes.some(row => row.added.length || row.modified.length || row.removed.length);
  const mergeRows = preview?.choices ?? [];
  const matching = mergeRows.filter(row => (sectionNames[row.section] + row.name).toLowerCase().includes(search.trim().toLowerCase()));
  const sensitive = selected.includes("nodes") || selected.includes("sources");
  const busy = state.isLoading || state.sources.some(source => source.parsing);
  function submit() {
    if (importing) {
      if (!preview || !changed || busy || state !== useConfigStore.getState()) return;
      useConfigStore.setState(preview.patch);
      toast({ title: "已应用到草稿，请核对后再保存订阅", variant: "success" });
    } else {
      try {
        download(exportProject(state, selected));
      } catch (e) {
        setError((e as Error).message);
        return;
      }
    }
    close();
  }
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent
        className="flex flex-col overflow-hidden sm:max-w-2xl"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>配置迁移</DialogTitle>
          <DialogDescription>项目 JSON 可在 SubBoost 中继续编辑。给客户端使用的 YAML 请点「下载 YAML」。</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          {[false, true].map(mode => <Button key={String(mode)} size="sm" variant={mode === importing ? "default" : "outline"}
            aria-pressed={mode === importing} onClick={() => { if (mode !== importing) reset(mode); }}>{mode ? "导入项目" : "导出项目"}</Button>)}
        </div>
        <DialogBody className="space-y-3 overscroll-contain">
          {importing && <label className="block text-sm">选择项目文件
            <input type="file" accept=".json,application/json" className="mt-2 block w-full min-w-0 cursor-pointer rounded-lg border border-dashed border-ink/20 p-3 text-xs file:mr-3 file:cursor-pointer file:text-indigo-400"
              onChange={e => { const next = e.target.files?.[0]; if (next) void chooseFile(next); }} />
          </label>}
          {file && <div role="group" aria-label="导入方式" className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm">导入方式</span>
            <Button size="sm" variant={decisions ? "outline" : "default"} aria-pressed={!decisions}
              onClick={() => { setDecisions(undefined); setSearch(""); setLimit(40); }}>整区替换</Button>
            <Button size="sm" variant={decisions ? "default" : "outline"} aria-pressed={!!decisions}
              onClick={() => setDecisions(decisions ?? new Map())}>逐项合并</Button>
          </div>}
          {(!importing || file) && <div className="grid gap-2 sm:grid-cols-2">
            {sections.filter(key => !file || file[key]).map(key => {
              const checked = selected.includes(key);
              return <label key={key} className="flex cursor-pointer items-start gap-2 rounded-lg border border-ink/10 p-3 has-checked:border-indigo-400/50 has-checked:bg-indigo-500/5">
                <input type="checkbox" aria-label={sectionNames[key]} checked={checked} className="mt-1 size-4 shrink-0 accent-indigo-500"
                  onChange={() => {
                    setError("");
                    setSelected(checked ? selected.filter(k => k !== key) : [...selected, key]);
                  }} />
                <span className="text-sm font-medium">{sectionNames[key]}
                  <span className="mt-1 block text-xs font-normal text-fg-60">{hints[key]}</span>
                </span>
              </label>;
            })}
          </div>}
          <p className="text-xs leading-5 text-fg-65">
            {decisions ? "保留本地组序和规则优先级。勾选的条目使用文件版本，未勾选的保留本地版本。仅本地存在的条目不会删除。" :
              importing ? "仅替换勾选的分区，未勾选的保留。展开差异查看明细，确认前不会修改草稿。" :
              "默认不含节点和订阅源。组内节点名称和来源 ID 会保留，分享前请检查规则和 DNS 地址。"}
            {selected.some(key => key === "dns" || key === "base") && " 基础与 DNS 按字段迁移，注释和格式可能变化。本机密钥、认证和手写监听器不迁移。"}
          </p>
          {sensitive && <p className="text-xs leading-5 text-amber-500">所选内容可能包含明文密钥或订阅链接，请勿公开分享。节点和订阅源分开迁移时请核对来源关联。{importing && !decisions && selected.includes("nodes") && "导入节点会清空节点回收站。"}</p>}
          {(error || result?.error) && <p role="alert" className="break-all text-sm text-rose-400">{error || result?.error}</p>}
          {busy && <p role="status" className="text-xs text-fg-60">请等待订阅源解析完成。</p>}
          {decisions && mergeRows.length > 0 && <div className="space-y-2 rounded-lg border border-ink/10 p-3">
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
              <h3 className="text-sm font-medium">使用文件版本 · {mergeRows.filter(row => row.useFile).length} / {mergeRows.length}</h3>
              <span className="text-amber-500">{mergeRows.filter(row => row.conflict).length} 项冲突，默认保留本地</span>
            </div>
            <input type="search" aria-label="筛选合并条目" placeholder="按分区或名称筛选" value={search}
              className="w-full rounded-md border border-ink/15 bg-ink/5 px-2 py-1.5 text-xs"
              onChange={e => { setSearch(e.target.value); setLimit(40); }} />
            <div className="max-h-56 overflow-y-auto divide-y divide-ink/10 custom-scrollbar">
              {matching.slice(0, limit).map(row => (
                <label key={row.key} className="flex cursor-pointer items-center gap-2 py-2 text-xs">
                  <input type="checkbox" checked={row.useFile} className="size-4 shrink-0 accent-indigo-500"
                    onChange={() => setDecisions(new Map(decisions).set(row.key, !row.useFile))} />
                  <span className={row.conflict ? "shrink-0 text-amber-500" : "shrink-0 text-emerald-500"}>{row.conflict ? "冲突" : "新增"}</span>
                  <span className="min-w-0 flex-1 break-all">{row.name}</span>
                  <span className="shrink-0 text-fg-60">{row.useFile ? "用文件" : row.conflict ? "保留本地" : "跳过"}</span>
                </label>
              ))}
              {!matching.length && <p className="py-2 text-xs text-fg-60">没有匹配的条目</p>}
              {matching.length > limit && <Button variant="ghost" size="sm" onClick={() => setLimit(limit + 40)}>显示更多条目</Button>}
            </div>
          </div>}
          {preview && <Changes {...preview} />}
        </DialogBody>
        <DialogFooter className="flex-row flex-wrap items-center justify-end">
          <span className="mr-auto text-xs text-fg-60">{preview && !changed ? decisions ? "没有待应用的修改" : "与当前配置一致" : `已选 ${selected.length} 个分区`}</span>
          <Button variant="outline" onClick={close}>取消</Button>
          <Button disabled={!selected.length || busy || (importing && !changed)} onClick={submit}>
            {importing ? decisions ? "确认合并并应用" : "确认替换并应用" : "导出 JSON"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
