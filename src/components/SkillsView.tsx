import { useMemo, useState } from 'react';
import { Search, Copy, RefreshCw, Trash2, Layers } from 'lucide-react';
import type { LibraryEntry } from '../types.ts';
import { formatShortDate } from '../lib/preview.ts';

interface SkillsViewProps {
  items: LibraryEntry[];
  loading: boolean;
  busyFile: string | null;
  onFork: (filename: string) => void;
  onRegenerate: (filename: string) => void;
  onDelete: (filename: string) => void;
  onOpenStudio: () => void;
}

export function SkillsView({
  items,
  loading,
  busyFile,
  onFork,
  onRegenerate,
  onDelete,
  onOpenStudio,
}: SkillsViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [confirmFile, setConfirmFile] = useState<string | null>(null);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(items.map((i) => i.category).filter(Boolean)));
    return ['All', ...unique];
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [items, search, category]);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-canvas">
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        <div className="border-b border-line pb-6">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            Crystallized Skills
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-soft">
            Reusable design rules distilled from Studio sessions and published directly to
            your MCP standards feed.
          </p>
        </div>

        <div className="mt-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search skills or tags..."
              aria-label="Search crystallized skills"
              className="w-full rounded-md border border-line bg-surface py-2 pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted"
            />
          </div>

          {categories.length > 1 && (
            <div className="flex items-center gap-4 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`shrink-0 border-b-2 pb-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    category === cat
                      ? 'border-ink text-ink'
                      : 'border-transparent text-ink-muted hover:text-ink'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-ink-muted">Loading skills...</div>
        ) : items.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed border-line-strong bg-surface px-6 py-16 text-center">
            <Layers className="mx-auto h-7 w-7 text-ink-muted" aria-hidden="true" />
            <h3 className="mt-3 text-lg font-semibold text-ink">No crystallized skills yet</h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-soft">
              Run an analysis in Studio, then click Crystallize skill to save reusable design
              standards into your MCP library.
            </p>
            <button
              type="button"
              onClick={onOpenStudio}
              className="mt-6 rounded-md bg-ink px-4 py-2 text-sm font-medium text-surface hover:opacity-90"
            >
              Go to Studio
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-10 rounded-lg border border-line bg-surface px-6 py-14 text-center text-sm text-ink-soft">
            No skills match that filter.
          </div>
        ) : (
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => {
              const busy = busyFile === item.filename;
              return (
                <article
                  key={item.filename}
                  className="flex flex-col rounded-xl border border-line bg-surface p-5"
                >
                  <div className="min-w-0">
                    <h3 className="truncate text-[15px] font-semibold text-ink">
                      {item.name}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-muted">
                      <span>{item.category || 'General'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatShortDate(item.crystallized_at) || 'Saved'}
                      </span>
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-ink-soft tabular-nums">
                    {item.rule_chars.toLocaleString()} chars · {item.code_block_count}{' '}
                    {item.code_block_count === 1 ? 'snippet' : 'snippets'}
                  </p>

                  {item.tags.length > 0 && (
                    <p className="mt-2.5 text-xs text-ink-muted">
                      {item.tags.slice(0, 5).join(' · ')}
                    </p>
                  )}

                  <div className="mt-auto pt-4">
                    <div className="flex items-center justify-between border-t border-line pt-3.5">
                    <div className="flex items-center gap-3 text-xs font-medium">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onRegenerate(item.filename)}
                        className="inline-flex items-center gap-1 text-ink hover:text-ink-soft disabled:opacity-40"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        Refine
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onFork(item.filename)}
                        className="inline-flex items-center gap-1 text-ink-muted hover:text-ink disabled:opacity-40"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Fork
                      </button>
                    </div>

                    {confirmFile === item.filename ? (
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            onDelete(item.filename);
                            setConfirmFile(null);
                          }}
                          className="font-medium text-danger hover:underline"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmFile(null)}
                          className="text-ink-muted hover:text-ink"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmFile(item.filename)}
                        aria-label={`Delete ${item.name}`}
                        className="rounded p-1 text-ink-muted hover:bg-subtle hover:text-danger disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
