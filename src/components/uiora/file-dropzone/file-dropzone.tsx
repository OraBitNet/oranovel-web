"use client";

import { forwardRef, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { ChangeEvent, DragEvent as ReactDragEvent, KeyboardEvent as ReactKeyboardEvent } from "react";
import { AnimatePresence, animate, motion, useIsPresent, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import type { HTMLMotionProps, TargetAndTransition, Transition } from "motion/react";
import { ArrowUp, CircleAlert, File as FileIcon, FileArchive, FileImage, FilePlay, FileText, RotateCw, X } from "lucide-react";
import { cx } from "../lib/cx";
import { motionTokens } from "../lib/motion-tokens";
import styles from "./file-dropzone.module.css";

export type FileDropzoneStatus = "uploading" | "uploaded" | "failed";

export type FileDropzoneItem = {
  id: string;
  name: string;
  size: number;
  status?: FileDropzoneStatus;
  progress?: number;
  error?: string;
  retryable?: boolean;
  file?: File;
  preview?: string;
};

export type FileDropzoneUploadOptions = {
  onProgress: (percent: number) => void;
  signal: AbortSignal;
};

export type FileDropzoneUpload = (item: FileDropzoneItem, options: FileDropzoneUploadOptions) => Promise<void>;

export type FileDropzoneProps = {
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
  onFilesChange?: (files: File[]) => void;
  label?: string;
  description?: string;
  defaultItems?: FileDropzoneItem[];
  onUpload?: FileDropzoneUpload;
  maxSize?: number;
  listPlacement?: "below" | "inside";
  note?: string;
  dropLabel?: string;
  compactAt?: number;
  className?: string;
};

const MB = 1024 * 1024;
const enter: Transition = { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] };
const exitFast: Transition = { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] };
const instant: Transition = { duration: 0 };
const fade: Transition = { duration: motionTokens.duration.instant };
const collapse: Transition = { ...motionTokens.spring.smooth };
const textIn: TargetAndTransition = { opacity: 0, y: "0.3em", filter: `blur(${motionTokens.blur.soft}px)` };
const textOut: TargetAndTransition = { opacity: 0, y: "-0.3em", filter: `blur(${motionTokens.blur.subtle}px)`, transition: exitFast };
const shown: TargetAndTransition = { opacity: 1, y: "0em", filter: "blur(0px)" };
const clamp = (value: number) => Math.min(Math.max(value, 0), 100);

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / MB;
  return `${mb >= 10 ? Math.round(mb) : Number(mb.toFixed(1))} MB`;
}

function TypeIcon({ name }: { name: string }) {
  const props = { size: 20, strokeWidth: 1.75, "aria-hidden": true } as const;
  const extension = name.toLowerCase().split(".").pop() ?? "";
  if (["png", "jpg", "jpeg", "gif", "webp", "svg", "avif", "heic"].includes(extension)) return <FileImage {...props} />;
  if (["mov", "mp4", "webm", "m4v", "avi"].includes(extension)) return <FilePlay {...props} />;
  if (["zip", "gz", "tar", "rar", "7z"].includes(extension)) return <FileArchive {...props} />;
  if (["pdf", "md", "txt", "doc", "docx", "rtf"].includes(extension)) return <FileText {...props} />;
  return <FileIcon {...props} />;
}

/** Outgoing copies are hidden from assistive tech while they leave, so only the current text is read. */
function Swap(props: HTMLMotionProps<"span">) {
  const present = useIsPresent();
  return <motion.span {...props} aria-hidden={present ? props["aria-hidden"] : true} />;
}

/** The new text rises into place and unblurs while the old one lifts away, in the same slot. */
function TextSwap({ text, className, reduce }: { text: string; className?: string; reduce: boolean }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <Swap
        key={text}
        className={className}
        initial={reduce ? { opacity: 0 } : textIn}
        animate={shown}
        exit={reduce ? { opacity: 0, transition: fade } : textOut}
        transition={reduce ? fade : enter}
      >
        {text}
      </Swap>
    </AnimatePresence>
  );
}

