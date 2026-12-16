'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import type { AppIconMap } from '@/lib/app-icons';
import { formatBytes } from '@/lib/format';
import { matchesQuery, queryWords, searchText } from '@/lib/app-search';
import { AppIcon } from './AppIcon';
import { CloseIcon, GridIcon, SearchIcon, TableIcon } from './Icons';

export type AppsView = 'table' | 'grid';

const VIEW_KEY = 'du-apps-view';

/**
 * Table or grid, remembered per browser: a viewing preference, like the
 * theme, so localStorage rather than the database. Read in an effect, never
 * during render, so the server and the first client render agree.
 */
export function useAppsView(): [AppsView, (v: AppsView) => void] {
  const [view, setView] = useState<AppsView>('table');
  useEffect(() => {
    try {
      if (localStorage.getItem(VIEW_KEY) === 'grid') setView('grid');
    } catch {
      /* storage blocked: the table it is */
    }
  }, []);
  const choose = (v: AppsView) => {
    setView(v);
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* not remembered */ }
  };
  return [view, choose];
}

/** The two-way switch in the Apps card's head. */
export function ViewToggle({ view, onChange }: { view: AppsView; onChange: (v: AppsView) => void }) {
  return (
    <div className="view-toggle" role="group" aria-label="Show apps as">
      <button type="button" data-active={view === 'table'} aria-pressed={view === 'table'} onClick={() => onChange('table')} title="Table">
        <TableIcon size={15} /><span>Table</span>
      </button>
      <button type="button" data-active={view === 'grid'} aria-pressed={view === 'grid'} onClick={() => onChange('grid')} title="Grid">
        <GridIcon size={15} /><span>Grid</span>
      </button>
    </div>
  );
}

/**
 * By App's search over every app, the ones folded behind "Show all" and the
 * hidden ones included: those are left out of the page until shown, so the
 * browser's own find could never reach them, and they are the small apps
 * most worth searching for. `namesOf` gives every name an app answers to
 * (lib/app-search.ts). `found` is null while no query is typed.
 */
export function useAppSearch<T>(items: T[], namesOf: (item: T) => (string | undefined | null)[]) {
  const [query, setQuery] = useState('');
  const box = useRef<HTMLInputElement>(null);
  // Keyed on items alone: namesOf is a fresh closure every render.
  const texts = useMemo(() => items.map((i) => searchText(namesOf(i))), [items]);
  const found = useMemo(() => {
    const words = queryWords(query);
    return words.length > 0 ? items.filter((_, n) => matchesQuery(texts[n] ?? '', words)) : null;
  }, [items, texts, query]);

  // "/" and Ctrl+F go to the box. A Ctrl+F pressed while the box already has
  // focus is left to the browser, so its own find is one keystroke further.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
      const t = e.target as HTMLElement | null;
      const typing = !!t?.closest('input, textarea, select, [contenteditable="true"]');
      const find = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'f';
      const slash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !typing;
      if (!(slash || (find && t !== box.current))) return;
      e.preventDefault();
      box.current?.focus();
      box.current?.select();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return { query, setQuery, box, found };
}

/** The search row above the list. Esc clears it, a second Esc leaves it. */
export function AppSearch({
  query, setQuery, box,
}: { query: string; setQuery: (q: string) => void; box: RefObject<HTMLInputElement | null> }) {
  return (
    <div className="app-search">
      <SearchIcon size={16} />
      <input
        ref={box}
        type="search"
        className="app-search-input"
        placeholder="Search apps"
        aria-label="Search apps"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.preventDefault();
          if (query) setQuery(''); else e.currentTarget.blur();
        }}
        autoComplete="off"
        spellCheck={false}
      />
      {query && (
        <button
          type="button" className="app-search-clear" aria-label="Clear search" title="Clear search"
          onClick={() => { setQuery(''); box.current?.focus(); }}
        >
          <CloseIcon size={15} />
        </button>
      )}
    </div>
  );
}

/** What the list says when a search keeps nothing. */
export function NoAppMatches({ query }: { query: string }) {
  return <p className="prose-note app-search-empty">No app matches &ldquo;{query.trim()}&rdquo;</p>;
}

/**
 * One app as a card: its logo large, then the figures. The whole card opens
 * the detail page when the app has one; the name is the link for keyboards
 * and assistive tech, and clicks on the card's own controls are left alone.
 */
export function AppCard({
  name, href, color, icons, sent, received, total, days, badges, actions, title, hidden, index,
}: {
  name: string;
  href?: string;
  color: string;
  icons: AppIconMap;
  sent: number;
  received: number;
  total: number;
  days: number;
  badges?: ReactNode;
  /** The menu. */
  actions: ReactNode;
  /** The name, a link when the app has a detail page. */
  title: ReactNode;
  hidden?: boolean;
  index: number;
}) {
  const router = useRouter();
  return (
    <div
      className={`app-card${href ? ' app-card--link' : ''}${hidden ? ' app-card--hidden' : ''} animate-in`}
      style={{ animationDelay: `${Math.min(index * 22, 360)}ms` }}
      onClick={(e) => {
        if (!href) return;
        if ((e.target as HTMLElement).closest('a, button, input, select, form, label, dialog')) return;
        router.push(href);
      }}
    >
      <div className="app-card-top">
        <AppIcon name={name} color={color} icons={icons} size={52} />
        <span className="app-card-actions">{actions}</span>
      </div>
      <div className="app-card-name">{title}</div>
      {badges && <div className="app-card-badges">{badges}</div>}
      <div className="app-card-total">{formatBytes(total)}</div>
      <div className="app-card-io">
        <span title="Uploaded">&uarr; {formatBytes(sent)}</span>
        <span title="Downloaded">&darr; {formatBytes(received)}</span>
      </div>
      <div className="app-card-days">{days} active {days === 1 ? 'day' : 'days'}</div>
    </div>
  );
}

/** "3 hidden · Show them" under the list, when the user has hidden any. */
export function HiddenToggle({
  count, shown, onToggle,
}: { count: number; shown: boolean; onToggle: () => void }) {
  if (count === 0) return null;
  return (
    <button type="button" className="chip" onClick={onToggle} aria-pressed={shown}>
      {shown ? `Leave out the ${count} hidden` : `Show ${count} hidden`}
    </button>
  );
}
