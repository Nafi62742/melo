import React from 'react';
import { AlertCircle } from 'lucide-react';
import { useI18n } from '@/core/i18n/i18n.context';
import { localizeMessage } from '@/core/i18n/localize-message';

/**
 * Shared form pieces for the customer pages (checkout, account, order tracking).
 * Inputs use 16px text on phones so iOS Safari does not zoom in on focus.
 */

const INPUT_BASE =
  'w-full rounded-md border bg-white px-3.5 py-2.5 text-base sm:text-sm text-ink placeholder:text-ink-subtle transition focus:outline-none focus:ring-2';

/** Returns Tailwind classes for text inputs/textareas, switching border and ring styles on error. */
export function fieldInputClass(hasError = false, extra = ''): string {
  const state = hasError
    ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-200'
    : 'border-line-strong focus:border-accent focus:ring-accent/20';
  return `${INPUT_BASE} ${state} ${extra}`.trim();
}

/** Renders a field label with optional required asterisk (stripping trailing `*` from translations), note, and char count. */
export function FieldLabel({
  htmlFor,
  children,
  required = false,
  optional,
  count,
}: {
  htmlFor?: string;
  children: React.ReactNode;
  required?: boolean;
  /** Short note shown after the label, e.g. "Optional". */
  optional?: string;
  /** Character counter shown on the right, e.g. "12/30". */
  count?: string;
}) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-3">
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink">
        {/* Some translated labels already end in "*"; the marker below replaces it. */}
        {typeof children === 'string' ? children.replace(/\s*\*+\s*$/, '') : children}
        {required && <span className="ml-0.5 text-rose-600">*</span>}
        {optional && <span className="ml-1.5 text-xs font-normal text-ink-subtle">{optional}</span>}
      </label>
      {count && <span className="shrink-0 text-[11px] tabular-nums text-ink-subtle">{count}</span>}
    </div>
  );
}

/** Renders a validation error alert or helper hint below a form field. */
export function FieldMessage({ id, error, hint }: { id?: string; error?: string | null; hint?: string }) {
  const { t } = useI18n();
  if (error) {
    return (
      <p id={id} role="alert" className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-rose-600">
        <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
        <span>{localizeMessage(error, t)}</span>
      </p>
    );
  }
  if (hint) return <p id={id} className="mt-1.5 text-xs text-ink-subtle">{hint}</p>;
  return null;
}

/** Two or more equal-width tabs on a soft track (sign in / create account). */
export function SegmentedTabs<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="grid gap-1 rounded-lg bg-muted p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`cursor-pointer rounded-md px-3 py-2 text-sm font-semibold transition ${
              active ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/** A selectable card used for delivery zones. */
export function ChoiceCard({
  selected,
  onSelect,
  title,
  aside,
}: {
  selected: boolean;
  onSelect: () => void;
  title: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex w-full cursor-pointer items-center gap-3 rounded-lg border p-3.5 text-left transition ${
        selected
          ? 'border-accent bg-accent-soft/30 ring-1 ring-accent'
          : 'border-line bg-white hover:border-line-strong'
      }`}
    >
      <span
        aria-hidden="true"
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
          selected ? 'border-accent-strong' : 'border-line-strong'
        }`}
      >
        {selected && <span className="h-2 w-2 rounded-full bg-accent-strong" />}
      </span>
      <span className="min-w-0 flex-1 text-sm font-semibold text-ink">{title}</span>
      {aside && <span className="shrink-0 text-sm">{aside}</span>}
    </button>
  );
}
