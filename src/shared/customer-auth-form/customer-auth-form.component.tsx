'use client';

/**
 * Shared customer sign-in and registration form used by `/account` and `/checkout`.
 * Validates fields via `customer-validation.util` on blur/submit and authenticates via `customerService`.
 */

import React, { useState } from 'react';
import { AlertCircle, Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { CustomerProfile } from '@/core/models/customer.model';
import { DeliveryZone } from '@/core/models/order.model';
import { customerService } from '@/core/services/customer.service';
import { adminService } from '@/core/services/admin.service';
import { useI18n } from '@/core/i18n/i18n.context';
import { ForgotPasswordPanel } from './forgot-password-panel.component';
import { localizeMessage } from '@/core/i18n/localize-message';
import { useDeliverySettings } from '@/core/services/delivery-settings.service';
import {
  ADDRESS_MAX,
  EMAIL_MAX,
  LOGIN_ID_MAX,
  NAME_MAX,
  PASSWORD_MAX,
  hasErrors,
  sanitizePhoneInput,
  toAsciiDigits,
  validateAddress,
  validateEmail,
  validateFullName,
  validateLoginId,
  validateLoginPassword,
  validateNewPassword,
  validatePhone,
  validateLogin,
  validateRegistration,
} from '@/core/utils/customer-validation.util';
import {
  ChoiceCard,
  FieldLabel,
  FieldMessage,
  SegmentedTabs,
  fieldInputClass,
} from '@/shared/form-field/form-field.component';

/** Active tab mode for `CustomerAuthForm`. */
export type AuthMode = 'login' | 'register';

type Field = 'identifier' | 'password' | 'fullName' | 'phone' | 'email' | 'address';
type Errors = Partial<Record<Field, string>>;

/** The order fields appear in, used to focus the first one with an error. */
const FIELD_ORDER: Field[] = ['fullName', 'identifier', 'phone', 'password', 'email', 'address'];

const withoutParenthetical = (label: string) => label.replace(/\s*\([^)]*\)\s*$/, '');

/**
 * Sign-in and registration form shared by the account page and checkout.
 * Checks each field when it loses focus and again on submit; the server repeats the checks.
 */
