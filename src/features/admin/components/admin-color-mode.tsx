'use client';

/**
 * Light / dark switch for the admin panel. The choice is saved in this browser and applied as
 * `data-admin-mode` on <html>; globals.css swaps the admin colours for that attribute, so no
 * admin component needs its own dark styles. The storefront ignores the attribute.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { adminTheme } from '../admin.palette';

export type AdminColorMode = 'light' | 'dark';

const STORAGE_KEY = 'melo_admin_color_mode';

function readSavedMode(): AdminColorMode {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/** Current admin colour mode and a toggle. Applies the mode while the admin panel is mounted. */
export function useAdminColorMode() {
  // The admin panel is client-only (ssr: false), so localStorage can be read on first render
  const [mode, setMode] = useState<AdminColorMode>(readSavedMode);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.adminMode = mode;
    return () => {
      delete root.dataset.adminMode;
    };
  }, [mode]);

  const toggle = useCallback(() => {
    setMode((prev) => {
      const next: AdminColorMode = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Private mode: the switch still works for this visit
      }
      return next;
    });
  }, []);

  return { mode, toggle };
}

interface AdminColorModeToggleProps {
  mode: AdminColorMode;
  onToggle: () => void;
  labels: { darkMode: string; lightMode: string };
}

/** Square icon button: shows a moon in light mode and a sun in dark mode. */
export function AdminColorModeToggle({ mode, onToggle, labels }: AdminColorModeToggleProps) {
  const label = mode === 'dark' ? labels.lightMode : labels.darkMode;
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`${adminTheme.button.icon} h-9 w-9`}
      aria-label={label}
      title={label}
    >
      {mode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
