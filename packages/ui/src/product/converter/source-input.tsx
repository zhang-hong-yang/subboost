"use client";

import { Maximize2 } from "lucide-react";
import { IconButton } from "@subboost/ui/components/ui/icon-button";
import { Input } from "@subboost/ui/components/ui/input";
import { Textarea } from "@subboost/ui/components/ui/textarea";
import type { SubscriptionSource } from "@subboost/ui/store/config-store";

export function ExpandSourceButton({ source, onOpen }: {
  source: SubscriptionSource;
  onOpen: (id: string) => void;
}) {
  const label = source.type === "url" ? "高级编辑" : "展开编辑";
  return (
    <IconButton
      label={label}
      aria-haspopup="dialog"
      variant="ghost"
      onClick={() => onOpen(source.id)}
      className="h-7 w-auto gap-1 rounded-md px-1.5 text-xs text-fg-65 hover:bg-indigo-500/10 hover:text-indigo-400 [&_svg]:size-3.5"
    >
      <Maximize2 aria-hidden="true" />
      {label}
    </IconButton>
  );
}

export function SourceInput({ source, label, placeholder, onUpdate }: {
  source: SubscriptionSource;
  label: string;
  placeholder: string;
  onUpdate: (id: string, value: string) => void;
}) {
  const props = {
    "aria-label": label,
    placeholder,
    spellCheck: false,
    value: source.content,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onUpdate(source.id, event.target.value),
  };
  return source.type === "url" ? (
    <Input {...props} className="h-9 text-xs" />
  ) : (
    <Textarea
      {...props}
      rows={7}
      className="field-sizing-content min-h-32 max-h-[min(36dvh,20rem)] resize-y overscroll-contain font-mono text-xs leading-5 transition-colors custom-scrollbar"
    />
  );
}
