"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Eye,
  Loader2,
  Save,
  Send,
  Settings2,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";

import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Dialog, DialogContent } from "@/components/uiora/dialog/dialog";
import { Drawer, DrawerContent } from "@/components/uiora/drawer/drawer";
import { Input } from "@/components/uiora/input/input";
import { Select } from "@/components/uiora/select/select";
import { Textarea } from "@/components/uiora/textarea/textarea";
import { apiErrorMessage } from "@/lib/api/error-message";
import { ApiError } from "@/lib/api/client";
import { siteStudioApi, type StudioChapterResult } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import { useNarrow } from "@/lib/use-narrow";
import styles from "./chapter-editor.module.css";

const accessOptions = [
  { value: "free", label: "免费" },
  { value: "vip", label: "VIP 免费" },
  { value: "paid", label: "付费" },
];

/**
 * 新建页拿到的「上次写到哪」。
 *
 * 作者常常以为关掉标签页就丢了，回到 /new 把同一段重写一遍 —— 事实上原来
 * 那一章一直都在（草稿只有作者自己看得到，所以不翻作品页根本不知道）。
 * 这里只是把已有事实摆到他眼前，不做任何自动合并。
 */
export interface RecentChapter {
  id: number;
  chapter_no: number;
  title: string;
  status: string;
  word_count: number;
  updated_at: string;
}

export interface ChapterDraft {
  id?: number;
  chapterNo?: number;
  title: string;
  contentText: string;
  authorNote: string;
  accessType: string;
  priceCoins: number;
  isAccessOverride: boolean;
  status?: string;
  auditStatus?: string;
  auditRejectReason?: string;
  hasPending?: boolean;
  scheduledAt?: string | null;
  updatedAt?: string;
}

/** 一次保存的结果，只用来驱动工具条上的一行小字。 */
type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: string }
  | { kind: "error"; message: string };

/** 只有服务端知道的章节状态：审核、待审副本、排期。 */
interface Review {
  auditStatus?: string;
  rejectReason?: string;
  hasPending: boolean;
  scheduledAt: string | null;
}

const statusLabel: Record<string, string> = {
  draft: "草稿",
  scheduled: "定时发布",
  published: "已发布",
};

const auditLabel: Record<string, string> = {
  approved: "已过审",
  pending_audit: "待审核",
  rejected: "已驳回",
};

/** 去掉空白后计数：中文写作里「字数」＝ 实际字符数，空行与缩进不算。 */
function countWords(text: string): number {
  return text.replace(/\s/g, "").length;
}

function hhmm(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function stamp(value?: string | null): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${hhmm(d)}`;
}

/** 工具条用的短时间：当天只给时分，跨天补上月日。 */
function shortStamp(value?: string | null): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return hhmm(d);
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${hhmm(d)}`;
}

/** 服务端给的时间戳换成本地时分；解析不出来就退回本机时间。 */
function clockOf(value?: string | null): string {
  if (!value) return hhmm();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? hhmm() : hhmm(d);
}

/**
 * 建章，撞上「章节序号被抢」时重试一次。
 *
 * 服务端自己会重试（见 SaveChapter 的 withChapterNoRetry），这里兜的是它重试
 * 耗尽之后仍然回 409 的那一次：把同一份 payload 再发一遍就能拿到下一个空号，
 * 不值得让作者看到一句「章节序号冲突，请重试」。重发必须带着同一个幂等键 ——
 * 服务端靠它把两笔请求认成一笔，换键就等于告诉它「这是另一次新建」。
 */
async function createChapterOnce(
  bookId: number,
  payload: Record<string, unknown>,
  idempotencyKey: string,
) {
  try {
    return await siteStudioApi.createChapter(bookId, payload, idempotencyKey);
  } catch (err) {
    if (!(err instanceof ApiError) || err.code !== "chapter_no_exists") throw err;
    await new Promise((resolve) => window.setTimeout(resolve, 400));
    return siteStudioApi.createChapter(bookId, payload, idempotencyKey);
  }
}

