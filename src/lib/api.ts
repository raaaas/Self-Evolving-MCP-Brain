import type {
  AnalysisMeta,
  DesignLike,
  ExtensionInfo,
  HealthInfo,
  HistorySession,
  LibraryEntry,
  LikeCreatePayload,
} from '../types.ts';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, init);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const detail =
      data && typeof data === 'object' && 'detail' in data && typeof data.detail === 'string'
        ? data.detail
        : `HTTP ${resp.status}`;
    throw new Error(detail);
  }
  return data as T;
}

export function fetchHealth(): Promise<HealthInfo> {
  return requestJson<HealthInfo>('/health');
}

export function fetchModels(): Promise<{ models: string[]; default: string }> {
  return requestJson<{ models: string[]; default: string }>('/models');
}

export function fetchLikes(): Promise<DesignLike[]> {
  return requestJson<DesignLike[]>('/likes');
}

export function fetchTasteContext(): Promise<{
  total_count: number;
  active_count: number;
  context: string;
}> {
  return requestJson('/likes/context');
}

export function createLike(payload: LikeCreatePayload): Promise<DesignLike> {
  return requestJson<DesignLike>('/likes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateLike(
  id: string,
  patch: Partial<Pick<DesignLike, 'enabled' | 'title' | 'category' | 'summary'>>,
): Promise<DesignLike> {
  return requestJson<DesignLike>(`/likes/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
}

export function deleteLike(id: string): Promise<{ deleted: string }> {
  return requestJson(`/likes/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function loadStarterLikes(): Promise<{ added: number; items: DesignLike[] }> {
  return requestJson('/likes/starter', { method: 'POST' });
}

export function fetchHistory(): Promise<HistorySession[]> {
  return requestJson<HistorySession[]>('/history');
}

export function saveHistorySession(session: HistorySession): Promise<HistorySession> {
  return requestJson<HistorySession>('/history', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(session),
  });
}

export function fetchLibrary(): Promise<LibraryEntry[]> {
  return requestJson<LibraryEntry[]>('/library');
}

export function fetchLibraryContent(filename: string): Promise<{
  filename: string;
  name: string;
  rules: string;
  code_blocks: Array<{ lang: string; code: string }>;
}> {
  return requestJson(`/library/${encodeURIComponent(filename)}/content`);
}

export function deleteLibraryItem(filename: string): Promise<{ deleted: string }> {
  return requestJson(`/library/${encodeURIComponent(filename)}`, { method: 'DELETE' });
}

export function forkLibraryItem(filename: string): Promise<LibraryEntry> {
  return requestJson(`/library/${encodeURIComponent(filename)}/fork`, { method: 'POST' });
}

export function regenerateLibraryItem(
  filename: string,
  model: string,
): Promise<{ entry: LibraryEntry | null; new_reply: string }> {
  return requestJson(`/library/${encodeURIComponent(filename)}/regenerate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model }),
  });
}

export function crystallizeSkill(payload: {
  reply: string;
  skill_name: string;
  session_id: number | null;
}): Promise<{
  filename: string;
  skill_name: string;
  rules_chars: number;
  code_block_count: number;
}> {
  return requestJson('/crystallize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function fetchExtensionInfo(): Promise<ExtensionInfo> {
  return requestJson<ExtensionInfo>('/extension/info');
}

export interface StreamHandlers {
  onProgress: (step: string, message: string) => void;
  onResult: (data: AnalysisMeta & { reply: string }) => void;
  onError: (message: string) => void;
}

export async function consumeNdjsonStream(
  response: Response,
  handlers: StreamHandlers,
): Promise<void> {
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const msg =
      data && typeof data === 'object' && 'detail' in data && typeof data.detail === 'string'
        ? data.detail
        : `HTTP ${response.status}`;
    throw new Error(msg);
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error('Streaming response body unavailable.');

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const evt = JSON.parse(line) as {
          type?: string;
          step?: string;
          message?: string;
          reply?: string;
          model?: string;
          routed_via?: string | null;
          input_type?: string;
          memory_used?: number;
        };
        if (evt.type === 'progress' && evt.step) {
          handlers.onProgress(evt.step, evt.message || '');
        } else if (evt.type === 'result' && typeof evt.reply === 'string') {
          handlers.onResult({
            reply: evt.reply,
            model: evt.model || 'gemini-helium',
            routed_via: evt.routed_via,
            input_type: evt.input_type,
            memory_used: evt.memory_used,
          });
        } else if (evt.type === 'error') {
          handlers.onError(evt.message || 'Unknown error');
        }
      } catch {
        // ignore malformed NDJSON line
      }
    }
  }
}
