"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { Combobox } from "@/components/arc/combobox/combobox";
import { settingsApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import { useAppToast } from "@/lib/toast/app-toast";
import type { TtsVoiceCatalog, TtsVoiceItem } from "@/lib/api/types";
import type { IntegrationSectionProps } from "./IntegrationSections";

/**
 * 听书配置自检：获取官方音色 + 试听。
 *
 * 官方音色接口各家不统一，所以只对已适配的服务商提供「获取」：
 * OpenAI（固定枚举）、StepFun / Azure / ElevenLabs（官方目录）、MiniMax（常用
 * 系统音色）。火山引擎没有公开目录，提示手动填写 voice_type，再用试听确认。
 */

/** 不同服务商的音色写在各自的表单字段里。 */
const VOICE_KEY: Record<string, string> = {
  openai_compatible: "voice",
  azure: "azure_voice",
  elevenlabs: "elevenlabs_voice",
  minimax: "minimax_voice",
  volcano: "volcano_voice",
  mimo: "mimo_voice",
};

export function TtsPreviewSection({ values, setValue }: IntegrationSectionProps) {
  const toast = useAppToast();
  const [pending, setPending] = useState(false);
  const [loadingVoices, setLoadingVoices] = useState(false);
  // 目录跟着服务商走：记录它是为哪个 provider 拉的，切换 provider 后自动失效，
  // 避免把别家的音色写进当前字段。
  const [voiceCatalog, setVoiceCatalog] = useState<{
    provider: string;
    data: TtsVoiceCatalog;
  } | null>(null);
  const [src, setSrc] = useState("");
  const [message, setMessage] = useState<{
    tone: "success" | "danger";
    title: string;
    text: string;
  } | null>(null);
  const srcRef = useRef("");

  const enabled = values.enabled === true || values.enabled === "true";
  const provider = String(values.provider ?? "openai_compatible");
  const voiceKey = VOICE_KEY[provider] ?? "voice";
  const voice = String(values[voiceKey] ?? "");
  const catalog = voiceCatalog?.provider === provider ? voiceCatalog.data : null;
  const items = useMemo(() => catalog?.items ?? [], [catalog]);
  const selected = items.find((item) => item.id === voice);

  const options = useMemo(
    () =>
      items.map((item: TtsVoiceItem) => ({
        value: item.id,
        label: item.name && item.name !== item.id ? `${item.name}（${item.id}）` : item.id,
        keywords: [item.id, item.description, item.scene].filter(
          (value): value is string => Boolean(value),
        ),
      })),
    [items],
  );

  useEffect(
    () => () => {
      if (srcRef.current) URL.revokeObjectURL(srcRef.current);
    },
    [],
  );

  const loadVoices = async () => {
    const requestedFor = provider;
    setLoadingVoices(true);
    setVoiceCatalog(null);
    try {
      const res = await settingsApi.listTTSVoices(values);
      setVoiceCatalog({ provider: requestedFor, data: res.data });
    } catch (err) {
      setVoiceCatalog({
        provider: requestedFor,
        data: {
          supported: false,
          hint: apiErrorMessage(err, "读取官方音色失败，请稍后重试。"),
        },
      });
    } finally {
      setLoadingVoices(false);
    }
  };

  const preview = async () => {
    setPending(true);
    setMessage(null);
    try {
      const blob = await settingsApi.previewTTS(values);
      if (srcRef.current) URL.revokeObjectURL(srcRef.current);
      const url = URL.createObjectURL(blob);
      srcRef.current = url;
      setSrc(url);
      toast.success(
        "试听已生成",
        "听到的是当前表单配置合成的样音，保存后对章节生成生效。",
      );
    } catch (err) {
      setSrc("");
      setMessage({ tone: "danger", title: "试听失败", text: apiErrorMessage(err) });
    } finally {
      setPending(false);
    }
  };
  return (
    <section className="form-section">
      <h2>音色与试听</h2>
      <p className="form-section-desc">
        用上方表单里的当前值（含未保存的改动）获取官方音色或合成一句话。地址、Key、模型或音色填错时，服务商的错误会直接显示在这里，不用等作者生成章节才发现。
      </p>
      <div className="form-group form-group-open">
        <div className="form-row form-row-stack">
          <div>
            <p className="form-row-label">官方音色</p>
            <p className="form-row-help">
              {catalog?.supported
                ? `来源：${catalog.label ?? "服务商官方目录"}。选择后只改表单草稿，保存后生效。`
                : "音色接口各家不同：OpenAI（固定枚举）、StepFun、Azure、ElevenLabs、MiniMax、MiMo 可直接获取；火山引擎请填控制台里的 voice_type。API Key 为掩码时沿用已保存的值。"}
            </p>
          </div>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Button
              variant="secondary"
              loading={loadingVoices}
              disabled={!enabled || loadingVoices}
              onClick={() => void loadVoices()}
            >
              获取官方音色
            </Button>
            <Button
              variant="secondary"
              loading={pending}
              disabled={!enabled || pending}
              onClick={() => void preview()}
            >
              试听当前配置
            </Button>
          </div>

          {catalog?.supported ? (
            items.length > 0 ? (
              <>
                <Combobox
                  label="从官方目录选择"
                  options={options}
                  value={voice}
                  onValueChange={(next) => setValue?.(voiceKey, next)}
                  description={catalog.label}
                  placeholder="搜索音色名称、描述或场景"
                  emptyMessage="没有匹配的音色"
                  placement="top"
                />
                {selected ? (
                  <p className="form-row-help">
                    {selected.name}
                    {selected.description ? `，${selected.description}` : ""}
                    {selected.scene ? `。推荐场景：${selected.scene}` : ""}
                  </p>
                ) : null}
              </>
            ) : (
              <Alert tone="info" title="官方目录没有返回音色">
                请手动填写音色 ID，或用试听确认配置。
              </Alert>
            )
          ) : catalog ? (
            <Alert tone="info" title="未适配音色目录">
              {catalog.hint ?? "该服务商没有可用的官方音色目录，请手动填写音色 ID。"}
            </Alert>
          ) : null}

          {src ? <audio controls autoPlay src={src} style={{ width: "100%" }} /> : null}
          {message ? (
            <Alert tone={message.tone} title={message.title}>
              {message.text}
            </Alert>
          ) : null}
        </div>
      </div>
    </section>
  );
}
