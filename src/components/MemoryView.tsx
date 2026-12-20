import { useMemo, useState } from 'react';
import {
  Heart,
  Search,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  ArrowRight,
  Code2,
  Sparkles,
} from 'lucide-react';
import { LIKE_CATEGORIES, type DesignLike, type LikeCreatePayload } from '../types.ts';
import { fetchTasteContext } from '../lib/api.ts';
import { formatShortDate } from '../lib/preview.ts';

interface MemoryViewProps {
  likes: DesignLike[];
  loading: boolean;
  onToggleEnabled: (like: DesignLike) => void;
  onDelete: (id: string) => void;
  onLoadStarters: () => void;
  onUseInStudio: (like: DesignLike) => void;
  onOpenSaveModal: (prefill?: Partial<LikeCreatePayload>) => void;
  onNotify: (kind: 'ok' | 'err', text: string) => void;
}

export function MemoryView({
  likes,
  loading,
  onToggleEnabled,
  onDelete,
  onLoadStarters,
  onUseInStudio,
  onOpenSaveModal,
  onNotify,
}: MemoryViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [showContext, setShowContext] = useState(false);
  const [contextText, setContextText] = useState('');
  const [contextLoading, setContextLoading] = useState(false);
  const [copiedContext, setCopiedContext] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeCount = useMemo(() => likes.filter((l) => l.enabled).length, [likes]);

  const categories = useMemo(() => ['All', ...LIKE_CATEGORIES], []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return likes.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        item.fonts.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [likes, search, category]);

  async function togglePromptContext() {
    if (showContext) {
      setShowContext(false);
      return;
    }
    setShowContext(true);
    setContextLoading(true);
    try {
      const data = await fetchTasteContext();
      setContextText(data.context || 'No active tastes are currently included.');
    } catch {
      setContextText('Unable to load prompt context right now.');
    } finally {
      setContextLoading(false);
    }
  }

  async function copyContext() {
    try {
      await navigator.clipboard.writeText(contextText);
      setCopiedContext(true);
      setTimeout(() => setCopiedContext(false), 1800);
    } catch {
      onNotify('err', 'Clipboard access was blocked.');
    }
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-canvas">
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        {/* Intro row */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-ink">
              Design Memory
            </h2>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-soft">
              Every active item below is distilled into Gemini&apos;s instructions so new
              critiques and components match your taste.{' '}
              <span className="font-mono text-xs text-ink-muted tabular-nums">
                {activeCount} active · {likes.length} saved
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={togglePromptContext}
            aria-expanded={showContext}
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-subtle"
          >
            <Code2 className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            {showContext ? 'Hide prompt context' : 'View prompt context'}
          </button>
        </div>

        {/* Expandable prompt context */}
        {showContext && (
          <section
            aria-label="Active Gemini system prompt context"
            className="mt-5 overflow-hidden rounded-lg border border-line bg-surface"
          >
            <div className="flex items-center justify-between border-b border-line bg-subtle/60 px-4 py-2.5">
              <span className="text-xs font-medium text-ink-soft">
                Injected into Gemini system instructions
              </span>
              <button
                type="button"
                onClick={copyContext}
                disabled={contextLoading || !contextText}
                className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-soft hover:text-ink disabled:opacity-40"
              >
                {copiedContext ? (
                  <>
                    <Check className="h-3 w-3 text-ok" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <pre className="max-h-72 overflow-auto p-4 text-xs leading-relaxed whitespace-pre-wrap text-ink">
              {contextLoading ? 'Building prompt context...' : contextText}
            </pre>
          </section>
        )}

        {/* Search + category underline filter bar */}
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
              placeholder="Search titles, tags, or fonts..."
              aria-label="Search saved designs"
              className="w-full rounded-md border border-line bg-surface py-2 pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted"
            />
          </div>

          <div
            className="flex items-center gap-4 overflow-x-auto pb-1"
            role="group"
            aria-label="Filter by category"
          >
            {categories.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`shrink-0 border-b-2 pb-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'border-ink text-ink'
                      : 'border-transparent text-ink-muted hover:text-ink'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Grid / empty states */}
        {loading ? (
          <div className="py-16 text-center text-sm text-ink-muted">
            Loading your design memory...
          </div>
        ) : likes.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed border-line-strong bg-surface px-6 py-16 text-center">
            <Heart className="mx-auto h-7 w-7 text-rose-ink" aria-hidden="true" />
            <h3 className="mt-3 text-lg font-semibold text-ink">Your design memory is empty</h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-soft">
              Save patterns you admire from anywhere on the web, or load starter examples to
              see how Gemini uses them.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onLoadStarters}
                className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-subtle"
              >
                <Sparkles className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                Load starter tastes
              </button>
              <button
                type="button"
                onClick={() => onOpenSaveModal()}
                className="inline-flex items-center gap-1.5 rounded-md bg-rose-ink px-4 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                <Heart className="h-4 w-4" fill="currentColor" aria-hidden="true" />
                Save first design
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-10 rounded-lg border border-line bg-surface px-6 py-14 text-center">
            <p className="text-sm text-ink-soft">No saved designs match that filter.</p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategory('All');
              }}
              className="mt-3 text-xs font-medium text-ink underline underline-offset-4 hover:text-ink-soft"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => (
              <article
                key={item.id}
                className={`flex flex-col rounded-xl border border-line bg-surface p-5 transition-opacity ${
                  item.enabled ? '' : 'opacity-70'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="line-clamp-2 text-[15px] leading-snug font-semibold text-ink">
                      {item.title}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-muted">
                      <span>{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{item.source}</span>
                      {formatShortDate(item.createdAt) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatShortDate(item.createdAt)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleEnabled(item)}
                    aria-pressed={item.enabled}
                    className={`shrink-0 text-xs font-medium transition-colors ${
                      item.enabled
                        ? 'text-ok hover:text-ink-soft'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {item.enabled ? 'Active' : 'Paused'}
                  </button>
                </div>

                {item.summary && (
                  <p className="mt-3.5 text-[13.5px] leading-relaxed text-ink-soft">
                    {item.summary}
                  </p>
                )}

                {item.code && (
                  <pre className="mt-3 max-h-28 overflow-auto rounded-md border border-line bg-canvas p-2.5 text-[11px] leading-relaxed text-ink">
                    <code>{item.code.slice(0, 320)}</code>
                  </pre>
                )}

                {(item.colors.length > 0 || item.fonts.length > 0) && (
                  <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-ink-muted">
                    {item.colors.length > 0 && (
                      <div className="flex items-center gap-1" aria-label="Extracted colors">
                        {item.colors.slice(0, 5).map((hex) => (
                          <span
                            key={hex}
                            title={hex}
                            className="inline-block h-3.5 w-3.5 rounded-sm border border-line-strong"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    )}
                    {item.fonts.length > 0 && (
                      <span className="font-mono text-[11px] text-ink-soft">
                        {item.fonts.slice(0, 2).join(', ')}
                      </span>
                    )}
                  </div>
                )}

                {item.tags.length > 0 && (
                  <p className="mt-3 text-xs text-ink-muted">
                    {item.tags.slice(0, 5).join(' · ')}
                  </p>
                )}

                <div className="mt-auto pt-4">
                  <div className="flex items-center justify-between border-t border-line pt-3.5">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onUseInStudio(item)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-ink hover:text-ink-soft"
                    >
                      Use in Studio
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {item.url && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open source for ${item.title}`}
                        className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        Source
                      </a>
                    )}
                  </div>

                  {confirmDeleteId === item.id ? (
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          onDelete(item.id);
                          setConfirmDeleteId(null);
                        }}
                        className="font-medium text-danger hover:underline"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-ink-muted hover:text-ink"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      aria-label={`Delete ${item.title}`}
                      className="rounded p-1 text-ink-muted hover:bg-subtle hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