/** Changed words rise in and unblur while unchanged words hold still. Assistive tech reads the plain copy. */
function MotionText({ text }: { text: string }) {
  const reduced = useReducedMotion();
  const words = text.split(" ");
  return (
    <>
      <span className={styles.srOnly}>{text}</span>
      <span className={styles.words} aria-hidden="true">
        <AnimatePresence initial={false} mode="popLayout">
          {words.map((word, index) => (
            <motion.span
              key={`${index}:${word}`}
              className={styles.word}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: "0.35em", filter: `blur(${motionTokens.blur.soft}px)` }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: "-0.35em", filter: `blur(${motionTokens.blur.subtle}px)`, transition: exitFast }}
              transition={reduced ? { duration: motionTokens.duration.instant } : { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }}
            >
              {index < words.length - 1 ? `${word} ` : word}
            </motion.span>
          ))}
        </AnimatePresence>
      </span>
    </>
  );
}

/** The error row opens on a spring and follows the measured copy, so a longer message that wraps opens its next line instead of snapping. */
function ErrorRow({ text }: { text: string }) {
  const reduced = useReducedMotion();
  const copyRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  useEffect(() => {
    const node = copyRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setHeight(entry.borderBoxSize?.[0]?.blockSize ?? node.offsetHeight);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <motion.div
      className={styles.messageSlot}
      initial={{ height: 0, opacity: 0 }}
      animate={{ height, opacity: 1 }}
      exit={{ height: 0, opacity: 0, transition: reduced ? { duration: 0 } : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.instant } } }}
      transition={reduced ? { duration: 0 } : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast } }}
    >
      <motion.div
        ref={copyRef}
        className={styles.error}
        role="alert"
        initial={reduced ? false : { y: "0.35em", filter: `blur(${motionTokens.blur.subtle}px)` }}
        animate={{ y: 0, filter: "blur(0px)" }}
        transition={{ duration: reduced ? 0 : motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }}
      >
        <CircleAlert className={styles.errorIcon} size={14} strokeWidth={2.25} aria-hidden="true" />
        <span className={styles.errorCopy}><MotionText text={text} /></span>
      </motion.div>
    </motion.div>
  );
}

/** The circle closes, then the tick draws through it. */
function DrawnCheck({ reduce }: { reduce: boolean }) {
  return (
    <svg className={styles.stateIcon} width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <motion.path d="M12 2.5a9.5 9.5 0 1 1 0 19a9.5 9.5 0 1 1 0-19" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }} />
      <motion.path d="m8.2 12.4 2.6 2.6 5-5.2" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ ...enter, delay: 0.16 }} />
    </svg>
  );
}

function Thumb({ item }: { item: FileDropzoneItem }) {
  const [broken, setBroken] = useState(false);
  if (!item.preview || broken) return <span className={styles.fileIcon}><TypeIcon name={item.name} /></span>;
  return <span className={styles.thumb}><img src={item.preview} alt="" width={40} height={40} decoding="async" onError={() => setBroken(true)} /></span>;
}

const subscribe = () => () => {};
function useReducedFlag() {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return Boolean(useReducedMotion()) && hydrated;
}

type RowProps = {
  item: FileDropzoneItem;
  reduce: boolean;
  delay: number;
  fresh: boolean;
  canRetry: boolean;
  onRemove: () => void;
  onRetry: () => void;
  removeRef: (node: HTMLButtonElement | null) => void;
};