/**
 * 建章幂等键：同一个「新建这一章」的意图只用一个键。
 *
 * client.ts 默认按请求签名派生幂等键，正文一改签名就变 —— 于是「建章已生效、
 * 响应丢了，作者又打了两行字再重试」会算出新键，服务端老老实实再建一章。
 * 这里的键与会话绑定，重试多少次都是它；建章成功后换新，避免下一章误命中。
 */
function newCreateKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `studio-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * 建章幂等键落 sessionStorage，按作品区分。
 *
 * 只存在内存里挡不住最顺手的那一下：建章请求没回来，作者以为页面卡了，
 * 直接刷新（此时地址还停在 /new）。刷新后是新会话，内存里的键没了，
 * 再写下去就是第二章。存进 sessionStorage 后，同一次浏览里刷新、回退、
 * 重开这个标签页都还是同一个键，服务端据此把重发认成同一笔。
 */
function createKeySlot(bookId: number): string {
  return `oranovel:studio:create-key:${bookId}`;
}

function readCreateKey(bookId: number): string {
  try {
    const saved = window.sessionStorage.getItem(createKeySlot(bookId));
    if (saved) return saved;
  } catch {
    // 隐私模式 / 禁用存储：退回纯内存，行为与之前一致。
  }
  const key = newCreateKey();
  writeCreateKey(bookId, key);
  return key;
}

function writeCreateKey(bookId: number, key: string): void {
  try {
    window.sessionStorage.setItem(createKeySlot(bookId), key);
  } catch {
    // 存不进去不影响这一次提交，只是刷新后挡不住重复。
  }
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** datetime-local 需要的本地时间格式：没有时区、没有秒。 */
function localInput(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** 排期默认值：明天早上八点。总比让作者从「年/月/日」开始拨要好。 */
function defaultScheduleAt(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(8, 0, 0, 0);
  return localInput(d);
}

/**
 * 章节在提示条里的称呼。
 *
 * 服务端给无标题章节补的默认名就是「第 N 章」，直接拼「第 N 章 · 第 N 章」
 * 会重复；作者改过名的则带上标题（「第 133 章 · 归途」）。
 */
function chapterLabel(chapter: RecentChapter): string {
  const fallback = `第 ${chapter.chapter_no} 章`;
  const title = chapter.title.trim();
  if (!title || title === fallback || title.startsWith(fallback)) return title || fallback;
  return `${fallback} · ${title}`;
}

/**
 * 码字台。
 *
 * 这一页只有一个目标：让作者少分心地写下去，并且始终确定「字存住了」。
 * 因此它是工作台而不是表单：
 *
 *   - 顶部吸顶工具条：返回、章节状态、实时字数、保存状态、保存/发布；
 *   - 中间是稿纸：标题是输入框、正文是自动增高的 textarea，没有边框和
 *     label，读起来像纸而不是控件；
 *   - 右侧元数据栏（权限、价格、作者话、审核状态），窄屏收进底部抽屉。
 *
 * 自动保存从「每 30 秒轮询」改成「停笔 4 秒后保存」：轮询会在作者正打字的
 * 时候发请求，且最多要等 30 秒才落盘。新章节在正文超过 30 字后自动建章，
 * 避免「写了半天才发现从没保存过」。
 *
 * 脏状态是**推导**出来的（当前表单指纹 ≠ 上次成功落盘的指纹），不是另一份
 * state：保存期间继续打字时，界面会如实回到「未保存」，并在落盘完成后补存。
 */
export function ChapterEditor({
  bookId,
  bookTitle,
  chapter,
  recent = null,
}: {
  bookId: number;
  bookTitle: string;
  chapter: ChapterDraft;
  /** 新建页才有：这本书最近改动的一章，用来提示「上次写到哪」。 */
  recent?: RecentChapter | null;
}) {
  const router = useRouter();
  const narrow = useNarrow();
  const toast = useAppToast();
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);

  const [chapterId, setChapterId] = useState<number | undefined>(chapter.id);
  const [chapterNo, setChapterNo] = useState<number | undefined>(chapter.chapterNo);
  const [status, setStatus] = useState(chapter.status ?? "draft");
  const [title, setTitle] = useState(chapter.title);
  const [body, setBody] = useState(chapter.contentText);
  const [note, setNote] = useState(chapter.authorNote);
  const [accessType, setAccessType] = useState(chapter.accessType || "free");
  const [price, setPrice] = useState(String(chapter.priceCoins ?? 0));
  const [state, setState] = useState<SaveState>({ kind: "idle" });
  const [busy, setBusy] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [dialog, setDialog] = useState<"publish" | "delete" | "schedule" | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [precheck, setPrecheck] = useState<{ blocked: boolean; hits: string[] } | null>(null);
  const [scheduleAt, setScheduleAt] = useState("");
  const [resumeDismissed, setResumeDismissed] = useState(false);

  /**
   * 服务端才说得清的那部分状态。
   *
   * 页面首次渲染拿的是服务端数据，但保存、发布、排期之后它们会变（发布后
   * 出现待审副本、排期后状态变 scheduled）。旧实现靠 router.refresh() 拉一遍
   * 新的服务端数据 —— 自动建章改变了地址栏之后这条路会刷到别处去，所以改成
   * 把每次写入的响应就地吸收进本地状态，界面不依赖二次请求。
   */
  const [review, setReview] = useState<Review>({
    auditStatus: chapter.auditStatus,
    rejectReason: chapter.auditRejectReason,
    hasPending: chapter.hasPending ?? false,
    scheduledAt: chapter.scheduledAt ?? null,
  });

  const words = useMemo(() => countWords(body), [body]);
  const paragraphs = useMemo(() => body.split(/\n+/).filter((line) => line.trim()).length, [body]);

  // 表单指纹：所有会影响落盘结果的值。用它判断「有没有未保存的改动」。
  const formKey = useMemo(
    () => [title, body, note, accessType, price].join("\u0000"),
    [title, body, note, accessType, price],
  );
  // 上次成功落盘时的指纹。它是 state 而不是 ref：脏状态要参与渲染，而 React
  // 不允许在渲染期读 ref。
  const [savedKey, setSavedKey] = useState(formKey);
  const dirty = formKey !== savedKey;

  // 定时器与事件处理器要读到最新值，而它们可能在渲染之后才触发 —— 用 ref
  // 兜住闭包，避免「保存的永远是上一次的内容」。
  const latest = useRef({ title, body, note, accessType, price });
  useEffect(() => {
    latest.current = { title, body, note, accessType, price };
  }, [title, body, note, accessType, price]);

  const inflight = useRef(false);
  // 落盘中的再次保存请求：等这一趟回来再补一次，而不是并发写同一条记录。
  const saveRef = useRef<(mode: "auto" | "manual") => void>(() => {});
  // 建章幂等键：整个会话不变，建章成功后换新（见 newCreateKey）。
  // 惰性取用：组件会先被服务端渲染一遍，那里没有 window。
  const createKey = useRef("");
  const takeCreateKey = useCallback(() => {
    if (!createKey.current) createKey.current = readCreateKey(bookId);
    return createKey.current;
  }, [bookId]);
  /** 这一笔建章已落地：换一个键，避免下一次新建命中同一章。 */
  const rotateCreateKey = useCallback(() => {
    createKey.current = newCreateKey();
    writeCreateKey(bookId, createKey.current);
  }, [bookId]);

  const buildPayload = useCallback(() => {
    const value = latest.current;
    return {
      title: value.title.trim(),
      content_text: value.body,
      author_note: value.note.trim(),
      access_type: value.accessType,
      price_coins: Number(value.price) || 0,
      is_access_override: chapter.isAccessOverride,
    };
  }, [chapter.isAccessOverride]);

  const keyOf = (value: typeof latest.current) =>
    [value.title, value.body, value.note, value.accessType, value.price].join("\u0000");

  /** 把写入接口返回的章节视图吸收进本地状态，不再为了这几个字段二次请求。 */
  const applyResult = useCallback((view: StudioChapterResult) => {
    if (view.chapter_no) setChapterNo(view.chapter_no);
    if (view.status) setStatus(view.status);
    setReview((prev) => ({
      auditStatus: view.audit_status || prev.auditStatus,
      // 驳回原因只在驳回态有意义：过审之后必须清掉，否则面板会一直挂着旧理由。
      rejectReason:
        view.audit_reject_reason || (view.audit_status === "rejected" ? prev.rejectReason : ""),
      hasPending: view.has_pending ?? view.audit_status === "pending_audit",
      scheduledAt: view.scheduled_publish_at ?? null,
    }));
  }, []);

  /** 正文随内容长高：滚动条交给页面，作者看到的是一整页连贯的稿纸。 */
  useLayoutEffect(() => {
    const node = bodyRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${node.scrollHeight}px`;
  }, [body]);

  const fail = (err: unknown) => apiErrorMessage(err, "保存失败，请重试");

  /**
   * 落盘。
   *
   * 三种写入口径，各用各的端点：
   *   - 没有章节 id：先建章（POST），拿到 id 后只改地址栏、不导航；
   *   - auto：停笔后的静默保存走 autosave，响应只有 id 与 saved_at，
   *     不会每 4 秒把整章正文回传一遍；
   *   - manual：PUT 保存，顺便把返回的审核状态吸收进来。
   *
   * 新章节在 auto 下只有正文够长才建章 —— 否则「随便点两下」也会在目录里
   * 留下空章节。
   */
  const persist = useCallback(
    async (mode: "auto" | "manual") => {
      if (inflight.current) {
        // 上一次还没回来：稍后再试，不要丢掉这次改动。
        window.setTimeout(() => saveRef.current("auto"), 1500);
        return;
      }
      if (mode === "auto" && !chapterId && countWords(latest.current.body) < 30) return;

      // 落盘成功时要记下的指纹。重放分支会在补写之后再算一次 —— 补写的是
      // 「作者此刻眼前的内容」，不是第一次发出去的那份。
      let sentKey = keyOf(latest.current);
      let savedAt = hhmm();
      let savedMessage = "";
      inflight.current = true;
      setState({ kind: "saving" });
      try {
        let id = chapterId;
        if (!id) {
          const created = await createChapterOnce(bookId, buildPayload(), takeCreateKey());
          id = created.data.chapter?.id;
          if (!id) throw new Error("创建章节失败");
          // 这一笔已经落地，键作废：后续新建（如果有）不该命中这一章。
          rotateCreateKey();
          setChapterId(id);
          applyResult(created.data.chapter);
          savedMessage = created.message;
          // 只改地址栏、不导航：整页跳转会打断输入与光标位置。
          window.history.replaceState(null, "", `/studio/books/${bookId}/chapters/${id}`);
          if (created.data.replayed) {
            // 服务端说这一章早就建好了：上次的响应丢了，库里存的是更早的
            // 内容。把作者眼前的这份补写上去 —— 否则工具条会显示「已保存」，
            // 而后台还是几分钟前的版本。
            sentKey = keyOf(latest.current);
            await siteStudioApi.autosave(bookId, id, buildPayload());
            savedAt = hhmm();
          }
        } else if (mode === "auto") {
          const saved = await siteStudioApi.autosave(bookId, id, buildPayload());
          savedAt = clockOf(saved.saved_at);
        } else {
          const updated = await siteStudioApi.updateChapter(bookId, id, buildPayload());
          applyResult(updated.data.chapter);
          savedMessage = updated.message;
        }
        setSavedKey(sentKey);
        setState({ kind: "saved", at: savedAt });
        if (mode === "manual") toast.success(savedMessage || "已保存");
      } catch (err) {
        setState({ kind: "error", message: fail(err) });
        if (mode === "manual") toast.apiError(err, "保存失败，请重试");
      } finally {
        inflight.current = false;
      }
    },
    [bookId, chapterId, buildPayload, applyResult, toast, takeCreateKey, rotateCreateKey],
  );

  useEffect(() => {
    saveRef.current = (mode) => void persist(mode);
  }, [persist]);

  // 停笔 4 秒自动保存。effect 里只排定时器，不直接改 state —— 脏状态是推导值。
  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => void persist("auto"), 4000);
    return () => window.clearTimeout(timer);
  }, [formKey, dirty, persist]);

  // Ctrl/Cmd+S：浏览器默认是「保存网页」，必须拦下来。
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      void persist("manual");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [persist]);

  // 关页面/刷新时提示未保存。
  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent) => {
      if (!dirty && state.kind !== "saving") return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty, state.kind]);

  /** 打开对话框时统一清掉上一次的残留：错误、预检结果、排期默认值。 */
  const openDialog = (kind: "publish" | "delete" | "schedule") => {
    setDialogError(null);
    setPrecheck(null);
    if (kind === "schedule") setScheduleAt(defaultScheduleAt());
    setDialog(kind);
  };

  const publish = async () => {
    setBusy("publish");
    setDialogError(null);
    setPrecheck(null);
    try {
      // 发布不可撤销：先跑一次 L1 预检，命中就停在对话框里，别等发出去
      // 才被审核拦下 —— 那时读者已经收到了更新通知。
      const check = await siteStudioApi.precheck(latest.current.body);
      if (check.blocked) {
        setPrecheck(check);
        return;
      }
      let id = chapterId;
      if (!id) {
        const created = await createChapterOnce(bookId, buildPayload(), takeCreateKey());
        id = created.data.chapter?.id;
        if (!id) throw new Error("创建章节失败");
        rotateCreateKey();
        setChapterId(id);
        applyResult(created.data.chapter);
        window.history.replaceState(null, "", `/studio/books/${bookId}/chapters/${id}`);
        if (created.data.replayed) {
          // 同一笔建章之前已经成功：这一章存在，但内容是旧版。发布前必须先
          // 把眼前的正文写进去，否则作者点「确认发布」发出去的是几分钟前
          // 那一版，而界面还显示着新写的字。
          const flushed = await siteStudioApi.updateChapter(bookId, id, buildPayload());
          applyResult(flushed.data.chapter);
        }
      } else {
        const updated = await siteStudioApi.updateChapter(bookId, id, buildPayload());
        applyResult(updated.data.chapter);
      }
      setSavedKey(keyOf(latest.current));
      const res = await siteStudioApi.publish(bookId, id);
      applyResult(res.data.chapter);
      setSavedKey(keyOf(latest.current));
      setState({ kind: "saved", at: hhmm() });
      setDialog(null);
      toast.success(res.message || "已发布", "读者现在可以看到这一章");
    } catch (err) {
      setDialogError(fail(err));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!chapterId) return;
    setBusy("delete");
    setDialogError(null);
    try {
      const res = await siteStudioApi.deleteChapter(bookId, chapterId);
      setDialog(null);
      toast.success(res.message || "已删除");
      router.push(`/studio/books/${bookId}`);
    } catch (err) {
      // 已发布章节不允许删（读者购买凭证依赖章节记录）：把服务端原话
      // 留在对话框里，而不是弹一个转瞬即逝的 toast。
      setDialogError(fail(err));
    } finally {
      setBusy(null);
    }
  };

  const schedule = async () => {
    if (!chapterId || !scheduleAt) return;
    const at = new Date(scheduleAt);
    if (Number.isNaN(at.getTime())) {
      setDialogError("发布时间格式不正确");
      return;
    }
    if (at.getTime() <= Date.now()) {
      setDialogError("发布时间必须晚于当前时间");
      return;
    }
    setBusy("schedule");
    setDialogError(null);
    try {
      // 排期发的是「服务端那一版」：有未保存的改动就先落盘，否则作者会以为
      // 排的就是眼前这段。
      if (dirty) {
        const flushed = await siteStudioApi.updateChapter(bookId, chapterId, buildPayload());
        applyResult(flushed.data.chapter);
        setSavedKey(keyOf(latest.current));
      }
      const res = await siteStudioApi.schedule(bookId, chapterId, scheduleAt);
      applyResult(res.data.chapter);
      setDialog(null);
      toast.success(res.message || "已设置定时发布", stamp(scheduleAt));
    } catch (err) {
      setDialogError(fail(err));
    } finally {
      setBusy(null);
    }
  };

  // 标题可以留空：服务端会补一个「第 N 章」作为默认名（见 DefaultChapterTitle），
  // 所以界面按同一口径显示，而不是两边各说各话。
  const displayTitle = title.trim() || (chapterNo ? `第 ${chapterNo} 章` : "未命名章节");
  const canPublish = words > 0;
  const published = status === "published";

  // 「上次写到哪」只在真正可能丢稿的时候出现：新建页、还没建章、且最近
  // 改动的那章尚未发布。已发布章节不是没写完的稿子；一旦这一页建出了章，
  // 作者已经在写了，再提示反而挡路。
  const resume =
    !resumeDismissed && !chapterId && recent && recent.status !== "published" ? recent : null;

  // 状态文案的优先级：正在写盘 > 出错 > 有未保存改动 > 刚保存 > 上次保存。
  const hint = (() => {
    if (state.kind === "saving") {
      return { kind: "saving", icon: <Loader2 size={13} className={styles.spin} />, text: "保存中…" };
    }
    if (state.kind === "error") {
      return { kind: "error", icon: <TriangleAlert size={13} />, text: state.message };
    }
    if (dirty) {
      return { kind: "dirty", icon: <Clock size={13} />, text: "未保存" };
    }
    if (state.kind === "saved") {
      return { kind: "saved", icon: <Check size={13} />, text: `已保存 ${state.at}` };
    }
    return {
      kind: "idle",
      icon: <Check size={13} />,
      text: chapter.updatedAt ? `上次保存 ${shortStamp(chapter.updatedAt)}` : "尚未保存",
    };
  })();

  /** 元数据栏：桌面常驻，窄屏进抽屉，两处共用同一份内容。 */
  const metaPanel = (
    <div className={styles.meta}>
      <div className={styles.metaCard}>
        <h2 className={styles.metaTitle}>状态</h2>
        <div className={styles.metaRow}>
          <span>发布</span>
          <Badge tone={published ? "success" : "neutral"} size="sm">
            {statusLabel[status] ?? status}
          </Badge>
        </div>
        <div className={styles.metaRow}>
          <span>审核</span>
          {review.auditStatus ? (
            <Badge tone={review.auditStatus === "approved" ? "success" : "warning"} size="sm">
              {auditLabel[review.auditStatus] ?? review.auditStatus}
            </Badge>
          ) : (
            <Badge tone="neutral" size="sm">
              未提交
            </Badge>
          )}
        </div>
        {review.hasPending ? (
          <p className={styles.metaNote}>
            有修订待审：读者仍看到已发布的旧版本，过审后自动替换。
          </p>
        ) : null}
        {review.auditStatus === "rejected" && review.rejectReason ? (
          <p className={styles.metaWarn}>驳回原因：{review.rejectReason}</p>
        ) : null}
        {status === "scheduled" && review.scheduledAt ? (
          <p className={styles.metaNote}>将于 {stamp(review.scheduledAt)} 自动发布。</p>
        ) : null}
      </div>

      <div className={styles.metaCard}>
        <h2 className={styles.metaTitle}>收费</h2>
        <Select
          label="访问权限"
          options={accessOptions}
          value={accessType}
          onValueChange={setAccessType}
        />
        {accessType === "paid" ? (
          <Input
            label="单章价格（书币）"
            inputMode="numeric"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            description="作品策略会覆写这一项。"
          />
        ) : null}
        {chapter.isAccessOverride ? (
          <p className={styles.metaNote}>本章价格被手动锁定，不随全书批量重算。</p>
        ) : null}
      </div>

      <div className={styles.metaCard}>
        <h2 className={styles.metaTitle}>作者的话</h2>
        <Textarea
          label="会显示在章节末尾"
          rows={4}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="想对读者说的话…"
        />
      </div>

      <div className={styles.sheetActions}>
        {published && chapterId ? (
          <Link
            href={`/books/${bookId}/chapters/${chapterId}`}
            target="_blank"
            className={styles.sheetLink}
          >
            <Eye size={15} strokeWidth={1.75} />
            前台预览
          </Link>
        ) : null}
        {/* 已发布章节既不能排期也不能删除：前者被服务端拒绝（已上线），
            后者会连带毁掉读者的购买凭证。按钮留在原位但按下去没有意义，
            不如直接禁用并说清原因。 */}
        <Button
          variant="secondary"
          onClick={() => {
            setSheet(false);
            openDialog("schedule");
          }}
          disabled={!chapterId || published}
          title={published ? "已发布章节无法设置定时发布" : undefined}
        >
          <Clock size={15} strokeWidth={1.75} />
          定时发布
        </Button>
        <Button
          variant="danger"
          disabled={!chapterId || published}
          title={published ? "已发布章节不可删除（读者购买凭证依赖章节记录）" : undefined}
          onClick={() => {
            setSheet(false);
            openDialog("delete");
          }}
        >
          <Trash2 size={15} strokeWidth={1.75} />
          删除本章
        </Button>
        {published ? (
          <p className={styles.metaNote}>已发布章节不能删除，也不能再排期；如需下架请到作品设置调整可见性。</p>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className={styles.workbench}>
      <div className={styles.bar}>
        <div className={styles.barInner}>
          <div className={styles.barLeft}>
            <Link href={`/studio/books/${bookId}`} className={styles.back} aria-label="返回作品">
              <ArrowLeft size={17} strokeWidth={1.75} />
            </Link>
            <div className={styles.identity}>
              <span className={styles.bookName}>{bookTitle}</span>
              <span className={styles.chapterName}>
                {chapterNo ? `第 ${chapterNo} 章` : "新章节"}
                <span className={styles.barStatus}>
                  <Badge tone={published ? "success" : "neutral"} size="sm">
                    {statusLabel[status] ?? status}
                  </Badge>
                </span>
              </span>
            </div>
          </div>

          <div className={styles.barRight}>
            <span className={styles.words} title={`${paragraphs} 段`}>
              {words.toLocaleString("zh-CN")} 字
            </span>
            <span className={styles.saveHint} data-kind={hint.kind} role="status" aria-live="polite">
              {hint.icon}
              <span className={styles.saveText}>{hint.text}</span>
            </span>

            <button
              type="button"
              className={`${styles.iconButton} ${styles.onlyNarrow}`}
              onClick={() => setSheet(true)}
              aria-label="章节设置"
            >
              <Settings2 size={17} strokeWidth={1.75} />
            </button>

            <Button
              size={narrow ? "sm" : "md"}
              variant="secondary"
              loading={state.kind === "saving"}
              onClick={() => void persist("manual")}
              aria-label="保存"
            >
              <Save size={15} strokeWidth={1.75} />
              <span className={styles.onlyWide}>保存</span>
            </Button>
            <Button size={narrow ? "sm" : "md"} disabled={!canPublish} onClick={() => openDialog("publish")}>
              <Send size={15} strokeWidth={1.75} />
              发布
            </Button>
          </div>
        </div>
      </div>

      <div className={styles.body}>
        <div className={styles.paper}>
          {resume ? (
            <div className={styles.resume}>
              <div className={styles.resumeMain}>
                <span className={styles.resumeLabel}>上次写到</span>
                <span className={styles.resumeTitle}>{chapterLabel(resume)}</span>
                <span className={styles.resumeMeta}>
                  {resume.word_count.toLocaleString("zh-CN")} 字 ·{" "}
                  {shortStamp(resume.updated_at)}
                </span>
              </div>
              <div className={styles.resumeActions}>
                <Link
                  href={`/studio/books/${bookId}/chapters/${resume.id}`}
                  className={styles.resumeGo}
                >
                  继续写
                  <ArrowRight size={14} strokeWidth={1.75} />
                </Link>
                <button
                  type="button"
                  className={styles.resumeClose}
                  onClick={() => setResumeDismissed(true)}
                  aria-label="不用了，直接写新的"
                  title="不用了，直接写新的"
                >
                  <X size={14} strokeWidth={1.75} />
                </button>
              </div>
            </div>
          ) : null}
          <input
            className={styles.titleInput}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={chapterNo ? `第 ${chapterNo} 章` : "章节标题"}
            aria-label="章节标题"
            maxLength={120}
          />
          <textarea
            ref={bodyRef}
            className={styles.bodyInput}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="从这里开始写。每段一行，空行分段；停笔 4 秒会自动保存。"
            aria-label="章节正文"
            spellCheck={false}
          />
          <p className={styles.footerHint}>
            {paragraphs > 0 ? `${paragraphs} 段 · ` : ""}
            {words.toLocaleString("zh-CN")} 字
            {!chapterId ? " · 正文超过 30 字后自动建章保存" : ""}
            <span className={styles.onlyWide}> · Ctrl/⌘+S 保存</span>
          </p>
        </div>

        <aside className={styles.aside}>{metaPanel}</aside>
      </div>

      <Drawer open={sheet} onOpenChange={setSheet}>
        <DrawerContent
          title="章节设置"
          description="权限、价格与作者的话"
          side="bottom"
          className={styles.sheet}
        >
          <div className={styles.sheetBody}>{metaPanel}</div>
        </DrawerContent>
      </Drawer>

      <Dialog open={dialog === "publish"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent
          title={published ? "重新发布" : "发布这一章"}
          description="发布后读者立即可见；若内容触及审核规则，可能先进入待审状态。"
        >
          <div className={styles.dialogBody}>
            <p className={styles.dialogLead}>
              《{displayTitle}》 · {words.toLocaleString("zh-CN")} 字
            </p>
            <p className={styles.dialogNote}>
              {accessType === "free"
                ? "本章设置为免费，发布后所有读者可读。"
                : accessType === "vip"
                  ? "本章为 VIP 免费，仅会员可读。"
                  : `本章按 ${Number(price) || 0} 书币单独售卖。`}
            </p>
            {precheck?.blocked ? (
              <div className={styles.dialogWarn}>
                <p className={styles.dialogWarnTitle}>发布前预检未通过</p>
                <p className={styles.dialogWarnBody}>
                  正文命中：{precheck.hits.join("、") || "敏感词"}。请取消后修改再发布 ——
                  强行发出会被审核拦下，还可能影响作品权重。
                </p>
              </div>
            ) : null}
            {dialogError ? <p className={styles.dialogError}>{dialogError}</p> : null}
            <div className={styles.dialogActions}>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                取消
              </Button>
              <Button
                loading={busy === "publish"}
                disabled={Boolean(precheck?.blocked)}
                onClick={() => void publish()}
              >
                确认发布
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "delete"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent
          title="删除这一章"
          description="删除后无法恢复，已购读者会失去这一章的访问权。"
        >
          <div className={styles.dialogBody}>
            <p className={styles.dialogNote}>
              章节会从作品与目录中移除；已产生的稿费记录不受影响。
            </p>
            {published ? (
              <p className={styles.dialogWarnBody}>
                这是已发布章节，服务端会拒绝删除：读者的购买凭证指向这条章节记录。
              </p>
            ) : null}
            {dialogError ? <p className={styles.dialogError}>{dialogError}</p> : null}
            <div className={styles.dialogActions}>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                取消
              </Button>
              <Button
                variant="danger"
                loading={busy === "delete"}
                disabled={published}
                onClick={() => void remove()}
              >
                确认删除
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "schedule"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent title="定时发布" description="到点由后台自动发布，期间读者看不到这一章。">
          <div className={styles.dialogBody}>
            <label className={styles.scheduleField}>
              发布时间
              <input
                type="datetime-local"
                className={styles.dateInput}
                value={scheduleAt}
                min={localInput(new Date())}
                onChange={(event) => setScheduleAt(event.target.value)}
              />
            </label>
            <p className={styles.dialogNote}>排期后仍可继续修改正文，发布时会用当时最新的内容。</p>
            {published ? (
              <p className={styles.dialogWarnBody}>已发布章节无法设置定时发布。</p>
            ) : null}
            {dialogError ? <p className={styles.dialogError}>{dialogError}</p> : null}
            <div className={styles.dialogActions}>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                取消
              </Button>
              <Button
                variant="secondary"
                loading={busy === "schedule"}
                disabled={!scheduleAt || published}
                onClick={() => void schedule()}
              >
                确认排期
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