export function CustomerAuthForm({
  mode,
  onModeChange,
  onAuthenticated,
  idPrefix,
  submitLabels,
  demoLogin,
}: {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  onAuthenticated: (customer: CustomerProfile, mode: AuthMode) => void;
  /** Keeps input ids unique when the form appears on more than one page. */
  idPrefix: string;
  submitLabels?: Partial<Record<AuthMode, string>>;
  /** Development only: one-tap sign-in with the shared demo account. */
  demoLogin?: { identifier: string; password: string; label: string };
}) {
  const { t } = useI18n();
  const delivery = useDeliverySettings();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [zone, setZone] = useState<DeliveryZone>('inside_dhaka');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);

  const isRegister = mode === 'register';
  const id = (field: string) => `${idPrefix}-${field}`;

  const switchMode = (next: AuthMode) => {
    setErrors({});
    setFormError(null);
    setPassword('');
    setForgotOpen(false);
    onModeChange(next);
  };

  const setFieldError = (field: Field, error: string | null) =>
    setErrors((prev) => {
      if ((prev[field] ?? null) === error) return prev;
      const next = { ...prev };
      if (error) next[field] = error;
      else delete next[field];
      return next;
    });

  const validators: Record<Field, () => string | null> = {
    identifier: () => validateLoginId(identifier),
    password: () => (isRegister ? validateNewPassword(password) : validateLoginPassword(password)),
    fullName: () => validateFullName(fullName),
    phone: () => validatePhone(phone),
    email: () => validateEmail(email),
    address: () => validateAddress(address),
  };

  /** Checks a field when it loses focus, but only once something was typed in it. */
  const onBlur = (field: Field, value: string) => () => {
    if (value) setFieldError(field, validators[field]());
  };

  /** Clears a field's error as soon as the customer edits it. */
  const onEdit = (field: Field, setter: (v: string) => void) => (value: string) => {
    setter(value);
    if (errors[field]) setFieldError(field, null);
    if (formError) setFormError(null);
  };

  const focusFirstError = (found: Errors) => {
    const first = FIELD_ORDER.find((f) => found[f]);
    if (first) document.getElementById(id(first))?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    if (adminService.isAuthenticated()) {
      setFormError(t.account.adminSignedIn);
      return;
    }

    const found: Errors = isRegister
      ? validateRegistration({ fullName, phone, password, email, address })
      : validateLogin({ identifier, password });
    setErrors(found);
    if (hasErrors(found)) {
      focusFirstError(found);
      return;
    }

    setSubmitting(true);
    try {
      const result = isRegister
        ? await customerService.register({
            fullName,
            phone,
            password,
            email: email.trim() || undefined,
            defaultAddress: address,
            deliveryZone: zone,
          })
        : await customerService.login(identifier, password);

      if (result.ok) {
        setPassword('');
        onAuthenticated(result.customer, mode);
        return;
      }
      const serverErrors = (result.fieldErrors ?? {}) as Errors;
      setErrors(serverErrors);
      setFormError(result.error ?? (hasErrors(serverErrors) ? null : t.account.fixErrors));
      focusFirstError(serverErrors);
    } catch {
      setFormError(t.account.somethingWrong);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async () => {
    if (!demoLogin || submitting) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const result = await customerService.login(demoLogin.identifier, demoLogin.password);
      if (result.ok) onAuthenticated(result.customer, 'login');
      else setFormError(result.error ?? t.account.demoFailed);
    } finally {
      setSubmitting(false);
    }
  };

  if (forgotOpen && !isRegister) {
    return (
      <ForgotPasswordPanel
        idPrefix={idPrefix}
        initialIdentifier={identifier}
        onBack={() => setForgotOpen(false)}
      />
    );
  }

  return (
    <div>
      <SegmentedTabs
        label={t.account.accountTabs}
        value={mode}
        onChange={switchMode}
        options={[
          { value: 'login', label: t.account.signIn },
          { value: 'register', label: t.account.register },
        ]}
      />

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-6 space-y-5">
        {isRegister && (
          <div>
            <FieldLabel htmlFor={id('fullName')} required count={`${fullName.length}/${NAME_MAX}`}>
              {t.account.fullName}
            </FieldLabel>
            <input
              id={id('fullName')}
              type="text"
              autoComplete="name"
              autoCapitalize="words"
              maxLength={NAME_MAX}
              value={fullName}
              onChange={(e) => onEdit('fullName', setFullName)(e.target.value)}
              onBlur={onBlur('fullName', fullName)}
              placeholder={t.account.fullNamePlaceholder}
              aria-invalid={!!errors.fullName}
              aria-describedby={errors.fullName ? `${id('fullName')}-msg` : undefined}
              className={fieldInputClass(!!errors.fullName)}
            />
            <FieldMessage id={`${id('fullName')}-msg`} error={errors.fullName} />
          </div>
        )}

        {isRegister ? (
          <div>
            <FieldLabel htmlFor={id('phone')} required>
              {t.account.mobileNumber}
            </FieldLabel>
            <input
              id={id('phone')}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={14}
              value={phone}
              onChange={(e) => onEdit('phone', setPhone)(sanitizePhoneInput(e.target.value))}
              onBlur={onBlur('phone', phone)}
              placeholder={t.account.mobilePlaceholder}
              aria-invalid={!!errors.phone}
              aria-describedby={`${id('phone')}-msg`}
              className={fieldInputClass(!!errors.phone)}
            />
            <FieldMessage id={`${id('phone')}-msg`} error={errors.phone} hint={t.account.mobileHint} />
          </div>
        ) : (
          <div>
            <FieldLabel htmlFor={id('identifier')} required>
              {t.account.loginId}
            </FieldLabel>
            <input
              id={id('identifier')}
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={LOGIN_ID_MAX}
              value={identifier}
              onChange={(e) => onEdit('identifier', setIdentifier)(toAsciiDigits(e.target.value).replace(/\s/g, ''))}
              onBlur={onBlur('identifier', identifier)}
              placeholder={t.account.loginIdPlaceholder}
              aria-invalid={!!errors.identifier}
              aria-describedby={errors.identifier ? `${id('identifier')}-msg` : undefined}
              className={fieldInputClass(!!errors.identifier)}
            />
            <FieldMessage id={`${id('identifier')}-msg`} error={errors.identifier} />
          </div>
        )}

        <div>
          <FieldLabel htmlFor={id('password')} required>
            {t.account.password}
          </FieldLabel>
          <div className="relative">
            <input
              id={id('password')}
              type={showPassword ? 'text' : 'password'}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              maxLength={isRegister ? PASSWORD_MAX : 200}
              value={password}
              onChange={(e) => onEdit('password', setPassword)(e.target.value)}
              onBlur={onBlur('password', password)}
              placeholder={isRegister ? t.account.newPasswordPlaceholder : t.account.passwordPlaceholder}
              aria-invalid={!!errors.password}
              aria-describedby={`${id('password')}-msg`}
              className={fieldInputClass(!!errors.password, 'pr-11')}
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
          <FieldMessage
            id={`${id('password')}-msg`}
            error={errors.password}
            hint={isRegister ? t.account.passwordHint : undefined}
          />
          {!isRegister && (
            <div className="mt-2 text-right">
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="cursor-pointer text-sm font-semibold text-accent-deep hover:underline"
              >
                {t.account.forgotLink}
              </button>
            </div>
          )}
        </div>

        {isRegister && (
          <>
            <div>
              <FieldLabel htmlFor={id('email')} count={`${email.length}/${EMAIL_MAX}`}>
                {withoutParenthetical(t.account.email)}
              </FieldLabel>
              <input
                id={id('email')}
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={EMAIL_MAX}
                value={email}
                onChange={(e) => onEdit('email', setEmail)(e.target.value.replace(/\s/g, ''))}
                onBlur={onBlur('email', email)}
                placeholder={t.account.emailPlaceholder}
                aria-invalid={!!errors.email}
                aria-describedby={`${id('email')}-msg`}
                className={fieldInputClass(!!errors.email)}
              />
              <FieldMessage id={`${id('email')}-msg`} error={errors.email} hint={t.account.emailHint} />
            </div>

            <div>
              <FieldLabel htmlFor={id('address')} required count={`${address.length}/${ADDRESS_MAX}`}>
                {t.account.defaultAddress}
              </FieldLabel>
              <textarea
                id={id('address')}
                rows={2}
                autoComplete="street-address"
                maxLength={ADDRESS_MAX}
                value={address}
                onChange={(e) => onEdit('address', setAddress)(e.target.value)}
                onBlur={onBlur('address', address)}
                placeholder={t.account.addressPlaceholder}
                aria-invalid={!!errors.address}
                aria-describedby={errors.address ? `${id('address')}-msg` : undefined}
                className={fieldInputClass(!!errors.address, 'resize-none')}
              />
              <FieldMessage id={`${id('address')}-msg`} error={errors.address} />
            </div>

            <div>
              <FieldLabel>{t.account.deliveryLocation}</FieldLabel>
              <div role="radiogroup" aria-label={t.account.deliveryLocation} className="grid grid-cols-2 gap-2.5">
                <ChoiceCard
                  selected={zone === 'inside_dhaka'}
                  onSelect={() => setZone('inside_dhaka')}
                  title={t.account.insideDhaka}
                  aside={<span className="text-ink-muted">৳{delivery.zones.inside_dhaka.fee}</span>}
                />
                <ChoiceCard
                  selected={zone === 'outside_dhaka'}
                  onSelect={() => setZone('outside_dhaka')}
                  title={t.account.outsideDhaka}
                  aside={<span className="text-ink-muted">৳{delivery.zones.outside_dhaka.fee}</span>}
                />
              </div>
            </div>
          </>
        )}

        {/* Right above the button, so it is on screen on a phone after tapping it. */}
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
          {isRegister ? <UserPlus className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
          <span>
            {submitting
              ? t.account.pleaseWait
              : (submitLabels?.[mode] ?? (isRegister ? t.account.register : t.account.signIn))}
          </span>
        </button>

        <p className="border-t border-line pt-4 text-center text-sm text-ink-muted">
          {isRegister ? t.account.haveAccount : t.account.newHere}{' '}
          <button
            type="button"
            onClick={() => switchMode(isRegister ? 'login' : 'register')}
            className="cursor-pointer font-semibold text-accent-deep hover:underline"
          >
            {isRegister ? t.account.signInLink : t.account.createAccountLink}
          </button>
        </p>

        {demoLogin && !isRegister && (
          <button
            type="button"
            onClick={() => void handleDemo()}
            disabled={submitting}
            className="w-full cursor-pointer rounded-md border border-dashed border-line-strong bg-canvas py-2 text-xs font-medium text-ink-muted transition hover:border-accent-strong hover:text-ink"
          >
            {demoLogin.label}
          </button>
        )}
      </form>
    </div>
  );
}