function FileRow({ item, reduce, delay, fresh, canRetry, onRemove, onRetry, removeRef }: RowProps) {
  const status = item.status;
  const progress = useMotionValue(status === "uploaded" ? 100 : item.progress ?? 0);
  const x = useTransform(progress, (value) => `${clamp(value) - 100}%`);
  const percent = useTransform(progress, (value) => `${Math.round(clamp(value))}%`);
  const target = status === "uploaded" ? 100 : item.progress ?? 0;
  useEffect(() => {
    if (status !== "uploading" && status !== "uploaded") return;
    if (reduce) {
      progress.jump(target);
      return;
    }
    const controls = animate(progress, target, { ...motionTokens.spring.smooth });
    return () => controls.stop();
  }, [status, target, progress, reduce]);
  const failed = status === "failed";
  const retry = failed && canRetry && item.retryable !== false;
  return (
    <motion.li
      className={styles.item}
      initial={reduce ? { opacity: 0 } : { height: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={reduce ? { opacity: 0, transition: fade } : { height: 0, opacity: 0, transition: { height: collapse, opacity: { ...exitFast, delay: 0.04 } } }}
      transition={reduce ? fade : { height: { ...motionTokens.spring.smooth, delay }, opacity: fade }}
    >
      <motion.div
        className={cx(styles.row, failed && styles.isFailed)}
        data-row={item.id}
        initial={reduce || fresh ? false : { opacity: 0, y: -22, scale: 0.94, filter: `blur(${motionTokens.blur.soft}px)` }}
        animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
        exit={reduce ? undefined : { scale: 0.97, filter: `blur(${motionTokens.blur.subtle}px)`, transition: exitFast }}
        transition={reduce ? instant : { y: { ...motionTokens.spring.smooth, delay }, scale: { ...motionTokens.spring.smooth, delay }, opacity: { ...enter, delay }, filter: { ...enter, delay } }}
      >
        <Thumb item={item} />
        <span className={styles.copy}>
          <span className={styles.name} title={item.name}>{item.name}</span>
          <span className={styles.meta}>
            <span>{formatFileSize(item.size)}</span>
            {status ? (
              <>
                <span className={styles.dot} aria-hidden="true">·</span>
                <span className={styles.phase}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <Swap
                      key={status}
                      className={cx(styles.state, status === "uploaded" && styles.uploaded, failed && styles.failed)}
                      initial={reduce ? { opacity: 0 } : textIn}
                      animate={shown}
                      exit={reduce ? { opacity: 0, transition: fade } : textOut}
                      transition={reduce ? fade : enter}
                    >
                      {status === "uploading" ? (
                        <span>Uploading <motion.span className={styles.percent}>{percent}</motion.span></span>
                      ) : status === "uploaded" ? (
                        <><DrawnCheck reduce={reduce} /><span>Uploaded</span></>
                      ) : (
                        <><CircleAlert className={styles.stateIcon} size={14} strokeWidth={2.25} aria-hidden="true" /><span className={styles.reason} title={item.error}><span className={styles.srOnly}>Failed: </span>{item.error || "Upload failed"}</span></>
                      )}
                    </Swap>
                  </AnimatePresence>
                </span>
              </>
            ) : null}
          </span>
          <AnimatePresence initial={false}>
            {status === "uploading" ? (
              <motion.span
                key="bar"
                className={styles.barFrame}
                initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={reduce ? { opacity: 0, transition: fade } : { height: 0, opacity: 0, transition: { height: { ...collapse, delay: 0.22 }, opacity: { ...exitFast, delay: 0.16 } } }}
                transition={reduce ? fade : { height: motionTokens.spring.smooth, opacity: enter }}
              >
                <span className={styles.bar} role="progressbar" aria-label={`Uploading ${item.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(clamp(target))}>
                  <motion.span className={styles.barFill} style={{ x }} />
                </span>
              </motion.span>
            ) : null}
          </AnimatePresence>
        </span>
        <span className={styles.actions}>
          <AnimatePresence initial={false}>
            {retry ? (
              <motion.span
                key="retry"
                className={styles.retrySlot}
                initial={reduce ? { opacity: 0 } : { width: 0, opacity: 0 }}
                animate={{ width: "auto", opacity: 1 }}
                exit={reduce ? { opacity: 0, transition: fade } : { width: 0, opacity: 0, transition: { width: collapse, opacity: { duration: motionTokens.duration.instant } } }}
                transition={reduce ? fade : { width: motionTokens.spring.smooth, opacity: enter }}
              >
                <motion.span className={styles.retryInner} initial={reduce ? false : { scale: 0.8, filter: `blur(${motionTokens.blur.subtle}px)` }} animate={{ scale: 1, filter: "blur(0px)" }} transition={reduce ? instant : motionTokens.spring.snappy}>
                  <button type="button" className={styles.retry} onClick={onRetry} aria-label={`Retry ${item.name}`} title="Retry">
                    <RotateCw size={14} strokeWidth={2} aria-hidden="true" />
                    <span className={styles.retryLabel}>Retry</span>
                  </button>
                </motion.span>
              </motion.span>
            ) : null}
          </AnimatePresence>
          <button ref={removeRef} type="button" className={styles.remove} onClick={onRemove} aria-label={`Remove ${item.name}`} title="Remove">
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </span>
      </motion.div>
    </motion.li>
  );
}

let fileSeed = 0;

export const FileDropzone = forwardRef<HTMLDivElement, FileDropzoneProps>(function FileDropzone(
  {
    accept,
    multiple = true,
    maxFiles = 5,
    onFilesChange,
    label = "Add files",
    description = "Drag files here, or choose from your device",
    defaultItems,
    onUpload,
    maxSize,
    listPlacement = "below",
    note,
    dropLabel,
    compactAt,
    className,
  },
  ref,
) {
  const reduce = useReducedFlag();
  const uid = useId().replace(/[^a-zA-Z0-9-]/g, "");
  const descriptionId = `${uid}-description`;
  const noteId = `${uid}-note`;
  const wrapperRef = useRef<HTMLDivElement>(null);
  const zoneRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const removeRefs = useRef(new Map<string, HTMLButtonElement>());
  const controllers = useRef(new Map<string, AbortController>());
  const previews = useRef(new Set<string>());
  const freshIds = useRef(new Set<string>());
  const dragDepth = useRef(0);
  const hovered = useRef(false);
  const [items, setItems] = useState<FileDropzoneItem[]>(() => defaultItems ?? []);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [batchStart, setBatchStart] = useState(0);

  const inside = listPlacement === "inside";
  const compact = compactAt !== undefined && items.length >= compactAt;
  const rowsInside = inside && items.length > 0;

  useEffect(() => () => {
    for (const controller of controllers.current.values()) controller.abort();
    for (const url of previews.current) URL.revokeObjectURL(url);
  }, []);

  const noteCopy = note ?? [
    accept ? accept.split(",").map((token) => token.trim()).filter(Boolean).map((token) => (token === "image/*" ? "Images" : token.startsWith(".") ? token.slice(1).toUpperCase() : token)).join(", ") : null,
    maxSize ? `Up to ${formatFileSize(maxSize)} each` : null,
    `Up to ${maxFiles} files`,
  ].filter(Boolean).join(" · ");

  function publish(next: FileDropzoneItem[]) {
    setItems(next);
    onFilesChange?.(next.map((item) => item.file).filter((file): file is File => Boolean(file)));
  }

  function updateItem(id: string, patch: Partial<FileDropzoneItem>) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  async function startUpload(item: FileDropzoneItem) {
    if (!onUpload) return;
    const controller = new AbortController();
    controllers.current.set(item.id, controller);
    updateItem(item.id, { status: "uploading", progress: 0, error: undefined, retryable: false });
    try {
      await onUpload(item, {
        onProgress: (percent) => updateItem(item.id, { progress: Math.max(0, Math.min(100, Math.round(percent))) }),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      updateItem(item.id, { status: "uploading", progress: 100 });
      window.setTimeout(() => updateItem(item.id, { status: "uploaded", progress: 100 }), 260);
      setAnnouncement(`${item.name} uploaded`);
    } catch (uploadError) {
      if (controller.signal.aborted) return;
      updateItem(item.id, { status: "failed", error: uploadError instanceof Error ? uploadError.message : "Upload failed", retryable: true });
      setAnnouncement(`${item.name} failed to upload`);
    } finally {
      controllers.current.delete(item.id);
    }
  }

  function addFiles(list: FileList | File[]) {
    const files = Array.from(list);
    if (!files.length) return;
    const accepted: File[] = [];
    const problems: string[] = [];
    const slots = Math.max(0, maxFiles - items.length);
    for (const file of multiple ? files : files.slice(0, 1)) {
      if (accept && !matchesAccept(file, accept)) {
        problems.push(`${file.name} is not a supported format`);
        continue;
      }
      if (maxSize && file.size > maxSize) {
        problems.push(`${file.name} exceeds ${formatFileSize(maxSize)}`);
        continue;
      }
      if (accepted.length >= slots) {
        problems.push(`You can add up to ${maxFiles} files`);
        break;
      }
      accepted.push(file);
    }
    if (problems.length) setError(problems[0] as string);
    else setError("");
    if (!accepted.length) {
      if (problems[0]) setAnnouncement(problems[0]);
      return;
    }
    setBatchStart(items.length);
    const added = accepted.map((file) => {
      fileSeed += 1;
      const id = `file-${Date.now()}-${fileSeed}`;
      freshIds.current.add(id);
      let preview: string | undefined;
      if (file.type.startsWith("image/")) {
        preview = URL.createObjectURL(file);
        previews.current.add(preview);
      }
      return { id, name: file.name, size: file.size, status: onUpload ? ("uploading" as const) : undefined, progress: onUpload ? 0 : undefined, file, preview };
    });
    publish([...items, ...added]);
    setAnnouncement(`Added ${added.length} files`);
    for (const item of added) void startUpload(item);
  }

  function removeItem(item: FileDropzoneItem) {
    const controller = controllers.current.get(item.id);
    controller?.abort();
    controllers.current.delete(item.id);
    if (item.preview) {
      URL.revokeObjectURL(item.preview);
      previews.current.delete(item.preview);
    }
    const index = items.findIndex((entry) => entry.id === item.id);
    const next = items.filter((entry) => entry.id !== item.id);
    publish(next);
    setAnnouncement(`${item.name} removed`);
    const survivor = next[Math.min(index, next.length - 1)];
    requestAnimationFrame(() => {
      if (!survivor) {
        (zoneRef.current?.querySelector("button") as HTMLButtonElement | null)?.focus({ preventScroll: true });
        return;
      }
      removeRefs.current.get(survivor.id)?.focus({ preventScroll: true });
    });
  }

  function retryItem(item: FileDropzoneItem) {
    void startUpload(item);
  }

  function carriesFiles(event: ReactDragEvent<HTMLDivElement>) {
    return Array.from(event.dataTransfer?.types ?? []).includes("Files");
  }

  const onPaste = (event: ClipboardEvent) => {
    if (!hovered.current && !wrapperRef.current?.contains(document.activeElement)) return;
    const files = Array.from(event.clipboardData?.files ?? []);
    if (!files.length) return;
    event.preventDefault();
    addFiles(files);
  };

  useEffect(() => {
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  function onListKeyDown(event: ReactKeyboardEvent<HTMLUListElement>) {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button[aria-label]");
    const row = button?.closest<HTMLElement>("[data-row]");
    if (!button || !row) return;
    if (event.key === "Delete" || event.key === "Backspace") {
      const item = items.find((entry) => entry.id === row.dataset.row);
      if (!item) return;
      event.preventDefault();
      removeItem(item);
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const rows = Array.from(wrapperRef.current?.querySelectorAll<HTMLElement>("[data-row]") ?? []);
    const next = rows[rows.indexOf(row) + (event.key === "ArrowDown" ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    next.querySelector<HTMLButtonElement>("button[aria-label]")?.focus();
  }

  const list = items.length ? (
    <motion.ul className={styles.list} onKeyDown={onListKeyDown}>
      <AnimatePresence initial={false}>
        {items.map((item, index) => (
          <FileRow
            key={item.id}
            item={item}
            reduce={reduce}
            delay={reduce ? 0 : Math.min(Math.max(0, index - batchStart), 7) * motionTokens.stagger.item * 1.6}
            fresh={freshIds.current.has(item.id)}
            canRetry={Boolean(onUpload)}
            onRemove={() => removeItem(item)}
            onRetry={() => retryItem(item)}
            removeRef={(node) => {
              if (node) removeRefs.current.set(item.id, node);
              else removeRefs.current.delete(item.id);
            }}
          />
        ))}
      </AnimatePresence>
    </motion.ul>
  ) : null;

  return (
    <div
      ref={(node) => {
        wrapperRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      }}
      className={cx(styles.wrapper, className)}
      onPointerEnter={() => { hovered.current = true; }}
      onPointerLeave={() => { hovered.current = false; }}
    >
      <div
        ref={zoneRef}
        className={cx(styles.dropzone, dragging && styles.dragging, inside && styles.inside, compact && styles.compact)}
        onDragEnter={(event) => {
          if (!carriesFiles(event)) return;
          event.preventDefault();
          dragDepth.current += 1;
          setDragging(true);
        }}
        onDragOver={(event) => {
          if (!carriesFiles(event)) return;
          event.preventDefault();
          if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
        }}
        onDragLeave={(event) => {
          if (!carriesFiles(event)) return;
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (!dragDepth.current) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          dragDepth.current = 0;
          setDragging(false);
          if (event.dataTransfer.files.length) addFiles(event.dataTransfer.files);
        }}
      >
        <span className={styles.wash} aria-hidden="true" />
        <svg className={styles.edge} aria-hidden="true"><rect width="100%" height="100%" rx={33.5} pathLength={1358} /></svg>
        {/* Children ignore pointer events, so the whole target is one hit area for clicks and drags. */}
        <motion.button
          type="button"
          className={styles.trigger}
          onClick={() => inputRef.current?.click()}
          aria-describedby={compact ? descriptionId : `${descriptionId} ${noteId}`}
          initial={false}
          animate={{ paddingTop: compact ? 16 : 26, paddingBottom: compact ? (rowsInside ? 8 : 16) : rowsInside ? 26 : 34 }}
          transition={reduce ? instant : motionTokens.spring.smooth}
        >
          <AnimatePresence initial={false}>
            {(!compact || dragging) && (
              <motion.span
                key="icon"
                className={styles.iconSlot}
                initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                transition={reduce ? fade : { height: motionTokens.spring.smooth, opacity: enter }}
              >
                <span className={styles.sheets} aria-hidden="true">
                  <span className={styles.sheet} data-sheet="back" />
                  <span className={styles.sheet} data-sheet="side" />
                  <span className={styles.sheet} data-sheet="front"><ArrowUp size={14} strokeWidth={2} /></span>
                </span>
              </motion.span>
            )}
          </AnimatePresence>
          <strong className={styles.label}>
            <TextSwap text={dragging ? dropLabel ?? "Release to add" : label} className={styles.labelText} reduce={reduce} />
          </strong>
          <span id={descriptionId} className={styles.hint}>{description}</span>
          <AnimatePresence initial={false}>
            {!compact && (
              <motion.span
                key="note"
                className={styles.noteSlot}
                initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                transition={reduce ? fade : { height: motionTokens.spring.smooth, opacity: enter }}
              >
                <small id={noteId} className={styles.note}>{noteCopy}</small>
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
        {inside ? list : null}
      </div>
      <input
        ref={inputRef}
        className={styles.input}
        type="file"
        accept={accept}
        multiple={multiple}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          if (event.target.files) addFiles(event.target.files);
          event.target.value = "";
        }}
      />
      <AnimatePresence initial={false}>{error ? <ErrorRow key="error" text={error} /> : null}</AnimatePresence>
      {!inside ? list : null}
      <span className={styles.srOnly} role="status" aria-live="polite">{announcement}</span>
    </div>
  );
});

function matchesAccept(file: File, accept: string) {
  const tokens = accept.split(",").map((token) => token.trim().toLowerCase()).filter(Boolean);
  if (!tokens.length) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return tokens.some((token) => {
    if (token.startsWith(".")) return name.endsWith(token);
    if (token.endsWith("/*")) return type.startsWith(token.slice(0, -1));
    return type === token;
  });
}
