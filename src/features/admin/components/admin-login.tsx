'use client';

/**
 * Admin sign-in card rendered before authentication succeeds.
 * Uses the admin slate palette, so it follows the light/dark switch.
 */

import React, { useState } from 'react';
import Link from 'next/link';
import { Lock, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { useI18n } from '@/core/i18n/i18n.context';
import { adminTheme } from '../admin.palette';
import { AdminLanguageToggle } from './admin-language-toggle';

interface AdminLoginProps {
  loginId: string;
  onChangeLoginId: (value: string) => void;
  loginPass: string;
  onChangeLoginPass: (value: string) => void;
  loginError: string | null;
  isCheckingAuth: boolean;
  onSubmitLogin: (e: React.FormEvent) => void;
}

/** Controlled email/password login form for the `/admin` dashboard gate. */
export function AdminLogin({
  loginId,
  onChangeLoginId,
  loginPass,
  onChangeLoginPass,
  loginError,
  isCheckingAuth,
  onSubmitLogin,
}: AdminLoginProps) {
  const { t } = useI18n();
  const [showPassword, setShowPassword] = useState(false);
  const input = `${adminTheme.input.base} h-10`;
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-white">M</div>
          <div className="leading-tight">
            <div className="text-sm font-semibold text-slate-900">MELO</div>
            <div className="text-xs text-slate-500">{t.admin.login.protectedArea}</div>
          </div>
          <div className="ml-auto">
            <AdminLanguageToggle />
          </div>
        </div>

        <div className={`${adminTheme.card.base} p-6 sm:p-7`}>
          <h1 className="text-xl font-semibold text-slate-900">{t.admin.login.title}</h1>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">{t.admin.login.subtitle}</p>

          {loginError && (
            <div role="alert" className="mt-4 flex gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={onSubmitLogin} className="mt-5 space-y-4">
            <div>
              <label htmlFor="admin-login-email" className="mb-1.5 block text-sm font-medium text-slate-700">
                {t.admin.login.emailLabel}
              </label>
              <input
                id="admin-login-email"
                type="email"
                required
                autoComplete="username"
                placeholder={t.admin.login.emailPlaceholder}
                value={loginId}
                onChange={(e) => onChangeLoginId(e.target.value)}
                className={input}
              />
            </div>

            <div>
              <label htmlFor="admin-login-password" className="mb-1.5 block text-sm font-medium text-slate-700">
                {t.admin.login.passwordLabel}
              </label>
              <div className="relative">
                <input
                  id="admin-login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  value={loginPass}
                  onChange={(e) => onChangeLoginPass(e.target.value)}
                  className={`${input} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? t.account.hidePassword : t.account.showPassword}
                  aria-pressed={showPassword}
                  title={showPassword ? t.account.hidePassword : t.account.showPassword}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-slate-400 hover:text-slate-900 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={isCheckingAuth} className={`${adminTheme.button.primary} h-10 w-full`}>
              {isCheckingAuth ? t.admin.login.verifying : t.admin.login.signInBtn}
            </button>
          </form>
        </div>

        <Link
          href="/"
          className="mt-5 inline-flex items-center gap-1.5 text-sm text-slate-500 transition hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.admin.login.returnStorefront}</span>
        </Link>
      </div>
    </div>
  );
}
