import { useCallback, useEffect, useState } from 'react';
import { AppearanceTheme } from '../types/game';
import { apiFetch } from '../lib/api';

const THEME_STORAGE_KEY = 'srj_appearance_theme';

function getSystemDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveEffectiveTheme(theme: AppearanceTheme): 'dark' | 'light' {
  if (theme === 'system') {
    return getSystemDark() ? 'dark' : 'light';
  }
  return theme;
}

export function applyThemeToDocument(theme: AppearanceTheme) {
  if (typeof document === 'undefined') return;
  const resolved = resolveEffectiveTheme(theme);
  const root = document.documentElement;
  if (resolved === 'dark') {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', resolved === 'dark' ? '#100D18' : '#F3EFE6');
  }
}

export function readCachedTheme(): AppearanceTheme {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'dark' || raw === 'light' || raw === 'system') {
      return raw;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'dark';
}

export function useAppearanceTheme(serverPreference?: AppearanceTheme) {
  const [theme, setThemeState] = useState<AppearanceTheme>(() => {
    const initial = readCachedTheme();
    applyThemeToDocument(initial);
    return initial;
  });

  const [resolvedTheme, setResolvedTheme] = useState<'dark' | 'light'>(() =>
    resolveEffectiveTheme(theme)
  );

  // Sync from server preference when player bootstrap loads
  useEffect(() => {
    if (
      serverPreference &&
      (serverPreference === 'dark' || serverPreference === 'light' || serverPreference === 'system')
    ) {
      setThemeState(serverPreference);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, serverPreference);
      } catch {
        // Ignore storage write errors
      }
      applyThemeToDocument(serverPreference);
      setResolvedTheme(resolveEffectiveTheme(serverPreference));
    }
  }, [serverPreference]);

  // Listen for OS system theme changes dynamically when in 'system' mode
  useEffect(() => {
    applyThemeToDocument(theme);
    setResolvedTheme(resolveEffectiveTheme(theme));

    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (theme === 'system') {
        applyThemeToDocument('system');
        setResolvedTheme(resolveEffectiveTheme('system'));
      }
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, [theme]);

  const setTheme = useCallback(async (next: AppearanceTheme, persistRemote = true) => {
    setThemeState(next);
    applyThemeToDocument(next);
    setResolvedTheme(resolveEffectiveTheme(next));
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }

    if (persistRemote) {
      try {
        await apiFetch('/api/preferences', {
          method: 'PATCH',
          body: JSON.stringify({ appearanceTheme: next }),
        });
      } catch {
        // Ignore transient save failures if unauthenticated or offline; localStorage still holds preference
      }
    }
  }, []);

  const cycleTheme = useCallback(() => {
    const order: AppearanceTheme[] = ['dark', 'light', 'system'];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    void setTheme(next);
  }, [theme, setTheme]);

  return {
    theme,
    resolvedTheme,
    setTheme,
    cycleTheme,
  };
}
