import { useEffect, useState } from 'react';
import { Download, Copy, Check, Bookmark, ExternalLink, Puzzle } from 'lucide-react';
import { fetchExtensionInfo } from '../lib/api.ts';
import type { ExtensionInfo } from '../types.ts';

interface ExtensionViewProps {
  onNotify: (kind: 'ok' | 'err', text: string) => void;
}

export function ExtensionView({ onNotify }: ExtensionViewProps) {
  const [info, setInfo] = useState<ExtensionInfo | null>(null);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState<'bookmarklet' | 'endpoint' | 'curl' | null>(null);

  useEffect(() => {
    let active = true;
    fetchExtensionInfo()
      .then((data) => {
        if (active) setInfo(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load extension info.');
      });
    return () => {
      active = false;
    };
  }, []);

  async function copyValue(key: 'bookmarklet' | 'endpoint' | 'curl', value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      onNotify('err', 'Clipboard access was blocked.');
    }
  }

  const endpoint = info?.endpoint ?? `${window.location.origin}/likes`;
  const curlExample = `curl -X POST "${endpoint}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "title": "Editorial table header",
    "category": "Layout",
    "summary": "Hairline divider with tight display tracking.",
    "url": "https://example.com"
  }'`;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-canvas">
      <div className="mx-auto max-w-4xl px-5 py-8 sm:px-8">
        <div className="border-b border-line pb-6">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            Clip from anywhere
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-soft">
            Save colors, typography, layouts, or selected code directly into your Design
            Memory while browsing—no copy-pasting back and forth.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-danger/25 bg-danger/5 px-4 py-3 text-sm text-danger"
          >
            {error}
          </div>
        )}

        <div className="mt-6 space-y-5">
          {/* 1. Chrome Extension */}
          <section className="rounded-xl border border-line bg-surface p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-lg">
                <div className="flex items-center gap-2 text-ink">
                  <Puzzle className="h-4 w-4 text-rose-ink" aria-hidden="true" />
                  <h3 className="text-lg font-semibold">Chrome Extension (Manifest V3)</h3>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                  Adds a one-click Like button to your browser toolbar that captures the page
                  title, URL, selected text or CSS snippet, and posts it straight to this
                  workspace.
                </p>
              </div>
              <a
                href={info?.download_url ?? '/extension/download'}
                download
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-ink px-4 py-2 text-sm font-medium text-surface hover:opacity-90"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download ZIP
              </a>
            </div>

            <ol className="mt-5 grid gap-4 border-t border-line pt-5 text-sm sm:grid-cols-3">
              <li>
                <div className="font-mono text-xs text-ink-muted">01</div>
                <p className="mt-1 font-medium text-ink">Unzip the package</p>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                  Extract the downloaded folder somewhere permanent on your machine.
                </p>
              </li>
              <li>
                <div className="font-mono text-xs text-ink-muted">02</div>
                <p className="mt-1 font-medium text-ink">Enable Developer mode</p>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                  Open <code className="font-mono text-ink-soft">chrome://extensions</code> and
                  toggle Developer mode on.
                </p>
              </li>
              <li>
                <div className="font-mono text-xs text-ink-muted">03</div>
                <p className="mt-1 font-medium text-ink">Load unpacked</p>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                  Select the unzipped folder and click the extension icon whenever you spot
                  great design.
                </p>
              </li>
            </ol>
          </section>

          {/* 2. Instant Bookmarklet */}
          <section className="rounded-xl border border-line bg-surface p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-lg">
                <div className="flex items-center gap-2 text-ink">
                  <Bookmark className="h-4 w-4 text-ink-soft" aria-hidden="true" />
                  <h3 className="text-lg font-semibold">Instant Bookmarklet</h3>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                  Prefer no extension install? Drag this link to your bookmarks bar and click
                  it on any site to save the page and highlighted snippet.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {info?.bookmarklet_href && (
                  <a
                    href={info.bookmarklet_href}
                    onClick={(e) => {
                      e.preventDefault();
                      onNotify('ok', 'Drag this button onto your browser bookmarks bar.');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-canvas px-3.5 py-2 text-sm font-medium text-rose-ink hover:bg-rose-soft"
                  >
                    + Like to Taste Brain
                  </a>
                )}
                <button
                  type="button"
                  disabled={!info?.bookmarklet_href}
                  onClick={() => info?.bookmarklet_href && copyValue('bookmarklet', info.bookmarklet_href)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-2 text-xs font-medium text-ink-soft hover:bg-subtle hover:text-ink disabled:opacity-40"
                >
                  {copiedKey === 'bookmarklet' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-ok" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy code
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>

          {/* 3. API & MCP Feed */}
          <section className="rounded-xl border border-line bg-surface p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-lg">
                <h3 className="text-lg font-semibold text-ink">Direct API &amp; MCP Feed</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                  Connect Raycast, Figma plugins, or your own scripts directly to your Design
                  Memory endpoint, or inspect the combined markdown standards feed.
                </p>
              </div>
              <a
                href="/mcp/rhythm-standards"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-ink underline underline-offset-4 hover:text-ink-soft"
              >
                Open MCP feed
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 rounded-md border border-line bg-canvas px-3.5 py-2.5">
              <code className="truncate font-mono text-xs text-ink">POST {endpoint}</code>
              <button
                type="button"
                onClick={() => copyValue('endpoint', endpoint)}
                className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-xs font-medium text-ink-soft hover:bg-subtle hover:text-ink"
              >
                {copiedKey === 'endpoint' ? (
                  <>
                    <Check className="h-3 w-3 text-ok" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Copy URL
                  </>
                )}
              </button>
            </div>

            <div className="mt-3 overflow-hidden rounded-md border border-line bg-canvas">
              <div className="flex items-center justify-between border-b border-line px-3.5 py-2">
                <span className="text-xs text-ink-muted">Example request</span>
                <button
                  type="button"
                  onClick={() => copyValue('curl', curlExample)}
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium text-ink-soft hover:bg-subtle hover:text-ink"
                >
                  {copiedKey === 'curl' ? (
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
              <pre className="overflow-x-auto p-3.5 text-xs leading-relaxed text-ink">
                <code>{curlExample}</code>
              </pre>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
