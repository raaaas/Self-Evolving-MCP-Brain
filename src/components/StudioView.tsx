import { useMemo, useRef, useState } from 'react';
import {
  Heart,
  Upload,
  Send,
  Copy,
  Check,
  Sparkles,
  Code2,
  Eye,
  Puzzle,
  ArrowUpRight,
} from 'lucide-react';
import type {
  AnalysisMeta,
  ChatMessage,
  CodeBlock,
  LikeCreatePayload,
  StreamStep,
} from '../types.ts';
import {
  buildLivePreviewSrcDoc,
  guessTitleFromReply,
  splitMessageSegments,
} from '../lib/preview.ts';

interface StudioViewProps {
  messages: ChatMessage[];
  codeBlocks: CodeBlock[];
  lastReply: string;
  lastMeta: AnalysisMeta | null;
  sending: boolean;
  uploading: boolean;
  streamError: string;
  streamSteps: StreamStep[];
  prompt: string;
  onPromptChange: (val: string) => void;
  onSend: () => void;
  onFileUpload: (file: File) => void;
  useMemory: boolean;
  onToggleMemory: () => void;
  activeLikesCount: number;
  totalLikesCount: number;
  models: string[];
  model: string;
  onModelChange: (model: string) => void;
  keyConfigured: boolean;
  skillName: string;
  onSkillNameChange: (val: string) => void;
  crystalBusy: boolean;
  crystalStatus: { kind: 'ok' | 'err'; text: string } | null;
  onCrystallize: () => void;
  onOpenSaveModal: (prefill?: Partial<LikeCreatePayload>) => void;
  onLoadStarters: () => void;
  onOpenExtension: () => void;
  onOpenMemory: () => void;
  onNotify: (kind: 'ok' | 'err', text: string) => void;
}

