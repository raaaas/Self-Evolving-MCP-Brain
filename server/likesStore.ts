import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { PROJECT_ROOT } from './crystallize.ts';
import {
  STARTER_LIKES,
  buildTasteContext,
  validateLikeInput,
  type DesignLike,
} from './tasteMemory.ts';

const MEMORY_DIR = path.join(PROJECT_ROOT, '.mcp_memory');
const LIKES_FILE = path.join(MEMORY_DIR, 'likes.json');

function ensureDir(): void {
  fs.mkdirSync(MEMORY_DIR, { recursive: true });
}

export function readAllLikes(): DesignLike[] {
  ensureDir();
  if (!fs.existsSync(LIKES_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(LIKES_FILE, 'utf-8'));
    return Array.isArray(parsed) ? (parsed as DesignLike[]) : [];
  } catch {
    return [];
  }
}

function writeAllLikes(likes: DesignLike[]): void {
  ensureDir();
  const tmp = `${LIKES_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(likes, null, 2), 'utf-8');
  fs.renameSync(tmp, LIKES_FILE);
}

export function getActiveTasteContext(): string {
  return buildTasteContext(readAllLikes());
}

export const likesRouter = Router();

likesRouter.get('/', (_req, res) => {
  res.json(readAllLikes());
});

likesRouter.get('/context', (_req, res) => {
  const likes = readAllLikes();
  const activeCount = likes.filter((l) => l.enabled).length;
  res.json({
    total_count: likes.length,
    active_count: activeCount,
    context: buildTasteContext(likes),
  });
});

likesRouter.post('/', (req, res) => {
  const validated = validateLikeInput(req.body);
  if (!validated.ok) {
    res.status(400).json({ detail: validated.error });
    return;
  }

  const likes = readAllLikes();
  const item: DesignLike = {
    id: crypto.randomUUID(),
    ...validated.value,
    createdAt: new Date().toISOString(),
  };

  likes.unshift(item);
  writeAllLikes(likes);
  res.status(201).json(item);
});

likesRouter.post('/starter', (_req, res) => {
  const likes = readAllLikes();
  const existingTitles = new Set(likes.map((l) => l.title.toLowerCase()));
  const added: DesignLike[] = [];

  for (const starter of STARTER_LIKES) {
    if (existingTitles.has(starter.title.toLowerCase())) continue;
    const item: DesignLike = {
      id: crypto.randomUUID(),
      ...starter,
      createdAt: new Date().toISOString(),
    };
    likes.push(item);
    added.push(item);
  }

  writeAllLikes(likes);
  res.json({ added: added.length, items: likes });
});

likesRouter.patch('/:id', (req, res) => {
  const id = req.params.id;
  const likes = readAllLikes();
  const item = likes.find((l) => l.id === id);
  if (!item) {
    res.status(404).json({ detail: 'Liked item not found.' });
    return;
  }

  if (typeof req.body?.enabled === 'boolean') {
    item.enabled = req.body.enabled;
  }
  if (typeof req.body?.title === 'string' && req.body.title.trim()) {
    item.title = req.body.title.trim().slice(0, 120);
  }
  if (typeof req.body?.category === 'string' && req.body.category.trim()) {
    item.category = req.body.category.trim().slice(0, 40);
  }
  if (typeof req.body?.summary === 'string') {
    item.summary = req.body.summary.trim().slice(0, 2000);
  }

  writeAllLikes(likes);
  res.json(item);
});

likesRouter.delete('/:id', (req, res) => {
  const id = req.params.id;
  const likes = readAllLikes();
  const filtered = likes.filter((l) => l.id !== id);
  if (filtered.length === likes.length) {
    res.status(404).json({ detail: 'Liked item not found.' });
    return;
  }
  writeAllLikes(filtered);
  res.json({ deleted: id });
});
