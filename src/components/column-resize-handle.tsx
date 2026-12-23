"use client";

import {
  useCallback,
  useRef,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { cn } from "@/lib/utils";
import {
  clampColumnWidth,
  type ColumnWidthMap,
} from "@/lib/resizable-table-columns";

type ColumnResizeHandleProps = {
  columnId: string;
  widths: ColumnWidthMap;
  onResize: (columnId: string, nextWidth: number) => void;
  onReset: (columnId: string) => void;
  titleColumnId?: string;
  className?: string;
};

/**
 * Excel-style column resize grip. Hidden below sm (640px).
 * Uses pointer events + setPointerCapture (mouse / touch / pen).
 */
export function ColumnResizeHandle({
  columnId,
  widths,
  onResize,
  onReset,
  titleColumnId = "title",
  className,
}: ColumnResizeHandleProps) {
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startWidth: number;
  } | null>(null);

  const resolveStartWidth = useCallback(
    (handleEl: HTMLElement) => {
      const current = widths[columnId];
      if (typeof current === "number") return current;
      const th = handleEl.closest("th");
      if (th) return Math.round(th.getBoundingClientRect().width);
      return 200;
    },
    [columnId, widths],
  );

  const endDrag = useCallback((el: HTMLElement, pointerId: number) => {
    if (dragRef.current?.pointerId === pointerId) {
      dragRef.current = null;
      try {
        el.releasePointerCapture(pointerId);
      } catch {
        // Already released.
      }
      document.body.style.removeProperty("user-select");
      document.body.style.removeProperty("cursor");
    }
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    event.preventDefault();
    event.stopPropagation();

    const el = event.currentTarget;
    const startWidth = resolveStartWidth(el);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth,
    };
    el.setPointerCapture(event.pointerId);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();

    const delta = event.clientX - drag.startX;
    const next = clampColumnWidth(
      columnId,
      drag.startWidth + delta,
      titleColumnId,
    );
    onResize(columnId, next);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    endDrag(event.currentTarget, event.pointerId);
  };

  const onDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onReset(columnId);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${columnId} column`}
      draggable={false}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onDoubleClick}
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      className={cn(
        "absolute top-0 right-0 z-10 hidden h-full w-1.5 cursor-col-resize touch-none sm:block",
        "hover:bg-primary/30 active:bg-primary/50",
        className,
      )}
    />
  );
}
