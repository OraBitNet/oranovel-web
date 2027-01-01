"use client";

import {
  useCallback,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
} from "react";

export interface UseCodeSlotsOptions {
  value: string;
  length: number;
  onChange: (value: string) => void;
  sanitize?: (value: string) => string;
  onComplete?: (value: string) => void;
  locked?: boolean;
}

const keepValue = (value: string) => value;

function selectInput(event: FocusEvent<HTMLInputElement> | MouseEvent<HTMLInputElement>) {
  event.currentTarget.select();
}

export function useCodeSlots({
  value,
  length,
  onChange,
  sanitize = keepValue,
  onComplete,
  locked = false,
}: UseCodeSlotsOptions) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [draft, setDraft] = useState<string[] | null>(null);
  const matches = draft && draft.length === length && draft.join("") === value;
  if (draft && !matches) setDraft(null);
  const values = matches ? draft : Array.from({ length }, (_, index) => value[index] ?? "");

  const focusAt = useCallback(
    (index: number) => {
      inputRefs.current[Math.max(0, Math.min(index, length - 1))]?.focus();
    },
    [length],
  );

  function applyEdit(index: number, clean: string) {
    const next = values.slice();
    const chunk = clean.slice(0, length - index);
    if (!chunk) next[index] = "";
    else next.splice(index, chunk.length, ...chunk.split(""));
    const joined = next.join("");
    setDraft(next.slice(0, joined.length).includes("") ? next : null);
    onChange(joined);
    if (chunk) focusAt(index + chunk.length);
    if (chunk && joined.length === length) onComplete?.(joined);
  }

  function handleChange(index: number, event: ChangeEvent<HTMLInputElement>) {
    if (locked) return;
    const raw = event.currentTarget.value;
    const clean = sanitize(raw);
    if (!raw || clean) applyEdit(index, clean);
  }

  function handlePaste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    if (locked) return;
    const pasted = sanitize(event.clipboardData.getData("text"));
    if (pasted) applyEdit(index, pasted);
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (locked) {
      if (
        event.key.length === 1 ||
        event.key === "ArrowLeft" ||
        event.key === "ArrowRight" ||
        event.key === "Backspace" ||
        event.key === "Delete"
      ) {
        event.preventDefault();
      }
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      focusAt(index + (event.key === "ArrowLeft" ? -1 : 1));
    } else if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      const target = event.key === "Backspace" && !values[index] && index > 0 ? index - 1 : index;
      applyEdit(target, "");
      focusAt(target);
    } else if (event.key.length === 1) {
      event.preventDefault();
      const clean = sanitize(event.key);
      if (clean) applyEdit(index, clean);
    }
  }

  function handleFocus(event: FocusEvent<HTMLInputElement>) {
    selectInput(event);
  }

  return {
    inputRefs,
    values,
    focusAt,
    handleChange,
    handlePaste,
    handleKeyDown,
    handleFocus,
    select: selectInput,
  };
}
