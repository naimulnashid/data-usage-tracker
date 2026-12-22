'use client';

import { THEME_KEY } from '@/lib/theme';

declare global {
  interface Window { __duTheme?: () => void }
}

/** Stores the opposite of the theme on screen, and applies it. */
function flip() {
  const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
  let saved = true;
  try { localStorage.setItem(THEME_KEY, next); } catch { saved = false; }
  // The script reads the stored choice, so it can only apply a saved one; in
  // a private mode that refuses storage, set this page directly.
  if (saved && window.__duTheme) window.__duTheme();
  else {
    document.documentElement.setAttribute('data-theme', next);
    document.documentElement.style.colorScheme = next;
  }
}

/**
 * The theme button in the top bar: one click switches dark and light, no
 * menu. It flips the theme on screen, so a browser still set to follow the
 * system (the menu this replaced offered it) gets the opposite of what the
 * system shows.
 *
 * Nothing here depends on the stored choice, so server and client render the
 * same button; CSS picks the icon from `data-theme`.
 */
export function ThemeToggle() {
  return (
    <button type="button" className="chip icon-chip" onClick={flip} title="Switch between dark and light" aria-label="Switch theme">
      {/* Sun in the light theme, moon in the dark one; CSS picks, so the
          icon is right on first paint even before the effect has run. */}
      <svg className="theme-icon theme-icon--sun" width="15" height="15" viewBox="0 0 24 24" fill="none"
           stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
      <svg className="theme-icon theme-icon--moon" width="15" height="15" viewBox="0 0 24 24" fill="none"
           stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
      </svg>
    </button>
  );
}
