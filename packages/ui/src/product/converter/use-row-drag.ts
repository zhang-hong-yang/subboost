"use client";

import { useState, type DragEvent } from "react";

/** Only a handle can start a move. Disregard drags from other lists and external text. */
export function useRowDrag(onMove: (from: string, to: string) => void) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const reset = () => {
    setDraggingId(null);
    setOverId(null);
  };
  const handleProps = (id: string) => ({
    draggable: true,
    onDragStart(event: DragEvent) {
      event.stopPropagation();
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("application/x-subboost-row", "move");
      setDraggingId(id);
    },
    onDragEnd: reset,
  });
  const rowProps = (id: string) => ({
    "data-dragging": draggingId === id || undefined,
    "data-drop-target": overId === id || undefined,
    onDragOver(event: DragEvent) {
      if (draggingId === null) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = "move";
      setOverId(draggingId === id ? null : id);
    },
    onDrop(event: DragEvent) {
      if (draggingId === null) return;
      event.preventDefault();
      event.stopPropagation();
      reset();
      if (draggingId !== id) onMove(draggingId, id);
    },
  });
  return { handleProps, rowProps, draggingId, overId };
}
