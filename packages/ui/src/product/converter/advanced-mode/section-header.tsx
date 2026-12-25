"use client";

import type * as React from "react";

export function SectionHeader({
  icon: Icon,
  title,
  badge,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  badge?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 py-1.5">
      <Icon className="h-4 w-4 text-indigo-400" />
      <h3 className="text-sm font-medium text-fg">{title}</h3>
      {badge}
    </div>
  );
}
