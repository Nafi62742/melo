'use client';

/**
 * English / Bangla switch for the admin panel. Uses the same saved language as the storefront,
 * so switching here also switches the shop in this browser.
 */

import React from 'react';
import { Languages } from 'lucide-react';
import { useI18n } from '@/core/i18n/i18n.context';
import { adminTheme } from '../admin.palette';

interface AdminLanguageToggleProps {
  /** `compact`: square-ish top-bar button. `menu`: full-width row for the sidebar drawer. */
  variant?: 'compact' | 'menu';
  className?: string;
}

/** Button that switches language; it shows the language it switches to, written in that language. */
export function AdminLanguageToggle({ variant = 'compact', className = '' }: AdminLanguageToggleProps) {
  const { language, toggleLanguage, t } = useI18n();
  const label = t.admin.header.switchLanguage;
  const target = language === 'en' ? 'bn' : 'en';

  if (variant === 'menu') {
    return (
      <button
        type="button"
        onClick={toggleLanguage}
        title={label}
        className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 cursor-pointer ${className}`}
      >
        <Languages className="h-4 w-4 shrink-0 text-slate-400" />
        <span lang={target}>{target === 'bn' ? 'বাংলা' : 'English'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleLanguage}
      className={`${adminTheme.button.icon} h-9 w-auto gap-1.5 px-2.5 text-xs font-semibold ${className}`}
      aria-label={label}
      title={label}
    >
      <Languages className="h-4 w-4" />
      <span lang={target}>{target === 'bn' ? 'বাংলা' : 'EN'}</span>
    </button>
  );
}
