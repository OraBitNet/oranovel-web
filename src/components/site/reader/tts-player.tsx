"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronDown, Headphones, Loader2, Pause, Play, RotateCw, Sparkles, Volume2, VolumeX, X } from "lucide-react";

import { Button } from "@/components/arc/button/button";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Slider } from "@/components/arc/slider/slider";
import { Switch } from "@/components/arc/switch/switch";
import { siteNovelApi } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import styles from "./reader.module.css";

const RATES = [0.75, 1, 1.25, 1.5, 2] as const;

function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "00:00";
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * 侧边悬浮听书播放器。
 *
 * 形态是「胶囊 ↔ 卡片」而不是底部常驻条：阅读时正文该占满视野，播放器
 * 只在需要时展开。手机上与屏幕同宽贴底，桌面上是右下角的浮层。
 *
 * 三个刻意的取舍：
 *   - `<audio>` 元素挂在展开/收起之外，只此一份：切换形态不能重建元素，
 *     否则播放会从 0 开始；
 *   - 进度条走原生 Range 请求，拖动、续播、锁屏控制都交给浏览器；
 *   - 播放位置按章存进 localStorage：听一半关掉页面，回来还在原处。
 */
export function TtsPlayer({
  bookId,
  chapterId,
  chapterNo,
  title,
  audioUrl,
  status,
  errorDetail,
  duration,
  canRequest,
  nextHref,
  autoNext,
  onAutoNextChange,
}: {
  bookId: number;
  chapterId: number;
  chapterNo: number;
  title: string;
  /** 已拼成绝对地址的音频 URL；为空表示本章没有可播音频。 */
  audioUrl: string;
  status: string;
  /** 失败原因，只对作者与管理员返回；读者拿到的是空串。 */
  errorDetail: string;
  duration: number;
  canRequest: boolean;
  nextHref: string | null;
  autoNext: boolean;
  onAutoNextChange: (value: boolean) => void;
}) {
  const router = useRouter();
  const toast = useAppToast();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const saveAt = useRef(0);
  /** 是否因为「自动续听」跳的章：决定新章节要不要立刻接着播。 */
  const autoAdvance = useRef(false);

  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [total, setTotal] = useState(duration > 0 ? duration : 0);
  const [rate, setRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  /** 当前在行内展开的调节区：倍速或音量，同一时间只开一个。 */
  const [tool, setTool] = useState<"rate" | "volume" | null>(null);
  /** 音量展开动画结束后放开裁剪，让滑块上方的数值气泡能溢出显示。 */
  const [volumeRevealed, setVolumeRevealed] = useState(false);
  const [playbackFailed, setPlaybackFailed] = useState(false);
  const [queuing, setQueuing] = useState(false);

  const posKey = `oranovel:tts:pos:${chapterId}`;

  // 换章时重置播放状态。用「渲染期修正」而不是 useEffect：effect 里同步
  // setState 会多渲染一轮，且会在新章节的首帧先用旧进度画一次滑块。
  const [lastChapter, setLastChapter] = useState(chapterId);
  if (lastChapter !== chapterId) {
    setLastChapter(chapterId);
    setPlaying(false);
    setCurrent(0);
    setTotal(duration > 0 ? duration : 0);
    setPlaybackFailed(false);
    setTool(null);
  }
  // 收起时立刻恢复裁剪：退出动画期间内容不会溢出，展开完成后再放开。
  if (tool !== "volume" && volumeRevealed) {
    setVolumeRevealed(false);
  }

  // 自动续听：上一章播完时记一个意图，新章节的音频就绪后自动接着播。
  // 播放本身是外部系统调用，放在 effect 里正合适。
  useEffect(() => {
    if (!autoAdvance.current || !audioUrl) return;
    autoAdvance.current = false;
    setOpen(true);
    void audioRef.current?.play().catch(() => undefined);
  }, [audioUrl]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }, [rate, audioUrl]);

  // 音量写在 <audio> 上；换章后元素复用，所以 audioUrl 也要触发一次。
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = muted ? 0 : volume;
  }, [volume, muted, audioUrl]);

  const remember = useCallback(
    (seconds: number) => {
      // 5 秒写一次：timeupdate 每秒触发数次，每次都碰 localStorage 会掉帧。
      const now = Date.now();
      if (now - saveAt.current < 5000) return;
      saveAt.current = now;
      try {
        window.localStorage.setItem(posKey, String(Math.floor(seconds)));
      } catch {
        /* 隐私模式写不进去，不影响播放。 */
      }
    },
    [posKey],
  );

  const toggle = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    if (audio.paused) {
      try {
        await audio.play();
      } catch {
        setPlaybackFailed(true);
        toast.error("音频无法播放，请稍后重试");
      }
    } else {
      audio.pause();
    }
  }, [audioUrl, toast]);

  const skip = useCallback((delta: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const upper = Number.isFinite(audio.duration) ? audio.duration : total;
    audio.currentTime = Math.min(Math.max(0, audio.currentTime + delta), upper || 0);
  }, [total]);

  // 空格播放/暂停、←/→ 各 15 秒。只在播放器展开、焦点不在输入控件时生效。
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.key === " ") {
        event.preventDefault();
        void toggle();
      }
      if (event.key === "ArrowLeft") skip(-15);
      if (event.key === "ArrowRight") skip(15);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, toggle, skip]);

  const requestAudio = async () => {
    setQueuing(true);
    try {
      await toast.promise(siteNovelApi.requestAudio(bookId, chapterId), {
        loading: "正在提交合成任务",
        success: (res) => res.message || "已加入合成队列",
        successDescription: "完成后刷新页面即可收听",
      });
      router.refresh();
    } catch {
      // 失败结果已经在同一个 toast 里变形显示。
    } finally {
      setQueuing(false);
    }
  };

  const generating = status === "generating";
  const failedStatus = status === "failed";
  const reduceMotion = useReducedMotion();

  // 行内展开：宽度与透明度一起过渡，收起时宽度归零，不留下占位。
  const reveal = {
    initial: reduceMotion ? { opacity: 0 } : { width: 0, opacity: 0 },
    animate: reduceMotion ? { opacity: 1 } : { width: "auto", opacity: 1 },
    exit: reduceMotion ? { opacity: 0 } : { width: 0, opacity: 0 },
    transition: reduceMotion
      ? { duration: motionTokens.duration.instant }
      : { duration: motionTokens.duration.standard },
  };
  const fade = {
    initial: reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 },
    animate: { opacity: 1, scale: 1 },
    exit: reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 },
    transition: { duration: motionTokens.duration.fast },
  };

  return (
    <div className={styles.tts}>
      {audioUrl ? (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(event) => {
            setCurrent(event.currentTarget.currentTime);
            remember(event.currentTarget.currentTime);
          }}
          onLoadedMetadata={(event) => {
            const audio = event.currentTarget;
            setTotal(Number.isFinite(audio.duration) ? audio.duration : 0);
            try {
              const saved = Number(window.localStorage.getItem(posKey) ?? 0);
              if (saved > 3 && saved < audio.duration - 3) audio.currentTime = saved;
            } catch {
              /* 没存过就从 0 开始。 */
            }
          }}
          onEnded={() => {
            setPlaying(false);
            if (autoNext && nextHref) {
              autoAdvance.current = true;
              router.push(nextHref);
            }
          }}
          onError={() => setPlaybackFailed(true)}
        />
      ) : null}

      {open ? (
        <div className={styles.ttsCard} role="region" aria-label="听书播放器">
          <div className={styles.ttsHead}>
            <Headphones size={16} strokeWidth={1.75} aria-hidden="true" />
            <div className={styles.ttsHeadText}>
              <div className={styles.ttsKicker}>第 {chapterNo} 章 · 听书</div>
              <div className={styles.ttsNow}>{title}</div>
            </div>
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => setOpen(false)}
              aria-label="收起播放器"
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>

          {audioUrl ? (
            <>
              <Slider
                label="播放进度"
                value={Math.min(current, Math.max(total, 1))}
                max={Math.max(total, 1)}
                step={0.5}
                showValue={false}
                format={(value) => clock(value)}
                onValueChange={(value) => {
                  if (audioRef.current) audioRef.current.currentTime = value;
                  setCurrent(value);
                }}
              />
              <div className={styles.ttsRow}>
                <span>{clock(current)}</span>
                <span>{clock(total)}</span>
              </div>
              <div className={styles.ttsControls}>
                <button
                  type="button"
                  className={styles.ttsSkip}
                  onClick={() => skip(-15)}
                  aria-label="后退 15 秒"
                >
                  <RotateCw size={14} strokeWidth={1.75} style={{ transform: "scaleX(-1)" }} />
                </button>
                <button
                  type="button"
                  className={styles.ttsPlay}
                  onClick={() => void toggle()}
                  aria-label={playing ? "暂停" : "播放"}
                >
                  {playing ? <Pause size={18} /> : <Play size={18} style={{ marginLeft: 2 }} />}
                </button>
                <button
                  type="button"
                  className={styles.ttsSkip}
                  onClick={() => skip(15)}
                  aria-label="前进 15 秒"
                >
                  <RotateCw size={14} strokeWidth={1.75} />
                </button>
              </div>
              <div className={styles.ttsRow}>
                <div className={styles.ttsTools}>
                  <AnimatePresence initial={false} mode="popLayout">
                    {tool === "rate" ? (
                      <motion.div key="rate-panel" className={styles.rateInline} {...reveal}>
                        <SegmentedControl
                          fullWidth
                          options={RATES.map((value) => ({ value: String(value), label: `${value}×` }))}
                          value={String(rate)}
                          onValueChange={(value) => {
                            setRate(Number(value));
                            setTool(null);
                          }}
                          label="播放速度"
                        />
                      </motion.div>
                    ) : (
                      <motion.button
                        key="rate-trigger"
                        type="button"
                        className={styles.toolButton}
                        onClick={() => setTool("rate")}
                        aria-label={`播放速度，当前 ${rate} 倍`}
                        {...fade}
                      >
                        {rate}×
                        <ChevronDown size={13} strokeWidth={1.8} aria-hidden="true" />
                      </motion.button>
                    )}
                  </AnimatePresence>
                  <AnimatePresence initial={false}>
                    {tool !== "rate" ? (
                      <motion.button
                        key="volume-trigger"
                        type="button"
                        className={styles.volumeButton}
                        onClick={() => setTool(tool === "volume" ? null : "volume")}
                        aria-expanded={tool === "volume"}
                        aria-label={muted ? "调节音量（已静音）" : "调节音量"}
                        {...fade}
                      >
                        {muted || volume === 0 ? (
                          <VolumeX size={17} strokeWidth={1.75} />
                        ) : (
                          <Volume2 size={17} strokeWidth={1.75} />
                        )}
                      </motion.button>
                    ) : null}
                  </AnimatePresence>
                  <AnimatePresence initial={false}>
                    {tool === "volume" ? (
                      <motion.div
                        key="volume-panel"
                        className={styles.volumeInline}
                        data-revealed={volumeRevealed || undefined}
                        onAnimationComplete={() => {
                          if (tool === "volume") setVolumeRevealed(true);
                        }}
                        {...reveal}
                      >
                        <Slider
                          hideLabel
                          label="音量"
                          value={muted ? 0 : Math.round(volume * 100)}
                          min={0}
                          max={100}
                          step={5}
                          format={(value) => `${value}%`}
                          onValueChange={(value) => {
                            setVolume(value / 100);
                            setMuted(value === 0);
                          }}
                        />
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </div>
                {tool === null ? (
                  <span className={styles.autoNext}>
                    <span>自动续听</span>
                    <Switch checked={autoNext} onCheckedChange={onAutoNextChange} aria-label="自动播下一章" />
                  </span>
                ) : null}
              </div>
            </>
          ) : (
            <div className={styles.ttsEmptyBlock}>
              <p className={styles.ttsEmpty}>
                {generating
                  ? "本章音频正在合成，完成后刷新页面即可收听。"
                  : failedStatus
                    ? canRequest
                      ? "上次合成没有成功，可以重新生成。"
                      : "本章音频暂不可用，作者重新生成后可收听。"
                    : playbackFailed
                      ? "音频加载失败，请稍后重试。"
                      : "本章还没有听书音频。"}
              </p>
              {failedStatus && canRequest && errorDetail ? (
                <p className={styles.ttsEmpty}>失败原因：{errorDetail}</p>
              ) : null}
              {generating ? (
                <Button size="sm" variant="ghost" onClick={() => router.refresh()}>
                  <Loader2 size={14} strokeWidth={1.75} />
                  刷新状态
                </Button>
              ) : canRequest ? (
                <Button size="sm" loading={queuing} onClick={() => void requestAudio()}>
                  <Sparkles size={14} strokeWidth={1.75} />
                  {failedStatus ? "重新生成" : "生成听书"}
                </Button>
              ) : failedStatus ? (
                <p className={styles.switchHint}>作者重新生成后即可收听。</p>
              ) : (
                <p className={styles.switchHint}>作者生成音频后即可收听。</p>
              )}
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          className={styles.ttsPill}
          onClick={() => setOpen(true)}
          aria-label="打开听书"
        >
          {playing ? <Pause size={16} strokeWidth={1.75} /> : <Headphones size={16} strokeWidth={1.75} />}
          <span>{playing ? `第 ${chapterNo} 章 · ${clock(current)}` : "听书"}</span>
        </button>
      )}
    </div>
  );
}