export function StudioView({
  messages,
  codeBlocks,
  lastReply,
  lastMeta,
  sending,
  uploading,
  streamError,
  streamSteps,
  prompt,
  onPromptChange,
  onSend,
  onFileUpload,
  useMemory,
  onToggleMemory,
  activeLikesCount,
  totalLikesCount,
  models,
  model,
  onModelChange,
  keyConfigured,
  skillName,
  onSkillNameChange,
  crystalBusy,
  crystalStatus,
  onCrystallize,
  onOpenSaveModal,
  onLoadStarters,
  onOpenExtension,
  onOpenMemory,
  onNotify,
}: StudioViewProps) {
  const [previewTab, setPreviewTab] = useState<'code' | 'live'>('code');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const busy = sending || uploading;
  const previewSrcDoc = useMemo(() => buildLivePreviewSrcDoc(codeBlocks), [codeBlocks]);

  async function copyCode(code: string, idx: number) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx((cur) => (cur === idx ? null : cur)), 1800);
    } catch {
      onNotify('err', 'Clipboard access was blocked.');
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileUpload(file);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:grid lg:grid-cols-2 lg:overflow-hidden">
      {/* Left column: Conversation & Composer */}
      <section
        aria-label="Design studio conversation"
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`flex flex-col border-b border-line bg-canvas lg:min-h-0 lg:border-r lg:border-b-0 ${
          dragActive ? 'ring-2 ring-inset ring-ink/25' : ''
        }`}
      >
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-line bg-surface px-5">
          <h2 className="font-sans text-xs font-medium text-ink-muted">Workspace</h2>
          <div className="flex items-center gap-3 text-xs text-ink-muted">
            <button
              type="button"
              onClick={onOpenMemory}
              className="hover:text-ink tabular-nums"
            >
              {activeLikesCount} tastes in context
            </button>
            <button
              type="button"
              onClick={onToggleMemory}
              aria-pressed={useMemory}
              className={`inline-flex items-center gap-1 font-medium transition-colors ${
                useMemory ? 'text-rose-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Heart
                className="h-3.5 w-3.5"
                fill={useMemory ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              {useMemory ? 'Memory on' : 'Memory off'}
            </button>
          </div>
        </div>

        <div className="px-5 py-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-md py-8">
              <h2 className="text-2xl font-semibold tracking-tight text-ink">
                Build with your saved taste.
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-ink-soft">
                Save designs you love with one click, then ask Gemini to critique, remix,
                or generate components that automatically follow your visual memory.
              </p>

              <div className="mt-6 divide-y divide-line rounded-lg border border-line bg-surface">
                <button
                  type="button"
                  onClick={() => onOpenSaveModal()}
                  className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-subtle/60"
                >
                  <div className="flex items-center gap-3">
                    <Heart className="h-4 w-4 text-rose-ink" aria-hidden="true" />
                    <div>
                      <div className="text-sm font-medium text-ink">Save a design reference</div>
                      <div className="text-xs text-ink-muted">
                        Paste a snippet, URL, or note to teach Gemini your style
                      </div>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                </button>

                {totalLikesCount === 0 && (
                  <button
                    type="button"
                    onClick={onLoadStarters}
                    className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-subtle/60"
                  >
                    <div className="flex items-center gap-3">
                      <Sparkles className="h-4 w-4 text-ink-soft" aria-hidden="true" />
                      <div>
                        <div className="text-sm font-medium text-ink">Load starter tastes</div>
                        <div className="text-xs text-ink-muted">
                          Add three curated examples to try memory right away
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onOpenExtension}
                  className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-subtle/60"
                >
                  <div className="flex items-center gap-3">
                    <Puzzle className="h-4 w-4 text-ink-soft" aria-hidden="true" />
                    <div>
                      <div className="text-sm font-medium text-ink">Install the Chrome extension</div>
                      <div className="text-xs text-ink-muted">
                        Clip inspiration directly from any site you browse
                      </div>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                </button>
              </div>

              <p className="mt-5 text-xs text-ink-muted">
                You can also drag and drop a screenshot, HTML/Vue file, or ZIP archive here.
              </p>
            </div>
          ) : (
            <div className="mx-auto max-w-2xl space-y-5">
              {messages.map((msg, i) => {
                const segments = splitMessageSegments(msg.content);
                if (msg.role === 'user') {
                  return (
                    <div key={i} className="flex justify-end">
                      <div className="max-w-[85%] rounded-lg bg-ink px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap text-surface">
                        {msg.content}
                      </div>
                    </div>
                  );
                }

                return (
                  <article
                    key={i}
                    className="rounded-lg border border-line bg-surface px-4 py-3.5 text-sm leading-relaxed text-ink"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-ink-muted">Gemini</span>
                      <button
                        type="button"
                        onClick={() => {
                          const firstCode =
                            segments.find((s) => s.kind === 'code')?.value ?? '';
                          onOpenSaveModal({
                            title: guessTitleFromReply(msg.content),
                            category: 'UI Component',
                            summary: msg.content.replace(/```[\s\S]*?```/g, '').trim().slice(0, 280),
                            code: firstCode,
                            type: firstCode ? 'snippet' : 'pattern',
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-rose-ink hover:bg-rose-soft"
                      >
                        <Heart className="h-3 w-3" aria-hidden="true" />
                        Like
                      </button>
                    </div>
                    <div className="space-y-3">
                      {segments.map((seg, idx) =>
                        seg.kind === 'code' ? (
                          <pre
                            key={idx}
                            className="overflow-x-auto rounded-md border border-line bg-canvas p-3 text-xs leading-relaxed text-ink"
                          >
                            <code>{seg.value}</code>
                          </pre>
                        ) : (
                          seg.value.trim() && (
                            <p key={idx} className="whitespace-pre-wrap break-words">
                              {seg.value.trim()}
                            </p>
                          )
                        ),
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {busy && streamSteps.length > 0 && (
            <div className="mx-auto mt-4 max-w-2xl rounded-lg border border-line bg-surface px-4 py-3">
              <div className="space-y-1.5">
                {streamSteps.map((st) => (
                  <div
                    key={st.step}
                    className={`flex items-center justify-between text-xs ${
                      st.status === 'error'
                        ? 'text-danger'
                        : st.status === 'done'
                          ? 'text-ok'
                          : st.status === 'active'
                            ? 'font-medium text-ink'
                            : 'text-ink-muted'
                    }`}
                  >
                    <span>{st.label}</span>
                    <span className="capitalize">
                      {st.status === 'active' ? 'Running' : st.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {streamError && (
            <div
              role="alert"
              className="mx-auto mt-4 max-w-2xl rounded-lg border border-danger/25 bg-danger/5 px-4 py-3 text-sm text-danger"
            >
              {streamError}
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="shrink-0 border-t border-line bg-surface p-4">
          {!keyConfigured && (
            <p className="mb-2.5 text-xs text-ink-muted">
              Set <code className="font-mono text-ink-soft">GEMINI_API_KEY</code> in{' '}
              <span className="font-medium text-ink-soft">Settings → Secrets</span> to run live
              Gemini generations. Saving and managing design memory works right now.
            </p>
          )}

          {lastMeta && (
            <div className="mb-2 flex flex-wrap items-center gap-x-2 text-[11px] text-ink-muted tabular-nums">
              <span>{lastMeta.model}</span>
              {typeof lastMeta.memory_used === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{lastMeta.memory_used} tastes injected</span>
                </>
              )}
              {lastMeta.input_type && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{lastMeta.input_type}</span>
                </>
              )}
            </div>
          )}

          <div className="rounded-lg border border-line bg-canvas p-2.5 focus-within:border-line-strong">
            <textarea
              value={prompt}
              onChange={(e) => onPromptChange(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !busy && prompt.trim()) {
                  e.preventDefault();
                  onSend();
                }
              }}
              rows={3}
              aria-label="Design prompt"
              placeholder="Describe a UI to design, or paste code for critique using your saved taste..."
              className="w-full resize-none bg-transparent text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
              <div className="flex min-w-0 items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".zip,.png,.jpg,.jpeg,.webp,.html,.vue,.css,.js,.ts,.tsx,.jsx,.md,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onFileUpload(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  aria-label="Upload file"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={busy}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-soft hover:bg-subtle hover:text-ink disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Upload</span>
                </button>
                <select
                  aria-label="Gemini model"
                  value={model}
                  onChange={(e) => onModelChange(e.target.value)}
                  className="min-w-0 max-w-[165px] truncate rounded-md border border-line bg-surface px-2 py-1.5 text-xs font-medium text-ink-soft sm:max-w-none"
                >
                  {(models.length > 0 ? models : [model]).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={onSend}
                disabled={busy || !prompt.trim()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-ink px-3.5 py-1.5 text-xs font-medium text-surface transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                {sending ? 'Analyzing...' : uploading ? 'Uploading...' : 'Send'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Right column: Code / Live Preview & Crystallize */}
      <section aria-label="Generated code and preview" className="flex flex-col bg-surface lg:min-h-0">
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-line px-5">
          <div className="flex items-center gap-4" role="tablist" aria-label="Output view">
            <button
              type="button"
              role="tab"
              aria-selected={previewTab === 'code'}
              onClick={() => setPreviewTab('code')}
              className={`inline-flex h-11 items-center gap-1.5 border-b-2 text-xs font-medium transition-colors ${
                previewTab === 'code'
                  ? 'border-ink text-ink'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              Code
              {codeBlocks.length > 0 && (
                <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                  {codeBlocks.length}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={previewTab === 'live'}
              onClick={() => setPreviewTab('live')}
              className={`inline-flex h-11 items-center gap-1.5 border-b-2 text-xs font-medium transition-colors ${
                previewTab === 'live'
                  ? 'border-ink text-ink'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Live Preview
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-canvas">
          {previewTab === 'code' ? (
            codeBlocks.length === 0 ? (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center px-6 text-center">
                <Code2 className="h-6 w-6 text-ink-muted/60" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium text-ink-soft">No code blocks yet</p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-ink-muted">
                  Extracted HTML, CSS, and Vue snippets from Gemini replies appear here with
                  one-click Like and Copy actions.
                </p>
              </div>
            ) : (
              <div className="space-y-4 p-5">
                {codeBlocks.map((block, idx) => (
                  <div
                    key={idx}
                    className="overflow-hidden rounded-lg border border-line bg-surface"
                  >
                    <div className="flex items-center justify-between border-b border-line bg-subtle/60 px-3.5 py-2">
                      <span className="font-mono text-[11px] font-medium text-ink-soft uppercase">
                        {block.lang || 'code'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenSaveModal({
                              title: `${(block.lang || 'UI').toUpperCase()} snippet`,
                              category: 'UI Component',
                              summary: 'Saved directly from Studio code output.',
                              code: block.code,
                              type: 'snippet',
                            })
                          }
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-rose-ink hover:bg-rose-soft"
                        >
                          <Heart className="h-3 w-3" aria-hidden="true" />
                          Like
                        </button>
                        <button
                          type="button"
                          onClick={() => copyCode(block.code, idx)}
                          className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-1 text-xs font-medium text-ink-soft hover:text-ink"
                        >
                          {copiedIdx === idx ? (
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
                    </div>
                    <pre className="overflow-x-auto p-3.5 text-xs leading-relaxed text-ink">
                      <code>{block.code}</code>
                    </pre>
                  </div>
                ))}
              </div>
            )
          ) : previewSrcDoc ? (
            <iframe
              title="Live component preview"
              sandbox="allow-scripts"
              srcDoc={previewSrcDoc}
              className="h-full min-h-[360px] w-full border-0 bg-white"
            />
          ) : (
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center px-6 text-center">
              <Eye className="h-6 w-6 text-ink-muted/60" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-ink-soft">No live preview available</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-ink-muted">
                Generate or upload an HTML document or Vue single-file component to render it
                here.
              </p>
            </div>
          )}
        </div>

        {/* Crystallize bar */}
        <div className="shrink-0 border-t border-line bg-surface px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={skillName}
              onChange={(e) => onSkillNameChange(e.target.value)}
              placeholder="Skill name to crystallize..."
              aria-label="Skill name"
              className="min-w-[160px] flex-1 rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted"
            />
            <button
              type="button"
              onClick={onCrystallize}
              disabled={crystalBusy || !lastReply}
              className="rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle disabled:opacity-40"
            >
              {crystalBusy ? 'Saving skill...' : 'Crystallize skill'}
            </button>
          </div>
          {crystalStatus && (
            <p
              className={`mt-1.5 text-xs ${
                crystalStatus.kind === 'ok' ? 'text-ok' : 'text-danger'
              }`}
            >
              {crystalStatus.text}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
