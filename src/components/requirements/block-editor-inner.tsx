"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import { en } from "@blocknote/core/locales";
import "@blocknote/core/fonts/inter.css";
import "@blocknote/shadcn/style.css";
import { cn } from "@/lib/utils";

export type RequirementsBlockEditorProps = {
  /** Initial markdown; remount via `key` when replacing the whole document. */
  initialMarkdown: string;
  onChange: (markdown: string) => void;
  editable?: boolean;
  className?: string;
};

const PLACEHOLDER = "Type '/' for commands…";

export default function RequirementsBlockEditorInner({
  initialMarkdown,
  onChange,
  editable = true,
  className,
}: RequirementsBlockEditorProps) {
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === "dark" ? "dark" : "light";
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const hydratedRef = useRef(false);
  const serializeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const editor = useCreateBlockNote({
    dictionary: {
      ...en,
      placeholders: {
        ...en.placeholders,
        default: PLACEHOLDER,
        emptyDocument: PLACEHOLDER,
      },
    },
  });

  // Seed from markdown once on mount / remount.
  // Defer accepting onChange until after seed so a lossy markdown round-trip
  // does not mark the doc unsaved / trigger autosave.
  useEffect(() => {
    let cancelled = false;
    hydratedRef.current = false;
    const markdown = initialMarkdown || "";
    if (markdown.trim()) {
      const blocks = editor.tryParseMarkdownToBlocks(markdown);
      if (blocks.length > 0) {
        editor.replaceBlocks(editor.document, blocks);
      }
    }
    const readyTimer = window.setTimeout(() => {
      if (!cancelled) hydratedRef.current = true;
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(readyTimer);
    };
    // Parent remounts with a new key when the document must be replaced.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  useEffect(() => {
    return () => {
      if (serializeTimerRef.current) {
        clearTimeout(serializeTimerRef.current);
      }
    };
  }, []);

  return (
    <div
      className={cn(
        "requirements-block-editor w-full min-h-[280px]",
        className,
      )}
    >
      <BlockNoteView
        editor={editor}
        editable={editable}
        theme={theme}
        onChange={() => {
          if (!hydratedRef.current) return;
          if (serializeTimerRef.current) {
            clearTimeout(serializeTimerRef.current);
          }
          // Light debounce so chatty block updates don't thrash the autosave draft.
          serializeTimerRef.current = setTimeout(() => {
            const markdown = editor.blocksToMarkdownLossy(editor.document);
            onChangeRef.current(markdown);
          }, 120);
        }}
      />
    </div>
  );
}
