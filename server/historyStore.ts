import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { PROJECT_ROOT } from './crystallize.ts';

const HISTORY_DIR = path.join(PROJECT_ROOT, '.mcp_history');
const HISTORY_FILE = path.join(HISTORY_DIR, 'history.json');

export interface HistorySession {
  id: number;
  snippet: string;
  crystallized: boolean;
  timestamp: string;
  snapshot: Record<string, unknown> | null;
}

function ensureDir(): void {
  fs.mkdirSync(HISTORY_DIR, { recursive: true });
}

export function readAllHistory(): HistorySession[] {
  ensureDir();
  if (!fs.existsSync(HISTORY_FILE)) return [];
  try {
    const raw = fs.readFileSync(HISTORY_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistorySession[]) : [];
  } catch {
    return [];
  }
}

function writeAllHistory(sessions: HistorySession[]): void {
  ensureDir();
  const tmp = `${HISTORY_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(sessions, null, 2), 'utf-8');
  fs.renameSync(tmp, HISTORY_FILE);
}

export const historyRouter = Router();

historyRouter.get('/', (_req, res) => {
  res.json(readAllHistory());
});

historyRouter.post('/', (req, res) => {
  const body = req.body as Partial<HistorySession> | undefined;
  if (!body || typeof body.id !== 'number') {
    res.status(400).json({ detail: 'Valid numeric `id` is required.' });
    return;
  }

  const session: HistorySession = {
    id: body.id,
    snippet: typeof body.snippet === 'string' ? body.snippet : '',
    crystallized: Boolean(body.crystallized),
    timestamp: typeof body.timestamp === 'string' ? body.timestamp : '',
    snapshot:
      body.snapshot && typeof body.snapshot === 'object' ? body.snapshot : null,
  };

  const sessions = readAllHistory();
  const existing = sessions.find((s) => s.id === session.id);
  if (existing) {
    Object.assign(existing, session);
  } else {
    sessions.unshift(session);
  }
  writeAllHistory(sessions);
  res.json(session);
});

historyRouter.delete('/:sessionId', (req, res) => {
  const sessionId = Number(req.params.sessionId);
  if (!Number.isFinite(sessionId)) {
    res.status(400).json({ detail: 'Invalid session id.' });
    return;
  }
  const sessions = readAllHistory();
  const filtered = sessions.filter((s) => s.id !== sessionId);
  if (filtered.length === sessions.length) {
    res.status(404).json({ detail: 'Session not found' });
    return;
  }
  writeAllHistory(filtered);
  res.json({ deleted: sessionId });
});
