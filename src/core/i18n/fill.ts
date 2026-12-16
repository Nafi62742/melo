/**
 * Puts values into a translated phrase: `fill('Order {num} cancelled', { num: 'MELO-1' })`.
 * Unknown `{names}` are left as they are, so a missing value is visible instead of silently empty.
 */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match,
  );
}
