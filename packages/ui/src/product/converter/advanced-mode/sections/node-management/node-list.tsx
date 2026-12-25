"use client";

import * as React from "react";
import { Check, ChevronDown, ChevronUp, FileCode2, GripVertical, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import { Badge } from "@subboost/ui/components/ui/badge";
import { IconButton } from "@subboost/ui/components/ui/icon-button";
import { Input } from "@subboost/ui/components/ui/input";
import { ProtocolBadge } from "@subboost/ui/components/ui/protocol-badge";
import { toast } from "@subboost/ui/components/ui/toaster";
import { formatNodeNameFromTemplate } from "@subboost/core/node-name-template";
import { cn } from "@subboost/ui/lib/utils";
import type { useRowDrag } from "@subboost/ui/product/converter/use-row-drag";
import type { ParsedNode } from "@subboost/core/types/node";

type NodeNameParts = {
  baseName: string;
  tag: string;
  template?: string;
  canEditBase: boolean;
};

type DeletedMarkedNode = { originName: string; name: string };

const ORIGIN_NAME_KEY = "_originName";
const NODE_LIST_HEIGHT_CLASS = "min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain custom-scrollbar pr-1";

export function NodeManagementNodeList({
  drag,
  selectedNode,
  selectedRow,
  onSelectNode,
  yamlAvailable,
  onInspect,
  nodes,
  deletedMarkedNodes,
  visibleNodes,
  visibleDeletedMarkedNodes,
  nodeSearchKeyword,
  resolveNodeNameParts,
  editingNodeName,
  setEditingNodeName,
  editNodeValue,
  setEditNodeValue,
  renameNode,
  restoreNodeName,
  listenerPortDrafts,
  setListenerPortDrafts,
  listenerPorts,
  listenerPortErrors,
  setListenerPortErrors,
  commitListenerPort,
  orderDrafts,
  setOrderDrafts,
  nodeIndexByName,
  setNodeOrder,
  moveNode,
  isListenerPortVisible,
  removeNode,
  restoreDeletedNode,
}: {
  drag: ReturnType<typeof useRowDrag>;
  selectedNode?: string;
  selectedRow?: React.Ref<HTMLDivElement>;
  onSelectNode?: (name: string, view?: "yaml") => void;
  yamlAvailable?: boolean;
  onInspect: (name: string, trigger: HTMLButtonElement) => void;
  nodes: ParsedNode[];
  deletedMarkedNodes: DeletedMarkedNode[];
  visibleNodes: ParsedNode[];
  visibleDeletedMarkedNodes: DeletedMarkedNode[];
  nodeSearchKeyword: string;
  resolveNodeNameParts: (node: ParsedNode) => NodeNameParts;
  editingNodeName: string | null;
  setEditingNodeName: (name: string | null) => void;
  editNodeValue: string;
  setEditNodeValue: (value: string) => void;
  renameNode: (oldName: string, newName: string) => void;
  restoreNodeName: (name: string) => void;
  listenerPortDrafts: Record<string, string>;
  setListenerPortDrafts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  listenerPorts: Record<string, number>;
  listenerPortErrors: Record<string, string>;
  setListenerPortErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  commitListenerPort: (nodeName: string) => void;
  orderDrafts: Record<string, string>;
  setOrderDrafts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  nodeIndexByName: Map<string, number>;
  setNodeOrder: (nodeName: string, order: number) => void;
  moveNode: (nodeName: string, direction: "up" | "down") => void;
  isListenerPortVisible: boolean;
  removeNode: (nodeName: string) => void;
  restoreDeletedNode: (originName: string) => void;
}) {
  return (
    <>
          {nodes.length === 0 && deletedMarkedNodes.length === 0 ? (
            <div className="text-xs text-fg-40 py-4 text-center">请先在「导入」中添加节点</div>
          ) : nodeSearchKeyword.trim() && visibleNodes.length === 0 && visibleDeletedMarkedNodes.length === 0 ? (
            <div className="text-xs text-fg-40 py-4 text-center">未找到匹配节点</div>
          ) : (
            <div className={NODE_LIST_HEIGHT_CLASS}>
              {nodeSearchKeyword.trim() && visibleNodes.length > 0 && (
                <p className="pb-1 text-[11px] text-fg-50">拖动和箭头只调整搜索结果，序号按全部有效节点计算。</p>
              )}
              {visibleNodes.map((node, index) => {
                const parts = resolveNodeNameParts(node);
                const primaryTag = parts.canEditBase ? parts.tag : "";
                const record = node as unknown as Record<string, unknown>;
                const originName = typeof record[ORIGIN_NAME_KEY] === "string" && String(record[ORIGIN_NAME_KEY]).trim()
                  ? String(record[ORIGIN_NAME_KEY]).trim()
                  : "";
                const isRenamed = originName && originName !== parts.baseName;
                const finishOrderEdit = (commit: boolean) => {
                  if (!Object.hasOwn(orderDrafts, node.name)) return;
                  const draft = orderDrafts[node.name].trim();
                  if (commit && /^\d+$/.test(draft)) setNodeOrder(node.name, Number(draft));
                  setOrderDrafts((prev) => {
                    const { [node.name]: _removed, ...rest } = prev;
                    return rest;
                  });
                };

                const commitRename = () => {
                  const base = editNodeValue.trim();
                  if (!base) return;

                  if (parts.tag && !parts.canEditBase) {
                    toast({
                      title: "无法重命名该节点",
                      description:
                        "当前节点命名模板无法解析 {name}；请在导入源高级编辑中调整模板并重新导入后再重命名",
                      variant: "warning",
                    });
                    return;
                  }

                  const nextName = parts.tag
                    ? formatNodeNameFromTemplate({ originName: base, tag: parts.tag, template: parts.template })
                    : base;
                  renameNode(node.name, nextName);
                };

                return (
                  <div
                    key={node.name}
                    {...drag.rowProps(node.name)}
                    ref={selectedNode === node.name ? selectedRow : undefined}
                    aria-current={selectedNode === node.name || undefined}
                    onClickCapture={(event) => {
                      if (!(event.target as Element).closest("button, input")) onSelectNode?.(node.name);
                    }}
                    className="group flex flex-wrap items-center justify-end gap-1 rounded-md bg-ink/5 px-1 py-1.5 text-xs hover:bg-ink/10 focus-within:bg-indigo-500/10 aria-[current=true]:bg-indigo-500/10 aria-[current=true]:ring-1 aria-[current=true]:ring-inset aria-[current=true]:ring-indigo-400 data-[dragging=true]:opacity-50 data-[drop-target=true]:bg-indigo-500/15 data-[drop-target=true]:ring-2 data-[drop-target=true]:ring-inset data-[drop-target=true]:ring-indigo-400 @md:gap-2 @md:px-2"
                  >
                    {editingNodeName === node.name ? (
                      <>
                        <ProtocolBadge type={node.type} />
                        {primaryTag && (
                          <span
                            className="max-w-20 truncate px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-200 text-[10px] border border-indigo-500/20"
                            title={`导入源 tag：${primaryTag}（不可在节点管理修改）`}
                          >
                            {primaryTag}
                          </span>
                        )}
                        <Input
                          value={editNodeValue}
                          onChange={(e) => setEditNodeValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              commitRename();
                              setEditingNodeName(null);
                            } else if (e.key === "Escape") {
                              setEditingNodeName(null);
                            }
                          }}
                          className="min-w-0 flex-1 h-6 text-xs bg-ink/10"
                          autoFocus
                        />
                        <IconButton
                          label="保存节点名称"
                          variant="ghost"
                          onClick={() => {
                            commitRename();
                            setEditingNodeName(null);
                          }}
                          className="h-6 w-6 p-1 text-green-400 hover:text-green-300"
                        >
                          <Check className="h-3 w-3" />
                        </IconButton>
                        <IconButton
                          label="取消重命名"
                          variant="ghost"
                          onClick={() => setEditingNodeName(null)}
                          className="h-6 w-6 p-1 text-fg-30 hover:text-fg-50"
                        >
                          <X className="h-3 w-3" />
                        </IconButton>
                      </>
                    ) : (
                      <>
                        <div className={cn(
                          "flex min-w-0 basis-full items-center gap-1 @md:gap-2",
                          isListenerPortVisible ? "@xl:flex-1" : "@sm:flex-1"
                        )}>
                          <IconButton
                            {...drag.handleProps(node.name)}
                            disabled={visibleNodes.length < 2}
                            draggable={visibleNodes.length > 1}
                            label={`调整节点顺序 ${node.name}`}
                            title="拖动排序，也可用上下方向键"
                            variant="ghost"
                            onKeyDown={(event) => {
                              if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                              event.preventDefault();
                              moveNode(node.name, event.key === "ArrowUp" ? "up" : "down");
                            }}
                            className="h-6 w-5 shrink-0 cursor-grab rounded text-fg-40 group-hover:text-fg-70 active:cursor-grabbing"
                          >
                            <GripVertical aria-hidden="true" />
                          </IconButton>
                          {onSelectNode ? (
                            <button
                              type="button"
                              className="shrink-0 cursor-pointer rounded hover:ring-1 hover:ring-indigo-400"
                              aria-label={`定位节点预览 ${node.name}`}
                              aria-pressed={selectedNode === node.name}
                              title="在预览中定位该节点"
                              onClick={() => onSelectNode(node.name)}
                            >
                              <ProtocolBadge type={node.type} />
                            </button>
                          ) : <ProtocolBadge type={node.type} />}
                          <span className="flex-1 min-w-0 flex items-center gap-1">
                            {primaryTag && (
                              <span
                                className="max-w-[40%] truncate px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-200 text-[10px] border border-indigo-500/20"
                                title={`导入源 tag：${primaryTag}（不可在节点管理修改）`}
                              >
                                {primaryTag}
                              </span>
                            )}
                            <button
                              type="button"
                              className="min-w-0 truncate text-left text-fg underline decoration-dotted decoration-ink/30 underline-offset-4 hover:decoration-current focus-visible:ring-2 focus-visible:ring-focus-ring"
                              aria-haspopup="dialog"
                              aria-label={`查看节点详情 ${node.name}`}
                              title={`查看节点详情 · ${node.name}`}
                              onClick={(event) => onInspect(node.name, event.currentTarget)}
                            >
                              {parts.canEditBase ? parts.baseName : node.name}
                            </button>
                            {isRenamed && (
                              <IconButton
                                label={`恢复原名: ${originName}`}
                                variant="ghost"
                                onClick={() => restoreNodeName(node.name)}
                                className="h-5 w-5 p-0.5 text-fg-30 transition-colors hover:text-amber-400"
                              >
                                <RotateCcw className="h-2.5 w-2.5" />
                              </IconButton>
                            )}
                          </span>
                        </div>
                        {isListenerPortVisible && (
                          <>
                            <span className="hidden text-[10px] text-fg-40 whitespace-nowrap @lg:inline">监听端口:</span>
                            <Input
                              aria-label={`${node.name} 监听端口`}
                              value={
                                Object.prototype.hasOwnProperty.call(listenerPortDrafts, node.name)
                                  ? listenerPortDrafts[node.name]
                                  : typeof listenerPorts[node.name] === "number"
                                    ? String(listenerPorts[node.name])
                                    : ""
                              }
                              onChange={(e) => {
                                const v = e.target.value;
                                setListenerPortDrafts((prev) => ({ ...prev, [node.name]: v }));
                                setListenerPortErrors((prev) => {
                                  if (!Object.prototype.hasOwnProperty.call(prev, node.name)) return prev;
                                  const { [node.name]: _removed, ...rest } = prev;
                                  return rest;
                                });
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitListenerPort(node.name);
                                if (e.key === "Escape") {
                                  setListenerPortDrafts((prev) => {
                                    if (!Object.prototype.hasOwnProperty.call(prev, node.name)) return prev;
                                    const { [node.name]: _removed, ...rest } = prev;
                                    return rest;
                                  });
                                  setListenerPortErrors((prev) => {
                                    if (!Object.prototype.hasOwnProperty.call(prev, node.name)) return prev;
                                    const { [node.name]: _removed, ...rest } = prev;
                                    return rest;
                                  });
                                }
                              }}
                              onBlur={() => commitListenerPort(node.name)}
                              inputMode="numeric"
                              placeholder="-"
                              title={listenerPortErrors[node.name] || "为该节点生成 listeners（mixed）本地监听端口"}
                              className={cn(
                                "h-6 w-16 md:w-[4.5rem] text-[10px] bg-ink/10 border-ink/10 text-center",
                                listenerPortErrors[node.name] && "border-red-500/30 focus:border-red-500/50"
                              )}
                            />
                          </>
                        )}
                        <span className="hidden text-[10px] text-fg-40 whitespace-nowrap @md:inline">顺序:</span>
                        <div className="flex items-center gap-0.5">
                          <Input
                            aria-label={`${node.name} 节点序号`}
                            value={
                              Object.prototype.hasOwnProperty.call(orderDrafts, node.name)
                                ? orderDrafts[node.name]
                                : String((nodeIndexByName.get(node.name) ?? 0) + 1)
                            }
                            onChange={(e) => {
                              const value = e.target.value;
                              setOrderDrafts((prev) => ({ ...prev, [node.name]: value }));
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === "Escape") finishOrderEdit(e.key === "Enter");
                            }}
                            onBlur={() => finishOrderEdit(true)}
                            inputMode="numeric"
                            title={`输入节点序号（1–${nodes.length}），回车确认`}
                            className="h-7 w-12 rounded-md text-xs tabular-nums bg-ink/10 border-ink/10 text-center px-1"
                          />
                          <div className="flex flex-col">
                            <IconButton
                              label="上移节点"
                              variant="ghost"
                              onClick={() => moveNode(node.name, "up")}
                              disabled={index === 0}
                              className="h-3 w-4 flex items-center justify-center text-fg-30 hover:text-indigo-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                            >
                              <ChevronUp className="h-2.5 w-2.5" />
                            </IconButton>
                            <IconButton
                              label="下移节点"
                              variant="ghost"
                              onClick={() => moveNode(node.name, "down")}
                              disabled={index === visibleNodes.length - 1}
                              className="h-3 w-4 flex items-center justify-center text-fg-30 hover:text-indigo-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                            >
                              <ChevronDown className="h-2.5 w-2.5" />
                            </IconButton>
                          </div>
                        </div>
                        {onSelectNode && (
                          <IconButton
                            label={`查看节点 YAML ${node.name}`}
                            title={yamlAvailable ? "查看节点 YAML" : "需要有效的 YAML 预览"}
                            variant="ghost"
                            disabled={!yamlAvailable}
                            onClick={() => onSelectNode(node.name, "yaml")}
                            className="h-7 w-7 gap-1 rounded-md text-[11px] text-fg-65 hover:text-indigo-400 @xl:w-auto @xl:px-1.5"
                          >
                            <FileCode2 />
                            <span className="hidden @xl:inline">YAML</span>
                          </IconButton>
                        )}
                        <IconButton
                          label="重命名节点"
                          variant="ghost"
                          onClick={() => {
                            if (parts.tag && !parts.canEditBase) {
                              toast({
                                title: "无法重命名该节点",
                                description:
                                  "当前节点命名模板无法解析 {name}；请在导入源高级编辑中调整模板并重新导入后再重命名",
                                variant: "warning",
                              });
                              return;
                            }
                            setEditingNodeName(node.name);
                            setEditNodeValue(parts.baseName);
                          }}
                          className="h-6 w-6 p-1 text-fg-50 hover:text-indigo-400 transition-colors"
                        >
                          <Pencil className="h-3 w-3" />
                        </IconButton>
                        <IconButton
                          label="删除节点"
                          variant="ghost"
                          onClick={() => removeNode(node.name)}
                          className="h-6 w-6 p-1 text-fg-50 hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="h-3 w-3" />
                        </IconButton>
                      </>
                    )}
                  </div>
                );
              })}

              {visibleDeletedMarkedNodes.length > 0 && (
                <div
                  className={cn(
                    "pt-2 mt-2 border-t border-ink/10",
                    visibleNodes.length === 0 && "pt-0 mt-0 border-t-0"
                  )}
                >
                  <div className="text-[10px] text-fg-40 mb-1">
                    已删除节点（不会生成到配置；点击“恢复”可立即恢复；若缺少来源信息可能需要重新导入）
                  </div>
                  <div className="space-y-1">
                    {visibleDeletedMarkedNodes.map(({ originName, name }) => (
                      <div
                        key={`deleted:${originName}`}
                        className="flex items-center gap-2 text-xs bg-red-500/10 border border-red-500/20 rounded px-2 py-1.5"
                      >
                        <span className="text-red-400 text-[10px] w-4">DEL</span>
                        <div className="flex-1 min-w-0">
                          <div className="text-fg-50 line-through truncate" title={name}>
                            {name}
                          </div>
                          {originName !== name && (
                            <div className="text-[10px] text-fg-30 truncate" title={`源名: ${originName}`}>
                              源名: {originName}
                            </div>
                          )}
                        </div>
                        <Badge
                          variant="outline"
                          className="h-5 px-2 text-[10px] font-medium border-red-500/50 bg-red-500/10 text-red-300"
                        >
                          已删除
                        </Badge>
                        <IconButton
                          label={`恢复节点 ${originName}`}
                          variant="ghost"
                          onClick={() => restoreDeletedNode(originName)}
                          className="h-6 w-6 p-1 text-fg-30 hover:text-fg-60"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </IconButton>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
    </>
  );
}
