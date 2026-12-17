'use client';

/**
 * "Forgot password?" step of the sign-in form: asks for the account's email or mobile number and
 * emails a reset link. The answer is the same whether or not an account matched.
 */
import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, MailCheck, Send } from 'lucide-react';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';
import { localizeMessage } from '@/core/i18n/localize-message';
import { customerService } from '@/core/services/customer.service';
import { LOGIN_ID_MAX, PASSWORD_RESET_MINUTES, validateLoginId } from '@/core/utils/customer-validation.util';
import { FieldLabel, FieldMessage, fieldInputClass } from '@/shared/form-field/form-field.component';

type Outcome = { kind: 'sent'; devLink?: string } | { kind: 'offline' } | { kind: 'unavailable' };

export function ForgotPasswordPanel({
  idPrefix,
  initialIdentifier,
  onBack,
}: {
  idPrefix: string;
  /** What the customer had typed in the sign-in field, so they don't type it twice. */
  initialIdentifier: string;
  onBack: () => void;
}) {
  const { t, language } = useI18n();
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const inputId = `${idPrefix}-forgot-identifier`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const problem = validateLoginId(identifier);
    setError(problem);
    setFormError(null);
    if (problem) {
      document.getElementById(inputId)?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const result = await customerService.requestPasswordReset(identifier, language);
      if (result.status === 'sent') setOutcome({ kind: 'sent', devLink: result.devLink });
      else if (result.status === 'offline') setOutcome({ kind: 'offline' });
      else if (result.status === 'unavailable') setOutcome({ kind: 'unavailable' });
      else setFormError(result.error ?? t.account.somethingWrong);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-ink-muted transition hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{t.account.backToSignIn}</span>
      </button>

      <h3 className="mt-4 font-serif-display text-xl font-medium text-ink">{t.account.forgotTitle}</h3>

      {outcome ? (
        <div role="status" className="mt-4 space-y-3 text-sm">
          {outcome.kind === 'sent' ? (
            <>
              <p className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{fill(t.account.forgotSent, { minutes: PASSWORD_RESET_MINUTES })}</span>
              </p>
              <p className="text-ink-muted">{t.account.forgotNoEmail}</p>
              {outcome.devLink && (
                <p className="rounded-lg bg-muted p-3 text-xs text-ink-muted">
                  {t.account.devResetLink}{' '}
                  <a href={outcome.devLink} className="font-semibold text-ink underline wrap-anywhere">
                    {outcome.devLink}
                  </a>
                </p>
              )}
            </>
          ) : (
            <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{outcome.kind === 'offline' ? t.account.forgotOffline : t.account.forgotUnavailable}</span>
            </p>
          )}
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-2 space-y-5">
          <p className="text-sm text-ink-muted">{t.account.forgotDesc}</p>
          <div>
            <FieldLabel htmlFor={inputId} required>
              {t.account.loginId}
            </FieldLabel>
            <input
              id={inputId}
              type="text"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={LOGIN_ID_MAX}
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                if (error) setError(null);
              }}
              placeholder={t.account.loginIdPlaceholder}
              aria-invalid={!!error}
              aria-describedby={error ? `${inputId}-msg` : undefined}
              className={fieldInputClass(!!error)}
            />
            <FieldMessage id={`${inputId}-msg`} error={error} />
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{localizeMessage(formError, t)}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="boutique-btn-primary flex w-full cursor-pointer items-center justify-center gap-2 py-3.5 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span>{submitting ? t.account.pleaseWait : t.account.forgotSend}</span>
          </button>
        </form>
      )}
    </div>
  );
}
