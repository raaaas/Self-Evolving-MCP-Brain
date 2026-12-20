import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Heart, Menu } from 'lucide-react';
import {
  consumeNdjsonStream,
  createLike,
  crystallizeSkill,
  deleteLibraryItem,
  deleteLike,
  fetchHealth,
  fetchHistory,
  fetchLibrary,
  fetchLikes,
  fetchModels,
  forkLibraryItem,
  loadStarterLikes,
  regenerateLibraryItem,
  saveHistorySession,
  updateLike,
} from './lib/api.ts';
import { extractCodeBlocks } from './lib/preview.ts';
import type {
  AnalysisMeta,
  AppView,
  ChatMessage,
  CodeBlock,
  DesignLike,
  HealthInfo,
  HistorySession,
  LibraryEntry,
  LikeCreatePayload,
  StreamStep,
} from './types.ts';
import { Sidebar } from './components/Sidebar.tsx';
import { StudioView } from './components/StudioView.tsx';
import { MemoryView } from './components/MemoryView.tsx';
import { ExtensionView } from './components/ExtensionView.tsx';
import { SkillsView } from './components/SkillsView.tsx';
import { SaveLikeModal } from './components/SaveLikeModal.tsx';
import { Toast, type ToastState } from './components/Toast.tsx';

const VIEW_TITLES: Record<AppView, string> = {
  studio: 'Studio',
  memory: 'Design Memory',
  extension: 'Extension Kit',
  skills: 'Crystallized Skills',
};

const DEFAULT_STEPS: StreamStep[] = [
  { step: 'connect', label: 'Connecting to Gemini', status: 'pending' },
  { step: 'analyze', label: 'Analyzing with saved taste', status: 'pending' },
  { step: 'format', label: 'Extracting code & notes', status: 'pending' },
];

