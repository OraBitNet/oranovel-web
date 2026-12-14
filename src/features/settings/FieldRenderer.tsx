"use client";

import type { SchemaField } from "@/lib/api/types";
import { Input } from "@/components/arc/input/input";
import { ColorPicker } from "@/components/arc/color-picker/color-picker";
import { Textarea } from "@/components/arc/textarea/textarea";
import { NumberField } from "@/components/arc/number-field/number-field";
import { Select } from "@/components/arc/select/select";
import { Switch } from "@/components/arc/switch/switch";
import { Alert } from "@/components/arc/alert/alert";

import { MoneyField } from "./fields/MoneyField";
import { ListField } from "./ListField";
import { SecretField } from "./fields/SecretField";
import { useTheme } from "@/lib/admin/theme";

interface FieldRendererProps {
  field: SchemaField;
  id: string;
  value: unknown;
  error?: string;
  onChange: (value: unknown) => void;
}

/**
 * Map one server schema field to an Arc control.
 *
 * Only the seven types the server actually emits are handled; anything else
 * falls back to a text input rather than disappearing.
 */
export function FieldRenderer({ field, id, value, error, onChange }: FieldRendererProps) {
  const label = field.label;
  // 取色器的对比度读数需要一个真实底色；用主题的实际表面色，别写死白。
  const theme = useTheme();

  switch (field.type) {
    case "switch":
      return (
        <div className="form-row">
          <div>
            <p className="form-row-label">{label}</p>
            {field.help ? <p className="form-row-help">{field.help}</p> : null}
          </div>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Switch
              checked={Boolean(value)}
              onCheckedChange={(checked) => onChange(checked)}
              aria-label={label}
            />
          </div>
        </div>
      );

    case "list":
      return (
        <ListField
          field={field}
          value={value}
          onChange={(next) => onChange(next)}
        />
      );

    case "alert":
      return (
        <div className="form-row form-row-stack">
          <Alert tone="info" title={label || "说明"}>
            {field.help ?? ""}
          </Alert>
        </div>
      );

    case "color":
      return (
        <div className="form-row">
          <div>
            <p className="form-row-label">{label}</p>
            {field.help ? <p className="form-row-help">{field.help}</p> : null}
          </div>
          <div className="row" style={{ justifyContent: "flex-start" }}>
            <ColorPicker
              label={label}
              value={String(value ?? field.default ?? "#059669")}
              onValueChange={(hex) => onChange(hex)}
              background={theme === "dark" ? "#262626" : "#FFFFFF"}
            />
          </div>
        </div>
      );

    case "select": {
      const options = (field.options ?? []).map((o) => ({
        value: String(o.value),
        label: o.label,
      }));
      return (
        <div className="form-row">
          <div>
            <p className="form-row-label">{label}</p>
            {field.help ? <p className="form-row-help">{field.help}</p> : null}
          </div>
          <Select
            label={label}
            options={options}
            value={value === undefined || value === null ? undefined : String(value)}
            onValueChange={(next) => onChange(next)}
          />
        </div>
      );
    }

    case "number":
      return (
        <div className="form-row">
          <div>
            <p className="form-row-label">{label}</p>
            {field.help ? <p className="form-row-help">{field.help}</p> : null}
          </div>
          <NumberField
            id={id}
            label={label}
            value={Number(value ?? field.default ?? 0)}
            min={field.min}
            max={field.max}
            step={field.step ?? 1}
            suffix={field.suffix}
            onValueChange={(next) => onChange(next)}
          />
        </div>
      );

    case "money":
      return (
        <div className="form-row">
          <div>
            <p className="form-row-label">{label}</p>
            {field.help ? <p className="form-row-help">{field.help}</p> : null}
          </div>
          <MoneyField
            id={id}
            label={label}
            value={value}
            min={field.min}
            max={field.max}
            onChange={(next) => onChange(next)}
          />
        </div>
      );

    case "textarea":
      return (
        <div className="form-row form-row-stack">
          <Textarea
            id={id}
            label={label}
            description={field.help}
            rows={field.rows || 4}
            value={String(value ?? "")}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      );

    case "input":
    default:
      if (field.secret) {
        return (
          <div className="form-row form-row-stack">
            <SecretField
              id={id}
              label={label}
              description={field.help}
              value={String(value ?? "")}
              placeholder={field.placeholder}
              error={error}
              onChange={(next) => onChange(next)}
            />
          </div>
        );
      }
      return (
        <div className="form-row form-row-stack">
          <Input
            id={id}
            label={label}
            description={field.help}
            placeholder={field.placeholder}
            value={String(value ?? "")}
            error={error}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      );
  }
}
