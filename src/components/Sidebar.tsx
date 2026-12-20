import {
  Sparkles,
  Heart,
  Puzzle,
  Layers,
  Plus,
  X,
} from 'lucide-react';
import type { AppView, HistorySession } from '../types.ts';
import { formatShortDate } from '../lib/preview.ts';

interface SidebarProps {
  view: AppView;
  onSelectView: (view: AppView) => void;
  activeLikesCount: number;
  totalLikesCount: number;
  skillsCount: number;
  sessions: HistorySession[];
  activeSessionId: number | null;
  onSelectSession: (session: HistorySession) => void;
  onNewSession: () => void;
  keyConfigured: boolean;
  open: boolean;
  onClose: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof Sparkles }> = [
  { id: 'studio', label: 'Studio', icon: Sparkles },
  { id: 'memory', label: 'Memory', icon: Heart },
  { id: 'extension', label: 'Extension', icon: Puzzle },
  { id: 'skills', label: 'Skills', icon: Layers },
];

export function Sidebar({
  view,
  onSelectView,
  activeLikesCount,
  totalLikesCount,
  skillsCount,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewSession,
  keyConfigured,
  open,
  onClose,
}: SidebarProps) {
  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-ink/20 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Workspace navigation"
        className={`fixed inset-y-0 left-0 z-40 flex w-[248px] shrink-0 flex-col border-r border-line bg-surface transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-line px-5">
          <button
            type="button"
            onClick={() => {
              onSelectView('studio');
              onClose();
            }}
            className="flex items-center gap-2 text-left"
          >
            <Heart className="h-4 w-4 text-rose-ink" fill="currentColor" aria-hidden="true" />
            <span className="font-display text-[15px] font-semibold tracking-tight text-ink">
              Taste Brain
            </span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="rounded-md p-1 text-ink-muted hover:bg-subtle hover:text-ink lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Primary" className="px-3 pt-4 pb-3">
          <ul className="space-y-0.5">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = view === id;
              const count =
                id === 'memory'
                  ? activeLikesCount
                  : id === 'skills'
                    ? skillsCount
                    : null;
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectView(id);
                      onClose();
                    }}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[13.5px] transition-colors ${
                      active
                        ? 'bg-subtle font-semibold text-ink'
                        : 'font-medium text-ink-soft hover:bg-subtle/70 hover:text-ink'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 ${
                          active
                            ? id === 'memory'
                              ? 'text-rose-ink'
                              : 'text-ink'
                            : 'text-ink-muted'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{label}</span>
                    </span>
                    {count !== null && (
                      <span className="font-mono text-xs text-ink-muted tabular-nums">
                        {count}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="mx-3 border-t border-line" />

        <div className="flex min-h-0 flex-1 flex-col px-3 pt-4 pb-3">
          <div className="mb-2 flex items-center justify-between px-2.5">
            <span className="text-[11px] font-medium tracking-wide text-ink-muted uppercase">
              Recent sessions
            </span>
            <button
              type="button"
              onClick={() => {
                onNewSession();
                onClose();
              }}
              aria-label="New session"
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-ink-soft hover:bg-subtle hover:text-ink"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              New
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">
            {sessions.length === 0 ? (
              <p className="px-2.5 py-3 text-xs leading-relaxed text-ink-muted">
                Analyses you run in Studio appear here.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {sessions.map((s) => {
                  const isActive = activeSessionId === s.id && view === 'studio';
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSession(s);
                          onClose();
                        }}
                        className={`block w-full rounded-md px-2.5 py-2 text-left transition-colors ${
                          isActive
                            ? 'bg-subtle text-ink'
                            : 'text-ink-soft hover:bg-subtle/70 hover:text-ink'
                        }`}
                      >
                        <div className="truncate text-[13px] font-medium">
                          {s.snippet || 'Untitled session'}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-muted">
                          <span className="tabular-nums">
                            {formatShortDate(s.timestamp) || 'Saved'}
                          </span>
                          {s.crystallized && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-ok">Crystallized</span>
                            </>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <div className="border-t border-line px-5 py-3.5 text-xs text-ink-muted">
          <div className="flex items-center justify-between">
            <span className="tabular-nums">
              {activeLikesCount}/{totalLikesCount} active tastes
            </span>
            <span className={keyConfigured ? 'text-ok' : 'text-ink-muted'}>
              {keyConfigured ? 'Gemini ready' : 'Key needed'}
            </span>
          </div>
        </div>
      </aside>
    </>
  );
}