export default function App() {
  const [view, setView] = useState<AppView>('studio');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [models, setModels] = useState<string[]>(['gemini-helium', 'gemini-3.5-flash-lite']);
  const [model, setModel] = useState('gemini-helium');

  const [likes, setLikes] = useState<DesignLike[]>([]);
  const [likesLoading, setLikesLoading] = useState(true);
  const [useMemory, setUseMemory] = useState(true);

  const [sessions, setSessions] = useState<HistorySession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);

  const [library, setLibrary] = useState<LibraryEntry[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [busySkillFile, setBusySkillFile] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [codeBlocks, setCodeBlocks] = useState<CodeBlock[]>([]);
  const [lastReply, setLastReply] = useState('');
  const [lastMeta, setLastMeta] = useState<AnalysisMeta | null>(null);
  const [prompt, setPrompt] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [streamError, setStreamError] = useState('');
  const [streamSteps, setStreamSteps] = useState<StreamStep[]>([]);

  const [skillName, setSkillName] = useState('');
  const [crystalBusy, setCrystalBusy] = useState(false);
  const [crystalStatus, setCrystalStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null,
  );

  const [likeModalOpen, setLikeModalOpen] = useState(false);
  const [likeModalInitial, setLikeModalInitial] = useState<Partial<LikeCreatePayload> | undefined>(
    undefined,
  );
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const activeLikesCount = useMemo(() => likes.filter((l) => l.enabled).length, [likes]);

  const notify = useCallback((kind: 'ok' | 'err', text: string) => {
    const id = Date.now();
    setToast({ id, kind, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 3400);
  }, []);

  const refreshHealth = useCallback(async () => {
    try {
      const h = await fetchHealth();
      setHealth(h);
    } catch {
      setHealth(null);
    }
  }, []);

  const loadAll = useCallback(async () => {
    refreshHealth();
    fetchModels()
      .then((res) => {
        if (res.models?.length) {
          setModels(res.models);
          setModel(res.default || res.models[0]);
        }
      })
      .catch(() => {});

    fetchLikes()
      .then((data) => setLikes(data))
      .catch((err) => notify('err', err instanceof Error ? err.message : 'Failed to load likes.'))
      .finally(() => setLikesLoading(false));

    fetchHistory()
      .then((data) => setSessions(data))
      .catch(() => {});

    fetchLibrary()
      .then((data) => setLibrary(data))
      .catch(() => {})
      .finally(() => setLibraryLoading(false));
  }, [notify, refreshHealth]);

  useEffect(() => {
    loadAll();
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [loadAll]);

  function openSaveModal(prefill?: Partial<LikeCreatePayload>) {
    setLikeModalInitial(prefill);
    setLikeModalOpen(true);
  }

  async function handleSaveLike(payload: LikeCreatePayload) {
    const created = await createLike(payload);
    setLikes((prev) => [created, ...prev]);
    refreshHealth();
    notify('ok', `Saved "${created.title}" to Design Memory.`);
  }

  async function handleToggleLikeEnabled(like: DesignLike) {
    try {
      const updated = await updateLike(like.id, { enabled: !like.enabled });
      setLikes((prev) => prev.map((item) => (item.id === like.id ? updated : item)));
      refreshHealth();
      notify(
        'ok',
        updated.enabled ? `Activated "${updated.title}".` : `Paused "${updated.title}".`,
      );
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not update taste.');
    }
  }

  async function handleDeleteLike(id: string) {
    const target = likes.find((l) => l.id === id);
    try {
      await deleteLike(id);
      setLikes((prev) => prev.filter((l) => l.id !== id));
      refreshHealth();
      notify('ok', target ? `Removed "${target.title}".` : 'Removed from Design Memory.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not delete item.');
    }
  }

  async function handleLoadStarters() {
    try {
      const res = await loadStarterLikes();
      const fresh = await fetchLikes();
      setLikes(fresh);
      refreshHealth();
      notify(
        'ok',
        res.added > 0
          ? `Added ${res.added} starter tastes.`
          : 'Starter tastes are already saved.',
      );
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not load starter tastes.');
    }
  }

  function handleUseInStudio(like: DesignLike) {
    const snippet = like.code ? `\n\nReference snippet:\n\`\`\`\n${like.code.slice(0, 1200)}\n\`\`\`` : '';
    setPrompt(
      `Design a component inspired by "${like.title}" (${like.category}): ${like.summary}${snippet}`,
    );
    setView('studio');
  }

  function handleNewSession() {
    setActiveSessionId(null);
    setMessages([]);
    setCodeBlocks([]);
    setLastReply('');
    setLastMeta(null);
    setStreamError('');
    setStreamSteps([]);
    setSkillName('');
    setCrystalStatus(null);
    setView('studio');
  }

  function handleSelectSession(session: HistorySession) {
    setActiveSessionId(session.id);
    if (session.snapshot) {
      setMessages(session.snapshot.messages || []);
      setCodeBlocks(session.snapshot.codeBlocks || []);
      setLastReply(session.snapshot.lastReply || '');
      setLastMeta(session.snapshot.lastMeta || null);
      setSkillName(session.snapshot.skillName || '');
      setCrystalStatus(session.snapshot.crystalStatus || null);
    }
    setStreamError('');
    setView('studio');
  }

  async function persistSnapshot(
    snippet: string,
    nextMessages: ChatMessage[],
    nextBlocks: CodeBlock[],
    nextReply: string,
    nextMeta: AnalysisMeta | null,
    crystallized = false,
    idOverride?: number | null,
  ) {
    const id = idOverride ?? activeSessionId ?? Date.now();
    const record: HistorySession = {
      id,
      snippet: snippet.slice(0, 80),
      crystallized,
      timestamp: new Date().toISOString(),
      snapshot: {
        messages: nextMessages,
        codeBlocks: nextBlocks,
        lastReply: nextReply,
        lastMeta: nextMeta,
        skillName,
        crystalStatus,
      },
    };
    setActiveSessionId(id);
    try {
      await saveHistorySession(record);
      setSessions((prev) => {
        const rest = prev.filter((s) => s.id !== id);
        return [record, ...rest].slice(0, 50);
      });
    } catch {
      // keep local state responsive even if history save fails
    }
    return id;
  }

  function advanceStreamStep(stepKey: string) {
    setStreamSteps((prev) => {
      const idx = prev.findIndex((s) => s.step === stepKey);
      if (idx === -1) return [...prev, { step: stepKey, label: stepKey, status: 'active' }];
      return prev.map((s, i) => ({
        ...s,
        status: i < idx ? 'done' : i === idx ? 'active' : s.status,
      }));
    });
  }

  async function handleSend() {
    const text = prompt.trim();
    if (!text || sending || uploading) return;

    const userMsg: ChatMessage = { role: 'user', content: text };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setPrompt('');
    setStreamError('');
    setCrystalStatus(null);
    setSending(true);
    setStreamSteps(DEFAULT_STEPS.map((s, i) => ({ ...s, status: i === 0 ? 'active' : 'pending' })));

    try {
      const response = await fetch('/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: text, model, use_memory: useMemory }),
      });

      let receivedResult = false;
      await consumeNdjsonStream(response, {
        onProgress: (step) => advanceStreamStep(step),
        onResult: (data) => {
          receivedResult = true;
          const replyMsg: ChatMessage = { role: 'assistant', content: data.reply };
          const finalMessages = [...nextMessages, replyMsg];
          const blocks = extractCodeBlocks(data.reply);
          const meta: AnalysisMeta = {
            model: data.model,
            routed_via: data.routed_via,
            input_type: data.input_type,
            memory_used: data.memory_used,
          };
          setMessages(finalMessages);
          setCodeBlocks(blocks);
          setLastReply(data.reply);
          setLastMeta(meta);
          setStreamSteps((prev) => prev.map((s) => ({ ...s, status: 'done' })));
          void persistSnapshot(text, finalMessages, blocks, data.reply, meta);
        },
        onError: (msg) => {
          setStreamError(msg);
          setStreamSteps((prev) =>
            prev.map((s) => (s.status === 'active' ? { ...s, status: 'error' } : s)),
          );
        },
      });
      if (!receivedResult && !streamError) {
        // stream finished without explicit result or error
      }
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : 'Request failed.');
      setStreamSteps((prev) =>
        prev.map((s) => (s.status === 'active' ? { ...s, status: 'error' } : s)),
      );
    } finally {
      setSending(false);
    }
  }

  async function handleFileUpload(file: File) {
    if (sending || uploading) return;
    setUploading(true);
    setStreamError('');
    setCrystalStatus(null);
    setStreamSteps(DEFAULT_STEPS.map((s, i) => ({ ...s, status: i === 0 ? 'active' : 'pending' })));

    const userMsg: ChatMessage = {
      role: 'user',
      content: `Uploaded ${file.name}${prompt.trim() ? `\n\n${prompt.trim()}` : ''}`,
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);

    try {
      const form = new FormData();
      form.append('file', file);
      form.append('model', model);
      form.append('prompt', prompt.trim());
      form.append('use_memory', String(useMemory));
      setPrompt('');

      const response = await fetch('/upload', { method: 'POST', body: form });
      await consumeNdjsonStream(response, {
        onProgress: (step) => advanceStreamStep(step),
        onResult: (data) => {
          const replyMsg: ChatMessage = { role: 'assistant', content: data.reply };
          const finalMessages = [...nextMessages, replyMsg];
          const blocks = extractCodeBlocks(data.reply);
          const meta: AnalysisMeta = {
            model: data.model,
            routed_via: data.routed_via,
            input_type: data.input_type,
            memory_used: data.memory_used,
          };
          setMessages(finalMessages);
          setCodeBlocks(blocks);
          setLastReply(data.reply);
          setLastMeta(meta);
          setStreamSteps((prev) => prev.map((s) => ({ ...s, status: 'done' })));
          void persistSnapshot(`Uploaded ${file.name}`, finalMessages, blocks, data.reply, meta);
        },
        onError: (msg) => {
          setStreamError(msg);
          setStreamSteps((prev) =>
            prev.map((s) => (s.status === 'active' ? { ...s, status: 'error' } : s)),
          );
        },
      });
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleCrystallize() {
    if (!lastReply || crystalBusy) return;
    setCrystalBusy(true);
    setCrystalStatus(null);
    try {
      const res = await crystallizeSkill({
        reply: lastReply,
        skill_name: skillName.trim() || `design-skill-${Date.now()}`,
        session_id: activeSessionId,
      });
      setCrystalStatus({
        kind: 'ok',
        text: `Saved "${res.skill_name}" (${res.code_block_count} snippets) to MCP library.`,
      });
      const updatedLib = await fetchLibrary();
      setLibrary(updatedLib);
      if (activeSessionId) {
        const current = sessions.find((s) => s.id === activeSessionId);
        if (current) {
          void persistSnapshot(
            current.snippet,
            messages,
            codeBlocks,
            lastReply,
            lastMeta,
            true,
            activeSessionId,
          );
        }
      }
      notify('ok', `Crystallized "${res.skill_name}".`);
    } catch (err) {
      setCrystalStatus({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to crystallize skill.',
      });
    } finally {
      setCrystalBusy(false);
    }
  }

  async function handleForkSkill(filename: string) {
    setBusySkillFile(filename);
    try {
      const forked = await forkLibraryItem(filename);
      setLibrary((prev) => [forked, ...prev]);
      notify('ok', `Forked "${forked.name}".`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not fork skill.');
    } finally {
      setBusySkillFile(null);
    }
  }

  async function handleRegenerateSkill(filename: string) {
    setBusySkillFile(filename);
    try {
      await regenerateLibraryItem(filename, model);
      const updated = await fetchLibrary();
      setLibrary(updated);
      notify('ok', 'Skill refined with Gemini.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not refine skill.');
    } finally {
      setBusySkillFile(null);
    }
  }

  async function handleDeleteSkill(filename: string) {
    setBusySkillFile(filename);
    try {
      await deleteLibraryItem(filename);
      setLibrary((prev) => prev.filter((item) => item.filename !== filename));
      notify('ok', 'Deleted crystallized skill.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not delete skill.');
    } finally {
      setBusySkillFile(null);
    }
  }

  return (
    <div className="flex h-full min-h-0 bg-canvas text-ink">
      <Sidebar
        view={view}
        onSelectView={setView}
        activeLikesCount={activeLikesCount}
        totalLikesCount={likes.length}
        skillsCount={library.length}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelectSession={handleSelectSession}
        onNewSession={handleNewSession}
        keyConfigured={Boolean(health?.key_configured)}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-line bg-surface px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="rounded-md p-1.5 text-ink-soft hover:bg-subtle hover:text-ink lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <h1 className="truncate text-base font-semibold tracking-tight text-ink">
              {VIEW_TITLES[view]}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => openSaveModal()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-rose-ink px-3.5 py-2 text-xs font-medium whitespace-nowrap text-white transition-opacity hover:opacity-90 sm:text-sm"
          >
            <Heart className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" />
            Save to Memory
          </button>
        </header>

        <main className="flex min-h-0 flex-1 flex-col">
          {view === 'studio' && (
            <StudioView
              messages={messages}
              codeBlocks={codeBlocks}
              lastReply={lastReply}
              lastMeta={lastMeta}
              sending={sending}
              uploading={uploading}
              streamError={streamError}
              streamSteps={streamSteps}
              prompt={prompt}
              onPromptChange={setPrompt}
              onSend={handleSend}
              onFileUpload={handleFileUpload}
              useMemory={useMemory}
              onToggleMemory={() => setUseMemory((v) => !v)}
              activeLikesCount={activeLikesCount}
              totalLikesCount={likes.length}
              models={models}
              model={model}
              onModelChange={setModel}
              keyConfigured={Boolean(health?.key_configured)}
              skillName={skillName}
              onSkillNameChange={setSkillName}
              crystalBusy={crystalBusy}
              crystalStatus={crystalStatus}
              onCrystallize={handleCrystallize}
              onOpenSaveModal={openSaveModal}
              onLoadStarters={handleLoadStarters}
              onOpenExtension={() => setView('extension')}
              onOpenMemory={() => setView('memory')}
              onNotify={notify}
            />
          )}

          {view === 'memory' && (
            <MemoryView
              likes={likes}
              loading={likesLoading}
              onToggleEnabled={handleToggleLikeEnabled}
              onDelete={handleDeleteLike}
              onLoadStarters={handleLoadStarters}
              onUseInStudio={handleUseInStudio}
              onOpenSaveModal={openSaveModal}
              onNotify={notify}
            />
          )}

          {view === 'extension' && <ExtensionView onNotify={notify} />}

          {view === 'skills' && (
            <SkillsView
              items={library}
              loading={libraryLoading}
              busyFile={busySkillFile}
              onFork={handleForkSkill}
              onRegenerate={handleRegenerateSkill}
              onDelete={handleDeleteSkill}
              onOpenStudio={() => setView('studio')}
            />
          )}
        </main>
      </div>

      <SaveLikeModal
        open={likeModalOpen}
        initial={likeModalInitial}
        onClose={() => setLikeModalOpen(false)}
        onSave={handleSaveLike}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
