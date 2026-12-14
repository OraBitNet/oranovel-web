/** `13800138000` → `138****8000`。仅用于展示，服务端仍存完整号码。 */
export function maskPhone(phone: string): string {
  const value = phone.trim();
  if (value.length !== 11) return value;
  return `${value.slice(0, 3)}****${value.slice(7)}`;
}
