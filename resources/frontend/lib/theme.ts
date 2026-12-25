import { useSyncExternalStore } from 'react';

/**
 * Light or dark theme, picked by the user and kept in localStorage.
 * Dark (the brand look) is the default until the user picks. The Blade shell
 * runs the same check before the page paints, so there is no flash of the wrong theme.
 */
export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'cc-theme';
const THEME_COLOR: Record<Theme, string> = { dark: '#0F0A1F', light: '#F8F5FC' };
const listeners = new Set<() => void>();

export function getTheme(): Theme {
    return document.documentElement.classList.contains('light') ? 'light' : 'dark';
}

export function setTheme(theme: Theme): void {
    const root = document.documentElement;
    // Switch every colour at once instead of letting each element fade on its own.
    root.classList.add('theme-switching');
    root.classList.toggle('light', theme === 'light');
    root.classList.toggle('dark', theme === 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
    try {
        localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
        // Private mode: the choice lasts for this page only.
    }
    requestAnimationFrame(() => root.classList.remove('theme-switching'));
    listeners.forEach((listener) => listener());
}

/** Current theme and a setter; every component using it re-renders on a switch. */
export function useTheme(): [Theme, (theme: Theme) => void] {
    const theme = useSyncExternalStore(
        (onChange) => {
            listeners.add(onChange);
            return () => listeners.delete(onChange);
        },
        getTheme,
        () => 'dark' as Theme,
    );
    return [theme, setTheme];
}
