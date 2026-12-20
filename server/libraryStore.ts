import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import {
  SKILLS_DIR,
  buildMarkdown,
  extractCodeBlocks,
  extractRules,
  saveSkill,
} from './crystallize.ts';
import {
  DEFAULT_MODEL,
  GeminiAPIError,
  chat as llmChat,
  type LLMMessage,
} from './geminiClient.ts';
import { readAllHistory } from './historyStore.ts';

const INDEX_FILE = path.join(SKILLS_DIR, 'library_index.json');

export interface LibraryEntry {
  filename: string;
  name: string;
  tags: string[];
  category: string;
  crystallized_at: string;
  session_id: number | null;
  rule_chars: number;
  code_block_count: number;
  forked_from: string | null;
}

function safeSkillPath(filename: string): string | null {
  if (!filename || filename.includes('/') || filename.includes('\\') || filename.includes('..')) {
    return null;
  }
  const resolvedRoot = path.resolve(SKILLS_DIR);
  const resolvedTarget = path.resolve(resolvedRoot, filename);
  if (!resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  return resolvedTarget;
}

export function readIndex(): LibraryEntry[] {
  if (!fs.existsSync(INDEX_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf-8'));
    return Array.isArray(parsed) ? (parsed as LibraryEntry[]) : [];
  } catch {
    return [];
  }
}

export function writeIndex(entries: LibraryEntry[]): void {
  fs.mkdirSync(SKILLS_DIR, { recursive: true });
  const tmp = `${INDEX_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(entries, null, 2), 'utf-8');
  fs.renameSync(tmp, INDEX_FILE);
}

export function addEntry(entry: LibraryEntry): void {
  const entries = readIndex();
  entries.unshift(entry);
  writeIndex(entries);
}

export function updateEntry(
  filename: string,
  patch: Partial<LibraryEntry>,
): LibraryEntry | null {
  const entries = readIndex();
  for (const e of entries) {
    if (e.filename === filename) {
      Object.assign(e, patch);
      writeIndex(entries);
      return e;
    }
  }
  return null;
}

export function removeEntry(filename: string): boolean {
  const entries = readIndex();
  const filtered = entries.filter((e) => e.filename !== filename);
  if (filtered.length === entries.length) return false;
  writeIndex(filtered);
  const skillFile = safeSkillPath(filename);
  if (skillFile && fs.existsSync(skillFile)) {
    fs.unlinkSync(skillFile);
  }
  return true;
}

function deriveName(filename: string): string {
  const stem = path.basename(filename, '.md');
  let parts = stem.split('_');
  if (parts.length >= 2 && parts[0] === 'skill') {
    parts = parts.slice(1);
  }
  if (parts.length > 0 && parts[parts.length - 1].length === 12 && /^\d+$/.test(parts[parts.length - 1])) {
    parts = parts.slice(0, -1);
  }
  const name = parts
    .join(' ')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return name || 'Untitled Skill';
}

export function rebuildIndex(): number {
  if (!fs.existsSync(SKILLS_DIR)) return 0;
  const entries = readIndex();
  const indexed = new Set(entries.map((e) => e.filename));
  const files = fs
    .readdirSync(SKILLS_DIR)
    .filter((name) => name.startsWith('skill_') && name.endsWith('.md'))
    .sort();

  let added = 0;
  for (const fileName of files) {
    if (indexed.has(fileName)) continue;
    const fullPath = safeSkillPath(fileName);
    if (!fullPath) continue;
    const text = fs.readFileSync(fullPath, 'utf-8');
    const rulesText = extractRules(text);
    const blocks = extractCodeBlocks(text);
    entries.unshift({
      filename: fileName,
      name: deriveName(fileName),
      tags: [],
      category: 'Uncategorized',
      crystallized_at: '',
      session_id: null,
      rule_chars: rulesText.length,
      code_block_count: blocks.length,
      forked_from: null,
    });
    added += 1;
  }

  if (added > 0) {
    writeIndex(entries);
  }
  return added;
}

function parseTagJson(raw: string): { category: string; tags: string[] } {
  const match = /\{[^}]*\}/.exec(raw);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]) as { category?: unknown; tags?: unknown };
      const category = typeof parsed.category === 'string' ? parsed.category : 'Uncategorized';
      const tags = Array.isArray(parsed.tags)
        ? parsed.tags.filter((t): t is string => typeof t === 'string')
        : [];
      return { category, tags };
    } catch {
      // ignore invalid JSON
    }
  }
  return { category: 'Uncategorized', tags: [] };
}

export async function extractTagsViaLLM(
  skillName: string,
  rulesText: string,
  codeBlockCount: number,
  model?: string,
): Promise<{ tags: string[]; category: string }> {
  const rulesSnippet = rulesText.slice(0, 1500);
  const prompt =
    'You are a library curator. Given this crystallized skill:\n\n' +
    `Name: ${skillName}\n` +
    `Rules: ${rulesSnippet}\n` +
    `Code blocks: ${codeBlockCount} blocks\n\n` +
    'Suggest:\n' +
    '1. A short category (1-3 words, e.g. "Animation", "Layout", "UI Component", "Data")\n' +
    '2. 2-5 keyword tags (lowercase, single words or short phrases like "gsap", "flexbox", "dark-mode")\n\n' +
    'Respond with valid JSON only:\n' +
    '{"category": "...", "tags": ["..."]}';

  const messages: LLMMessage[] = [
    { role: 'system', content: 'You are a precise library curator. Respond with JSON only.' },
    { role: 'user', content: prompt },
  ];

  try {
    const result = await llmChat(messages, {
      model: model || DEFAULT_MODEL,
      jsonSchema: {
        type: 'object',
        properties: {
          category: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
        },
        required: ['category', 'tags'],
      },
    });
    return parseTagJson(result.content);
  } catch {
    return { tags: [], category: 'Uncategorized' };
  }
}

export const libraryRouter = Router();

libraryRouter.get('/:filename/content', (req, res) => {
  const filename = req.params.filename;
  const skillFile = safeSkillPath(filename);
  if (!skillFile || !fs.existsSync(skillFile)) {
    res.status(404).json({ detail: 'Skill file not found' });
    return;
  }
  const entries = readIndex();
  const entry = entries.find((e) => e.filename === filename);
  const text = fs.readFileSync(skillFile, 'utf-8');
  const rules = extractRules(text);
  const blocks = extractCodeBlocks(text);
  res.json({
    filename,
    name: entry ? entry.name : filename,
    rules,
    code_blocks: blocks,
  });
});

libraryRouter.get('/', (_req, res) => {
  let entries = readIndex();
  const added = rebuildIndex();
  if (added > 0) {
    entries = readIndex();
  }
  res.json(entries);
});

libraryRouter.delete('/:filename', (req, res) => {
  const filename = req.params.filename;
  if (!safeSkillPath(filename) || !removeEntry(filename)) {
    res.status(404).json({ detail: 'Library entry not found' });
    return;
  }
  res.json({ deleted: filename });
});

libraryRouter.post('/:filename/fork', (req, res) => {
  const filename = req.params.filename;
  const entries = readIndex();
  const sourceEntry = entries.find((e) => e.filename === filename);
  if (!sourceEntry) {
    res.status(404).json({ detail: 'Source library entry not found' });
    return;
  }

  const srcFile = safeSkillPath(filename);
  if (!srcFile || !fs.existsSync(srcFile)) {
    res.status(404).json({ detail: 'Source skill file not found' });
    return;
  }

  const text = fs.readFileSync(srcFile, 'utf-8');
  const rulesText = extractRules(text);
  const blocks = extractCodeBlocks(text);
  const forkName = `${sourceEntry.name || 'untitled'} Fork`;
  const result = saveSkill(forkName, rulesText, blocks);

  const newEntry: LibraryEntry = {
    filename: result.filename,
    name: forkName,
    tags: [...(sourceEntry.tags || [])],
    category: sourceEntry.category || 'Uncategorized',
    crystallized_at: new Date().toISOString(),
    session_id: null,
    rule_chars: rulesText.length,
    code_block_count: blocks.length,
    forked_from: filename,
  };
  addEntry(newEntry);
  res.json(newEntry);
});

libraryRouter.post('/:filename/regenerate', async (req, res) => {
  const filename = req.params.filename;
  const requestedModel =
    req.body && typeof req.body.model === 'string' && req.body.model
      ? req.body.model
      : DEFAULT_MODEL;

  const entries = readIndex();
  const entry = entries.find((e) => e.filename === filename);
  if (!entry) {
    res.status(404).json({ detail: 'Library entry not found' });
    return;
  }

  const skillFile = safeSkillPath(filename);
  if (!skillFile || !fs.existsSync(skillFile)) {
    res.status(404).json({ detail: 'Skill file not found' });
    return;
  }

  const currentText = fs.readFileSync(skillFile, 'utf-8');
  const currentRules = extractRules(currentText);
  const currentBlocks = extractCodeBlocks(currentText);
  const skillName = entry.name || 'Untitled Skill';

  const conversationParts: string[] = [];
  if (entry.session_id !== null && entry.session_id !== undefined) {
    const historySessions = readAllHistory();
    const session = historySessions.find((s) => s.id === entry.session_id);
    const msgs = session?.snapshot?.messages;
    if (Array.isArray(msgs) && msgs.length > 0) {
      conversationParts.push('[ORIGINAL CONVERSATION]');
      for (const m of msgs as Array<{ role?: string; content?: unknown }>) {
        const role = m.role || 'user';
        const content =
          typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? '');
        conversationParts.push(`${role.toUpperCase()}: ${content}`);
      }
      conversationParts.push('');
    }
  }

  conversationParts.push('[CURRENT SKILL]');
  conversationParts.push(currentText);

  const prompt =
    'You are improving a crystallized skill. Below is the original conversation that produced this skill (if available), followed by the current skill content. Please regenerate an improved version with better rules and code.\n\n' +
    conversationParts.join('\n') +
    '\n\nOutput format: Rules section first, then fenced code blocks.';

  const systemMsg =
    'You are a skill curator. Analyze the conversation and current skill. Produce clear architectural rules and well-structured code examples. Output rules as prose paragraphs, then code blocks in fenced format.';

  let llmResult;
  try {
    llmResult = await llmChat(
      [
        { role: 'system', content: systemMsg },
        { role: 'user', content: prompt },
      ],
      { model: requestedModel },
    );
  } catch (err) {
    const msg = err instanceof GeminiAPIError ? err.message : String(err);
    const status = err instanceof GeminiAPIError ? err.status : 502;
    res.status(status).json({ detail: msg });
    return;
  }

  let newRules = extractRules(llmResult.content);
  let newBlocks = extractCodeBlocks(llmResult.content);
  if (!newRules && newBlocks.length === 0) {
    newRules = currentRules;
    newBlocks = currentBlocks;
  }

  const mdContent = buildMarkdown(skillName, newRules, newBlocks);
  const tmp = `${skillFile}.tmp`;
  fs.writeFileSync(tmp, mdContent, 'utf-8');
  fs.renameSync(tmp, skillFile);

  let newTags = entry.tags || [];
  let newCategory = entry.category || 'Uncategorized';
  try {
    const extracted = await extractTagsViaLLM(
      skillName,
      newRules,
      newBlocks.length,
      requestedModel,
    );
    newTags = extracted.tags;
    newCategory = extracted.category;
  } catch {
    // keep existing tags/category on failure
  }

  const updated = updateEntry(filename, {
    tags: newTags,
    category: newCategory,
    crystallized_at: new Date().toISOString(),
    rule_chars: newRules.length,
    code_block_count: newBlocks.length,
  });

  res.json({
    entry: updated,
    new_reply: llmResult.content,
  });
});
