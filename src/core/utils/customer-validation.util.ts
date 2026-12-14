/**
 * Validation rules for customer sign-in, registration and checkout contact details.
 * Shared by the browser forms and the `/api/customer/*` routes, so both apply the same rules.
 * Each validator returns an error message, or null when the value is fine.
 */

/** Long enough for full Bangladeshi names such as "Mohammad Abdullah Al Mamun Chowdhury". */
export const NAME_MAX = 50;
export const EMAIL_MAX = 100;
export const ADDRESS_MIN = 10;
export const ADDRESS_MAX = 250;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 64;
/** Long enough for any email; phone numbers are shorter. */
export const LOGIN_ID_MAX = EMAIL_MAX;

/**
 * Turns Bengali digits (০–৯), which Bangla phone keyboards type, into 0–9.
 * Without this they are dropped and a number typed in Bangla never appears in the field.
 */
export function toAsciiDigits(value: string): string {
  return value.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
}

/** Keeps digits and a leading "+", capped so "+8801XXXXXXXXX" still fits. Used while typing. */
export function sanitizePhoneInput(value: string): string {
  const clean = toAsciiDigits(value).replace(/[^\d+]/g, '');
  if (clean.startsWith('+')) return '+' + clean.slice(1).replace(/\D/g, '').slice(0, 13);
  if (clean.startsWith('880')) return clean.slice(0, 13);
  return clean.replace(/\+/g, '').slice(0, 11);
}

/**
 * Returns the number in the stored form `01XXXXXXXXX`, or null if it is not a valid
 * Bangladeshi mobile number. Accepts `01…`, `8801…` and `+8801…` (the 0 is dropped after
 * the country code), with spaces or dashes.
 */
export function normalizeBdPhone(value: string): string | null {
  const clean = toAsciiDigits(value).replace(/[\s\-()]/g, '');
  const match = /^(?:\+?880|0)(1[3-9]\d{8})$/.exec(clean);
  return match ? `0${match[1]}` : null;
}

/** Trims and lowercases an email address for storage and comparison. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)*\.[a-z]{2,}$/i;
const NAME_PATTERN = /^[A-Za-zঀ-৿][A-Za-zঀ-৿ .'-]*$/;

/** Validates a customer name (2–30 Latin/Bengali letters, spaces, and `. - '`). */
export function validateFullName(value: string): string | null {
  const name = value.trim().replace(/\s+/g, ' ');
  if (!name) return 'Please enter your full name.';
  if (name.length < 2) return 'Name must be at least 2 characters.';
  if (name.length > NAME_MAX) return `Name cannot be longer than ${NAME_MAX} characters.`;
  if (!NAME_PATTERN.test(name)) return 'Use letters and spaces only (". - \'" are allowed).';
  return null;
}

/** Validates a required Bangladeshi mobile number (`01XXXXXXXXX` / `+8801…`). */
export function validatePhone(value: string): string | null {
  if (!value.trim()) return 'Please enter your mobile number.';
  if (!normalizeBdPhone(value)) return 'Enter a valid 11-digit Bangladeshi mobile number starting with 01.';
  return null;
}

/** Validates an optional (or required) email address up to `EMAIL_MAX` characters. */
export function validateEmail(value: string, { required = false } = {}): string | null {
  const email = value.trim();
  if (!email) return required ? 'Please enter your email address.' : null;
  if (email.length > EMAIL_MAX) return `Email cannot be longer than ${EMAIL_MAX} characters.`;
  if (!EMAIL_PATTERN.test(email)) return 'Enter a valid email address.';
  return null;
}

/** Validates a delivery address (10–250 characters). */
export function validateAddress(value: string): string | null {
  const address = value.trim();
  if (!address) return 'Please enter your delivery address.';
  if (address.length < ADDRESS_MIN) return 'Please add more detail: house, road, area and city.';
  if (address.length > ADDRESS_MAX) return `Address cannot be longer than ${ADDRESS_MAX} characters.`;
  return null;
}

/** Rules for a new password. Passwords are never trimmed or changed. */
export function validateNewPassword(value: string): string | null {
  if (!value) return 'Please choose a password.';
  if (value.length < PASSWORD_MIN) return `Password must be at least ${PASSWORD_MIN} characters.`;
  if (value.length > PASSWORD_MAX) return `Password cannot be longer than ${PASSWORD_MAX} characters.`;
  if (value.trim() !== value) return 'Password cannot start or end with a space.';
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return 'Use at least one letter and one number.';
  return null;
}

/** Validates a sign-in identifier as either an email address or Bangladeshi mobile number. */
export function validateLoginId(value: string): string | null {
  const id = value.trim();
  if (!id) return 'Please enter your mobile number or email.';
  if (id.length > LOGIN_ID_MAX) return 'That is too long for a mobile number or email.';
  if (id.includes('@')) return validateEmail(id, { required: true });
  return normalizeBdPhone(id) ? null : 'Enter your 11-digit mobile number or your email address.';
}

/** Sign-in only checks that a password was typed; older accounts may have shorter ones. */
export function validateLoginPassword(value: string): string | null {
  if (!value) return 'Please enter your password.';
  if (value.length > 200) return 'That password is too long.';
  return null;
}

/** Form field keys validated during customer registration. */
export type RegistrationField = 'fullName' | 'phone' | 'password' | 'email' | 'address';
/** Form field keys validated during customer sign-in. */
export type LoginField = 'identifier' | 'password';
/** Map of field key to its validation error message. */
export type FieldErrors<F extends string> = Partial<Record<F, string>>;

/** Input payload accepted by `validateRegistration`. */
export interface RegistrationInput {
  fullName: string;
  phone: string;
  password: string;
  email?: string;
  address: string;
}

/** Runs all registration field validators and returns a map of failing fields. */
export function validateRegistration(input: RegistrationInput): FieldErrors<RegistrationField> {
  const errors: FieldErrors<RegistrationField> = {};
  const checks: [RegistrationField, string | null][] = [
    ['fullName', validateFullName(input.fullName)],
    ['phone', validatePhone(input.phone)],
    ['password', validateNewPassword(input.password)],
    ['email', validateEmail(input.email ?? '')],
    ['address', validateAddress(input.address)],
  ];
  for (const [field, error] of checks) if (error) errors[field] = error;
  return errors;
}

/** Runs sign-in identifier and password validators and returns a map of failing fields. */
export function validateLogin(input: { identifier: string; password: string }): FieldErrors<LoginField> {
  const errors: FieldErrors<LoginField> = {};
  const idError = validateLoginId(input.identifier);
  const passwordError = validateLoginPassword(input.password);
  if (idError) errors.identifier = idError;
  if (passwordError) errors.password = passwordError;
  return errors;
}

/** Returns true if any field in an error map has a non-empty message. */
export const hasErrors = (errors: Record<string, string | undefined>): boolean =>
  Object.values(errors).some(Boolean);
