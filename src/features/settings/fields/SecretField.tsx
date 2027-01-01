"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

import { Button } from "@/components/uiora/button/button";
import { Input } from "@/components/uiora/input/input";

export const CLEAR_SECRET = "__JIO_CLEAR_SECRET__";

interface SecretFieldProps {
  id: string;
  label: string;
  description?: string;
  value: string;
  placeholder?: string;
  error?: string;
  onChange: (value: string) => void;
}

/**
 * A secret setting.
 *
 * The server sends "***" when a value is stored. We render an empty control
 * with a note rather than a masked value, and a clear button that sets the
 * sentinel the save handler lifts into `__clear_secrets`.
 *
 * The input stays type="text" with -webkit-text-security. A settings page full
 * of type="password" inputs makes Chrome treat the whole page as a login form
 * and autofill unrelated fields; the old Vue admin hit exactly that.
 *
 * uiora's Input has no trailing slot, so the reveal and clear controls are
 * positioned inside the field's own box: the wrapper is relative, the buttons
 * sit at its right edge, and the input reserves room for them with padding so
 * typed text never runs underneath.
 */
export function SecretField({
  id,
  label,
  description,
  value,
  placeholder,
  error,
  onChange,
}: SecretFieldProps) {
  const [reveal, setReveal] = useState(false);
  const configured = value === "***";
  const cleared = value === CLEAR_SECRET;
  const shown = configured || cleared ? "" : value;
  const actionCount = configured ? 2 : 1;
  const inset = actionCount * 2.25 + 0.5;

  return (
    <div className="secret-field">
      <div className="secret-field-control">
        <Input
          id={id}
          label={label}
          type="text"
          value={shown}
          autoComplete="off"
          spellCheck={false}
          data-1p-ignore
          data-lpignore="true"
          data-form-type="other"
          description={description}
          placeholder={configured ? "已配置，留空保持不变" : placeholder ?? "未配置"}
          error={error}
          onChange={(e) => onChange(e.target.value)}
          style={
            {
              paddingInlineEnd: `${inset}rem`,
              ...(reveal ? {} : { WebkitTextSecurity: "disc" }),
            } as React.CSSProperties
          }
        />
        <div className="secret-field-actions">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setReveal((v) => !v)}
            aria-label={reveal ? "隐藏输入" : "显示输入"}
            title={reveal ? "隐藏输入" : "显示输入"}
          >
            {reveal ? (
              <EyeOff size={16} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Eye size={16} strokeWidth={1.75} aria-hidden="true" />
            )}
          </Button>
          {configured ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onChange(CLEAR_SECRET)}
              aria-label="清除已保存的值"
              title="清除已保存的值"
            >
              <span aria-hidden="true">清除</span>
            </Button>
          ) : null}
        </div>
      </div>
      {cleared ? <p className="form-row-help">保存后将清除已存储的值。</p> : null}
    </div>
  );
}
