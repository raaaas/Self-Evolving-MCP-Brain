import { useEffect, useState } from 'react';
import { Heart, X } from 'lucide-react';
import { LIKE_CATEGORIES, type LikeCreatePayload } from '../types.ts';
import { validateLikeForm } from '../lib/preview.ts';

interface SaveLikeModalProps {
  open: boolean;
  initial?: Partial<LikeCreatePayload>;
  onClose: () => void;
  onSave: (payload: LikeCreatePayload) => Promise<void>;
}

export function SaveLikeModal({ open, initial, onClose, onSave }: SaveLikeModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('UI Component');
  const [url, setUrl] = useState('');
  const [summary, setSummary] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(initial?.title ?? '');
    setCategory(initial?.category ?? 'UI Component');
    setUrl(initial?.url ?? '');
    setSummary(initial?.summary ?? '');
    setCode(initial?.code ?? '');
    setError('');
    setSubmitting(false);
  }, [open, initial]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validationError = validateLikeForm({ title, url, summary, code });
    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await onSave({
        title: title.trim(),
        category,
        url: url.trim(),
        summary: summary.trim(),
        code: code.trim(),
        type: initial?.type ?? (code.trim() ? 'snippet' : url.trim() ? 'url' : 'pattern'),
        source: 'app',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save design.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-like-title"
        className="w-full max-w-lg rounded-xl border border-line bg-surface shadow-lg"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2">
            <Heart className="h-4 w-4 text-rose-ink" fill="currentColor" aria-hidden="true" />
            <h2 id="save-like-title" className="text-base font-semibold text-ink">
              Save to Design Memory
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1 text-ink-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 px-5 py-4">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-danger/25 bg-danger/5 px-3 py-2 text-[13px] text-danger"
            >
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="like-title"
                className="mb-1.5 block text-xs font-medium text-ink-soft"
              >
                Title
              </label>
              <input
                id="like-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Airy editorial card grid"
                autoFocus
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted/70"
              />
            </div>

            <div>
              <label
                htmlFor="like-category"
                className="mb-1.5 block text-xs font-medium text-ink-soft"
              >
                Category
              </label>
              <select
                id="like-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-md border border-line bg-canvas px-2.5 py-2 text-sm text-ink"
              >
                {LIKE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="like-url"
              className="mb-1.5 block text-xs font-medium text-ink-soft"
            >
              Source URL <span className="font-normal text-ink-muted">(optional)</span>
            </label>
            <input
              id="like-url"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com"
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted/70"
            />
          </div>

          <div>
            <label
              htmlFor="like-summary"
              className="mb-1.5 block text-xs font-medium text-ink-soft"
            >
              Why do you like this?
            </label>
            <textarea
              id="like-summary"
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Describe the spacing, contrast, typography, or motion you want Gemini to borrow..."
              className="w-full resize-y rounded-md border border-line bg-canvas px-3 py-2 text-sm leading-relaxed text-ink placeholder:text-ink-muted/70"
            />
          </div>

          <div>
            <label
              htmlFor="like-code"
              className="mb-1.5 block text-xs font-medium text-ink-soft"
            >
              CSS / HTML / Component snippet{' '}
              <span className="font-normal text-ink-muted">(optional)</span>
            </label>
            <textarea
              id="like-code"
              rows={4}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Paste code to automatically extract colors, fonts, and tags."
              className="w-full resize-y rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs leading-relaxed text-ink placeholder:text-ink-muted/70"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-line pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-line px-3.5 py-2 text-sm font-medium text-ink-soft hover:bg-subtle hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-md bg-rose-ink px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Heart className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" />
              {submitting ? 'Saving...' : 'Save to Memory'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
