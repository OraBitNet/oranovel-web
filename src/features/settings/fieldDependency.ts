import type { SchemaDependency, SchemaField } from "@/lib/api/types";

/** Evaluate a field's `dependsOn` against the current form values. */
export function matchDependsOn(
  dep: SchemaDependency | undefined,
  values: Record<string, unknown>,
): boolean {
  if (!dep) return true;
  // `all` 是 AND 条件组：开关 + 服务商这类组合必须全部满足才显示。
  if (dep.all?.length) return dep.all.every((item) => matchDependsOn(item, values));
  if (!dep.key) return true;
  const current = values[dep.key];
  const expected = dep.value;
  switch (dep.operator) {
    case "neq":
      return String(current) !== String(expected);
    case "truthy":
      return Boolean(current);
    case "falsy":
      return !current;
    case "not_empty":
      return current !== undefined && current !== null && current !== "";
    case "empty":
      return current === undefined || current === null || current === "";
    case "values":
      return Array.isArray(expected) && expected.map(String).includes(String(current));
    case "not":
      return String(current) !== String(expected);
    default:
      return String(current) === String(expected);
  }
}

/** True when the field should render for the current values. */
export function isFieldVisible(field: SchemaField, values: Record<string, unknown>): boolean {
  return matchDependsOn(field.dependsOn, values);
}

/** A deep equality check used for dirty-state detection. */
export function sameValues(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    const va = a[key];
    const vb = b[key];
    if (JSON.stringify(va) !== JSON.stringify(vb)) return false;
  }
  return true;
}
