"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconUpload } from "@/components/app/config/kit";

// The full-page file drop (owner: the same as Settings › General's workspace icon): dragging files
// ANYWHERE over the page shows a full-window drop target; dropping anywhere hands the files over.
// Only drags that carry files count; Esc hides it. (Settings › General has the same overlay inline.)

/** `onDrop` gets every dropped file. `enabled` false: the page ignores drops (the browser too). */
export function useWindowFileDrop(onDrop: (files: File[]) => void, enabled = true) {
  const [dropping, setDropping] = useState(false);
  const latest = useRef(onDrop);
  useEffect(() => {
    latest.current = onDrop;
  });
  useEffect(() => {
    if (!enabled) return;
    const hasFiles = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes("Files"));
    let depth = 0;
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth += 1;
      setDropping(true);
    };
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); // allow the drop (else the browser opens the file)
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0 || e.relatedTarget === null) {
        depth = 0;
        setDropping(false);
      }
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDropping(false);
      const files = [...(e.dataTransfer?.files ?? [])];
      if (files.length) latest.current(files);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        depth = 0;
        setDropping(false);
      }
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("keydown", esc);
    };
  }, [enabled]);
  return dropping;
}

/** The overlay (on <body>, above the menu too): the whole window is the drop target. */
export function FileDropOverlay({ show, title, sub }: { show: boolean; title: string; sub: string }) {
  if (!show || typeof document === "undefined") return null;
  return createPortal(
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[200] bg-background/75 p-4 backdrop-blur-[calc(var(--aw-px)*2)] md:p-6">
      <div className="flex size-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-primary bg-primary-soft text-center">
        <span className="grid size-14 place-items-center rounded-2xl bg-background text-primary shadow-sm">
          <IconUpload className="size-7" />
        </span>
        <p className="text-base font-semibold">{title}</p>
        <p className="text-xs text-muted-foreground">{sub}</p>
      </div>
    </div>,
    document.body
  );
}
