"use client";

import dynamic from "next/dynamic";
import type { RequirementsBlockEditorProps } from "./block-editor-inner";

export type { RequirementsBlockEditorProps };

/** Client-only BlockNote surface (ProseMirror needs `window`). */
export const RequirementsBlockEditor = dynamic(
  () => import("./block-editor-inner"),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[280px] w-full animate-pulse rounded-md bg-muted/40" />
    ),
  },
);
