"use client";

import { cn } from "@/lib/utils";
import { RequirementsBlockEditor } from "./block-editor";

export type RequirementsDocumentProps = {
  projectName: string;
  /** Bump to remount the editor when the whole document is replaced. */
  documentKey: number;
  initialMarkdown: string;
  editable?: boolean;
  onChange: (markdown: string) => void;
  className?: string;
};

/** Notion-style requirements page: title + centered block document. */
export function RequirementsDocument({
  projectName,
  documentKey,
  initialMarkdown,
  editable = true,
  onChange,
  className,
}: RequirementsDocumentProps) {
  return (
    <div
      className={cn(
        "min-h-[calc(100vh-14rem)] rounded-xl border bg-card/80 shadow-sm",
        className,
      )}
    >
      <div className="mx-auto w-full max-w-[760px] px-6 py-10 sm:px-10 sm:py-12">
        <h1 className="mb-8 text-3xl font-semibold tracking-tight text-foreground/90">
          {projectName || "Requirements"}
        </h1>
        <RequirementsBlockEditor
          key={documentKey}
          initialMarkdown={initialMarkdown}
          onChange={onChange}
          editable={editable}
        />
      </div>
    </div>
  );
}
