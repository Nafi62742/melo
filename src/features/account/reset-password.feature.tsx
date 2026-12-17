'use client';

/**
 * `/account/reset-password?token=…`: the page the reset email links to. The customer types a new
 * password twice; on success the server signs them in.
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound } from 'lucide-react';
import { useI18n } from '@/core/i18n/i18n.context';
import { localizeMessage } from '@/core/i18n/localize-message';
import { customerService } from '@/core/services/customer.service';
import { PASSWORD_MAX, validateNewPassword } from '@/core/utils/customer-validation.util';
import { FieldLabel, FieldMessage, fieldInputClass } from '@/shared/form-field/form-field.component';

export function ResetPasswordFeature() {
  const { t } = useI18n();
  const token = useSearchParams().get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const pwProblem = validateNewPassword(password);
    const confirmProblem = !pwProblem && confirm !== password ? t.account.passwordsDontMatch : null;
    setPasswordError(pwProblem);
    setConfirmError(confirmProblem);
    setFormError(null);
    if (pwProblem || confirmProblem) {
      document.getElementById(pwProblem ? 'reset-password' : 'reset-confirm')?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const result = await customerService.resetPassword(token, password);
      if (result.ok) {
        setDone(true);
        return;
      }
      if (result.fieldErrors?.password) setPasswordError(result.fieldErrors.password);
      else setFormError(result.error ?? t.account.somethingWrong);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-16">
      <section className="rounded-xl border border-line bg-white p-5 shadow-sm sm:p-8">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft/60 text-accent-strong">
            <KeyRound className="h-4 w-4" />
          </div>
          <div>
            <h1 className="font-serif-display text-xl font-medium text-ink sm:text-2xl">{t.account.resetTitle}</h1>
            <p className="mt-1 text-sm text-ink-muted">{t.account.resetDesc}</p>
          </div>
        </div>

        {!token ? (
          <div className="mt-6 space-y-4 text-sm">
            <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{t.account.resetMissingToken}</span>
            </p>
            <Link href="/account" className="boutique-btn-primary flex w-full items-center justify-center py-3.5">
              {t.account.requestNewLink}
            </Link>
          </div>
        ) : done ? (
          <div role="status" className="mt-6 space-y-4 text-sm">
            <p className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{t.account.resetDone}</span>
            </p>
            <Link href="/account" className="boutique-btn-primary flex w-full items-center justify-center py-3.5">
              {t.account.myAccount}
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-6 space-y-5">
            <div>
              <FieldLabel htmlFor="reset-password" required>
                {t.account.newPassword}
              </FieldLabel>
              <div className="relative">
                <input
                  id="reset-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  maxLength={PASSWORD_MAX}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  placeholder={t.account.newPasswordPlaceholder}
                  aria-invalid={!!passwordError}
                  aria-describedby="reset-password-msg"
                  className={fieldInputClass(!!passwordError, 'pr-11')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? t.account.hidePassword : t.account.showPassword}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-ink-subtle transition hover:text-ink"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <FieldMessage id="reset-password-msg" error={passwordError} hint={t.account.passwordHint} />
            </div>

            <div>
              <FieldLabel htmlFor="reset-confirm" required>
                {t.account.confirmPassword}
              </FieldLabel>
              <input
                id="reset-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                maxLength={PASSWORD_MAX}
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  if (confirmError) setConfirmError(null);
                }}
                placeholder={t.account.confirmPlaceholder}
                aria-invalid={!!confirmError}
                aria-describedby={confirmError ? 'reset-confirm-msg' : undefined}
                className={fieldInputClass(!!confirmError)}
              />
              <FieldMessage id="reset-confirm-msg" error={confirmError} />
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
              <KeyRound className="h-4 w-4" />
              <span>{submitting ? t.account.pleaseWait : t.account.resetButton}</span>
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
