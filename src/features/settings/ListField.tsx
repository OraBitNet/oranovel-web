"use client";

import type { SchemaField } from "@/lib/api/types";
import { OrderedRows } from "@/components/admin/OrderedRows";
import { Button as UioraButton } from "@/components/uiora/button/button";
import { FieldRenderer } from "./FieldRenderer";

interface ListFieldProps {
  field: SchemaField;
  value: unknown;
  onChange: (value: unknown[]) => void;
}

/** A stable-enough key for an entry that has no id of its own: its position plus the text it holds. */
type Entry = Record<string, unknown>;

function asEntries(value: unknown): Entry[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is Entry => typeof entry === "object" && entry !== null);
}

function textOf(entry: Entry, key: string): string {
  const value = entry[key];
  if (value === null || value === undefined) return "";
  return String(value);
}

/**
 * The `list` field type: an ordered list of structured entries where each entry
 * expands to edit its own fields. Used by announcements today and by any future
 * settings list that needs order plus editing.
 *
 * Entries carry no server id, so a drag is keyed by position: `OrderedRows`
 * reports the new order and the array is written back as-is.
 */
export function ListField({ field, value, onChange }: ListFieldProps) {
  const entries = asEntries(value);
  const children = field.fields ?? [];

  const setEntry = (index: number, patch: Entry) => {
    const next = entries.map((entry, i) => (i === index ? { ...entry, ...patch } : entry));
    onChange(next);
  };

  const items = entries.map((entry, index) => {
    const summaryField = children.find((child) => child.type === "input" || child.type === "textarea");
    const title = textOf(entry, "text") || textOf(entry, summaryField?.key ?? "") || `第 ${index + 1} 条`;
    const toggle = children.find((child) => child.type === "switch");
    const enabled = toggle ? Boolean(entry[toggle.key] ?? toggle.default ?? true) : true;
    return {
      id: String(index),
      title: title,
      detail: enabled ? undefined : "已停用",
      trailing: (
        <span className={`badge ${enabled ? "badge-success" : ""}`.trim()}>{enabled ? "启用" : "停用"}</span>
      ),
      body: (
        <div className="stack">
          {children.map((child) => (
            <FieldRenderer
              key={child.key}
              field={child}
              id={`${field.key}-${index}-${child.key}`}
              value={entry[child.key]}
              onChange={(nextValue) => setEntry(index, { [child.key]: nextValue })}
            />
          ))}
          <div className="ordered-row-actions">
            <UioraButton
              variant="ghost"
              onClick={() => onChange(entries.filter((_, i) => i !== index))}
            >
              删除这条
            </UioraButton>
          </div>
        </div>
      ),
    };
  });

  return (
    <div className="form-row form-row-stack">
      <p className="form-row-label">{field.label}</p>
      {field.help ? <p className="form-row-help">{field.help}</p> : null}
      <OrderedRows
        items={items}
        label={field.label}
        onReorder={(next) => onChange(next.map((item) => entries[Number(item.id)]))}
        empty={<p className="form-row-help">还没有条目，点下方按钮添加。</p>}
      />
      <div className="row" style={{ marginTop: "var(--space-3)" }}>
        <UioraButton
          variant="secondary"
          size="sm"
          onClick={() => {
            const blank: Entry = {};
            for (const child of children) {
              if (child.default !== undefined) blank[child.key] = child.default;
            }
            onChange([...entries, blank]);
          }}
        >
          添加一条
        </UioraButton>
      </div>
    </div>
  );
}
