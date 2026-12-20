import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import cors from 'cors';
import multer from 'multer';
import JSZip from 'jszip';

import {
  SKILLS_DIR,
  crystallizeReply,
  saveSkill,
  type CodeBlock,
} from './server/crystallize.ts';
import {
  DEFAULT_MODEL,
  GeminiAPIError,
  chat as llmChat,
  isKeyConfigured,
  listModels as llmListModels,
  type LLMMessage,
} from './server/geminiClient.ts';
import { historyRouter } from './server/historyStore.ts';
import {
  addEntry,
  extractTagsViaLLM,
  libraryRouter,
} from './server/libraryStore.ts';
import { getActiveTasteContext, likesRouter, readAllLikes } from './server/likesStore.ts';
import { getRhythmStandards } from './server/mcpResource.ts';
import {
  buildBookmarkletHref,
  buildExtensionFiles,
} from './server/tasteMemory.ts';
import { processUpload } from './server/uploadHandler.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.join(__dirname, 'dist');

const SYSTEM_PROMPT =
  'Analyze this design/code input. Extract the core architectural patterns, ' +
  'UI/UX rules, and coding standards. Ask clarifying questions if the input ' +
  'is ambiguous. Generate a Vue.js/GSAP/Three.js sample code demonstrating ' +
  'this pattern.';

const TRANSPORT_NOTE =
  '\n\nOperational note: you have no internet access. Any URL content has been ' +
  'fetched for you and is included inline. Do not pretend to have browsed. ' +
  'Image URLs are delivered via vision when attached directly; video URLs cannot ' +
  'be watched — for video, ask the user to describe the relevant part.';

const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp)(\?.*)?$/i;
const VIDEO_EXT_RE = /\.(mp4|webm|mov|m3u8|ogg)(\?.*)?$/i;
const RAW_GITHUB_RE = /^https?:\/\/raw\.githubusercontent\.com\/.+/;
const GITHUB_RE = /^https?:\/\/github\.com\/.+/;
const CODEPEN_RE = /^https?:\/\/(codepen\.io|cp\.tt)\/.+/;
const HTTP_URL_RE = /^https?:\/\//i;

const FETCH_TIMEOUT_MS = 20_000;
const MAX_FETCH_BYTES = 200_000;

function getRequestOrigin(req: Request): string {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto =
    typeof forwardedProto === 'string'
      ? forwardedProto.split(',')[0].trim()
      : req.protocol || 'http';
  const host = req.get('host') || `localhost:${process.env.PORT || '3000'}`;
  return `${proto}://${host}`;
}

function buildSystemInstruction(useMemory: boolean): string {
  let instruction = SYSTEM_PROMPT + TRANSPORT_NOTE;
  if (useMemory) {
    const taste = getActiveTasteContext();
    if (taste) {
      instruction += `\n\n${taste}`;
    }
  }
  return instruction;
}

function classifyInput(raw: string): string {
  const s = raw.trim();
  if (!s) return 'raw_code';
  if (IMAGE_EXT_RE.test(s)) return 'image_url';
  if (VIDEO_EXT_RE.test(s)) return 'video_url';
  if (RAW_GITHUB_RE.test(s) || GITHUB_RE.test(s)) return 'github';
  if (CODEPEN_RE.test(s)) return 'codepen';
  if (HTTP_URL_RE.test(s)) return 'web_url';
  return 'raw_code';
}

async function fetchText(url: string): Promise<{ ok: boolean; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'self-evolving-brain/0.2' },
    });
    if (!resp.ok) {
      return { ok: false, text: `HTTP ${resp.status} ${resp.statusText}` };
    }
    const ctype = (resp.headers.get('content-type') || '').toLowerCase();
    const rawText = await resp.text();
    const text = rawText.slice(0, MAX_FETCH_BYTES);
    const truncated = rawText.length > MAX_FETCH_BYTES;
    const note = truncated ? ` (truncated to ${MAX_FETCH_BYTES} bytes)` : '';
    if (ctype.includes('html')) {
      return { ok: true, text: `[fetched HTML, ${text.length} bytes${note}]\n${text}` };
    }
    return {
      ok: true,
      text: `[fetched ${ctype || 'text'}, ${text.length} bytes${note}]\n${text}`,
    };
  } catch (err) {
    return { ok: false, text: err instanceof Error ? err.message : String(err) };
  } finally {
    clearTimeout(timer);
  }
}

function buildUserMessagesFromParts(
  raw: string,
  inputType: string,
  fetchOk: boolean,
  fetchResult: string,
): LLMMessage[] {
  if (inputType === 'image_url') {
    return [
      {
        role: 'user',
        content: [
          { type: 'text', text: `Analyze this image. ${raw}` },
          { type: 'image_url', image_url: { url: raw } },
        ],
      },
    ];
  }

  if (inputType === 'github' || inputType === 'codepen' || inputType === 'web_url') {
    const body = fetchOk
      ? `User submitted this URL: ${raw}\n\n${fetchResult}\n\nBase your analysis on the fetched content above.`
      : `User submitted this URL: ${raw}\n\n` +
        `Server-side fetch failed (${fetchResult}). The URL likely blocks ` +
        'automated requests (e.g. Cloudflare on CodePen, rate-limit on ' +
        'GitHub, etc.).\n\n' +
        'You MUST ask the user to paste the relevant code (HTML, CSS, JS) ' +
        'directly into the chat. Do NOT pretend you can see the page. ' +
        'Do NOT guess at the code.';
    return [{ role: 'user', content: body }];
  }

  if (inputType === 'video_url') {
    const body =
      `User submitted a video URL: ${raw}\n` +
      'You cannot watch video. Ask the user to describe the relevant part ' +
      'of the video or paste any associated code.';
    return [{ role: 'user', content: body }];
  }

  return [
    {
      role: 'user',
      content: `User submitted the following code/text to analyze:\n\n\`\`\`\n${raw}\n\`\`\``,
    },
  ];
}

function writeNdjson(res: Response, obj: Record<string, unknown>): void {
  res.write(`${JSON.stringify(obj)}\n`);
}

function startNdjson(res: Response): void {
  res.status(200);
  res.setHeader('Content-Type', 'application/x-ndjson');
  res.setHeader('X-Accel-Buffering', 'no');
  res.setHeader('Cache-Control', 'no-cache');
}

function sendLlmError(res: Response, err: unknown): void {
  if (err instanceof GeminiAPIError) {
    res.status(err.status).json({ detail: err.message });
    return;
  }
  const msg = err instanceof Error ? err.message : String(err);
  res.status(502).json({ detail: msg });
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '20mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 55 * 1024 * 1024 },
});

app.use('/history', historyRouter);
app.use('/library', libraryRouter);
app.use('/likes', likesRouter);

app.get('/health', (_req: Request, res: Response) => {
  const keyConfigured = isKeyConfigured();
  const likes = readAllLikes();
  const activeLikes = likes.filter((l) => l.enabled).length;
  res.json({
    status: keyConfigured ? 'ok' : 'degraded',
    provider: 'gemini',
    model: DEFAULT_MODEL,
    key_configured: keyConfigured,
    likes_total: likes.length,
    likes_active: activeLikes,
    error: keyConfigured
      ? null
      : 'GEMINI_API_KEY not configured in Settings > Secrets',
  });
});

app.get('/models', (_req: Request, res: Response) => {
  res.json({ models: llmListModels(), default: DEFAULT_MODEL });
});

app.get('/mcp/rhythm-standards', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(getRhythmStandards());
});

app.get('/extension/info', (req: Request, res: Response) => {
  const origin = getRequestOrigin(req);
  res.json({
    origin,
    endpoint: `${origin}/likes`,
    bookmarklet_href: buildBookmarkletHref(origin),
    download_url: `${origin}/extension/download`,
  });
});

app.get('/extension/download', async (req: Request, res: Response) => {
  try {
    const origin = getRequestOrigin(req);
    const files = buildExtensionFiles(origin);
    const zip = new JSZip();
    for (const [name, content] of Object.entries(files)) {
      zip.file(name, content);
    }
    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="design-memory-extension.zip"',
    );
    res.send(buf);
  } catch (err) {
    res.status(500).json({ detail: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/analyze_input', async (req: Request, res: Response) => {
  const input = typeof req.body?.input === 'string' ? req.body.input : '';
  const model =
    typeof req.body?.model === 'string' && req.body.model ? req.body.model : DEFAULT_MODEL;
  const stream = Boolean(req.body?.stream);
  const useMemory = req.body?.use_memory !== false;

  if (!input.trim()) {
    res.status(400).json({ detail: '`input` must not be empty.' });
    return;
  }

  const raw = input.trim();
  const systemInstruction = buildSystemInstruction(useMemory);
  const activeMemoryCount = useMemory ? readAllLikes().filter((l) => l.enabled).length : 0;

  if (stream) {
    startNdjson(res);
    writeNdjson(res, { type: 'progress', step: 'classify', message: 'Classifying input…' });
    const inputType = classifyInput(raw);

    let fetchOk = false;
    let fetchResult = '';
    if (inputType === 'github' || inputType === 'codepen' || inputType === 'web_url') {
      writeNdjson(res, {
        type: 'progress',
        step: 'fetch',
        message: `Fetching ${raw.slice(0, 60)}…`,
      });
      const fetched = await fetchText(raw);
      fetchOk = fetched.ok;
      fetchResult = fetched.text;
      writeNdjson(res, {
        type: 'progress',
        step: 'build',
        message: activeMemoryCount
          ? `Injecting ${activeMemoryCount} liked design memories…`
          : 'Building prompt…',
      });
    } else if (inputType === 'image_url') {
      writeNdjson(res, { type: 'progress', step: 'build', message: 'Building vision prompt…' });
    } else {
      writeNdjson(res, {
        type: 'progress',
        step: 'build',
        message: activeMemoryCount
          ? `Injecting ${activeMemoryCount} liked design memories…`
          : 'Building prompt…',
      });
    }

    const messages = buildUserMessagesFromParts(raw, inputType, fetchOk, fetchResult);
    writeNdjson(res, { type: 'progress', step: 'llm', message: 'Analyzing with Gemini…' });
    try {
      const result = await llmChat(messages, { model, systemInstruction });
      writeNdjson(res, {
        type: 'result',
        reply: result.content,
        model: result.model,
        routed_via: result.routed_via,
        input_type: inputType,
        memory_used: activeMemoryCount,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      writeNdjson(res, { type: 'error', message: msg });
    }
    writeNdjson(res, { type: 'done' });
    res.end();
    return;
  }

  const inputType = classifyInput(raw);
  let fetchOk = false;
  let fetchResult = '';
  if (inputType === 'github' || inputType === 'codepen' || inputType === 'web_url') {
    const fetched = await fetchText(raw);
    fetchOk = fetched.ok;
    fetchResult = fetched.text;
  }
  const messages = buildUserMessagesFromParts(raw, inputType, fetchOk, fetchResult);
  try {
    const result = await llmChat(messages, { model, systemInstruction });
    res.json({
      reply: result.content,
      model: result.model,
      routed_via: result.routed_via,
      input_type: inputType,
      memory_used: activeMemoryCount,
    });
  } catch (err) {
    sendLlmError(res, err);
  }
});

app.post('/upload', upload.single('file'), async (req: Request, res: Response) => {
  const file = req.file;
  const requestedModel =
    typeof req.body?.model === 'string' && req.body.model ? req.body.model : DEFAULT_MODEL;
  const stream = req.body?.stream === 'true' || req.body?.stream === true;
  const useMemory = req.body?.use_memory !== 'false' && req.body?.use_memory !== false;

  if (!file || !file.originalname) {
    res.status(400).json({ detail: 'No filename provided.' });
    return;
  }
  if (!file.buffer || file.buffer.length === 0) {
    res.status(400).json({ detail: 'Uploaded file is empty.' });
    return;
  }

  const systemInstruction = buildSystemInstruction(useMemory);
  const activeMemoryCount = useMemory ? readAllLikes().filter((l) => l.enabled).length : 0;

  const buildUploadMessages = (
    uploadResult: Awaited<ReturnType<typeof processUpload>>,
  ): LLMMessage[] => {
    if (uploadResult.upload_type === 'image') {
      return [{ role: 'user', content: uploadResult.content as LLMMessage['content'] }];
    }
    const body =
      `User uploaded a file: ${uploadResult.filename}\n` +
      `Summary: ${uploadResult.summary}\n\n` +
      `\`\`\`\n${String(uploadResult.content)}\n\`\`\``;
    return [{ role: 'user', content: body }];
  };

  if (stream) {
    startNdjson(res);
    writeNdjson(res, {
      type: 'progress',
      step: 'reading',
      message: `Reading ${file.originalname} (${file.buffer.length} bytes)…`,
    });
    writeNdjson(res, { type: 'progress', step: 'processing', message: 'Processing file…' });

    let uploadResult;
    try {
      uploadResult = await processUpload(file.buffer, file.originalname);
    } catch (err) {
      writeNdjson(res, { type: 'error', message: err instanceof Error ? err.message : String(err) });
      writeNdjson(res, { type: 'done' });
      res.end();
      return;
    }

    const messages = buildUploadMessages(uploadResult);
    writeNdjson(res, {
      type: 'progress',
      step: 'llm',
      message: activeMemoryCount
        ? `Analyzing with Gemini (${activeMemoryCount} likes active)…`
        : 'Analyzing with Gemini…',
    });
    try {
      const result = await llmChat(messages, { model: requestedModel, systemInstruction });
      writeNdjson(res, {
        type: 'result',
        reply: result.content,
        model: result.model,
        routed_via: result.routed_via,
        input_type: uploadResult.upload_type,
        memory_used: activeMemoryCount,
      });
    } catch (err) {
      writeNdjson(res, { type: 'error', message: err instanceof Error ? err.message : String(err) });
    }
    writeNdjson(res, { type: 'done' });
    res.end();
    return;
  }

  let uploadResult;
  try {
    uploadResult = await processUpload(file.buffer, file.originalname);
  } catch (err) {
    res.status(400).json({ detail: err instanceof Error ? err.message : String(err) });
    return;
  }

  try {
    const result = await llmChat(buildUploadMessages(uploadResult), {
      model: requestedModel,
      systemInstruction,
    });
    res.json({
      reply: result.content,
      model: result.model,
      routed_via: result.routed_via,
      input_type: uploadResult.upload_type,
      memory_used: activeMemoryCount,
    });
  } catch (err) {
    sendLlmError(res, err);
  }
});

app.post('/chat', async (req: Request, res: Response) => {
  const history = Array.isArray(req.body?.history) ? (req.body.history as LLMMessage[]) : [];
  const message = typeof req.body?.message === 'string' ? req.body.message : '';
  const model =
    typeof req.body?.model === 'string' && req.body.model ? req.body.model : DEFAULT_MODEL;
  const stream = Boolean(req.body?.stream);
  const useMemory = req.body?.use_memory !== false;

  if (!message.trim()) {
    res.status(400).json({ detail: '`message` must not be empty.' });
    return;
  }

  const systemInstruction = buildSystemInstruction(useMemory);
  const activeMemoryCount = useMemory ? readAllLikes().filter((l) => l.enabled).length : 0;

  const messages: LLMMessage[] = [
    ...history.map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: message },
  ];

  if (stream) {
    startNdjson(res);
    writeNdjson(res, {
      type: 'progress',
      step: 'llm',
      message: activeMemoryCount
        ? `Generating with Gemini (${activeMemoryCount} likes active)…`
        : 'Generating with Gemini…',
    });
    try {
      const result = await llmChat(messages, { model, systemInstruction });
      writeNdjson(res, {
        type: 'result',
        reply: result.content,
        model: result.model,
        routed_via: result.routed_via,
        input_type: 'chat',
        memory_used: activeMemoryCount,
      });
    } catch (err) {
      writeNdjson(res, { type: 'error', message: err instanceof Error ? err.message : String(err) });
    }
    writeNdjson(res, { type: 'done' });
    res.end();
    return;
  }

  try {
    const result = await llmChat(messages, { model, systemInstruction });
    res.json({
      reply: result.content,
      model: result.model,
      routed_via: result.routed_via,
      input_type: 'chat',
      memory_used: activeMemoryCount,
    });
  } catch (err) {
    sendLlmError(res, err);
  }
});

app.post('/crystallize', async (req: Request, res: Response) => {
  const reply = typeof req.body?.reply === 'string' ? req.body.reply : '';
  const skillName = typeof req.body?.skill_name === 'string' ? req.body.skill_name : null;
  const rulesOverride = typeof req.body?.rules === 'string' ? req.body.rules : undefined;
  const codeBlocksOverride = Array.isArray(req.body?.code_blocks)
    ? (req.body.code_blocks as Array<{ lang?: string; code?: string }>)
    : undefined;
  const sessionId = typeof req.body?.session_id === 'number' ? req.body.session_id : null;

  if (!reply.trim()) {
    res.status(400).json({ detail: '`reply` must not be empty.' });
    return;
  }

  let result;
  if (rulesOverride !== undefined || codeBlocksOverride !== undefined) {
    const blocks: CodeBlock[] = (codeBlocksOverride || [])
      .filter((b) => typeof b.code === 'string' && b.code.trim().length > 0)
      .map((b) => ({ lang: (b.lang || '').toLowerCase(), code: b.code || '' }));
    result = saveSkill(
      (skillName || '').trim() || 'untitled-skill',
      (rulesOverride || '').trim(),
      blocks,
    );
  } else {
    result = crystallizeReply(reply, skillName);
  }

  const available = fs.existsSync(SKILLS_DIR) && fs.readdirSync(SKILLS_DIR).includes(result.filename);

  let tags: string[] = [];
  let category = 'Uncategorized';
  let libAdded = false;

  try {
    const extracted = await extractTagsViaLLM(
      result.skill_name,
      result.rules_text,
      result.code_blocks.length,
    );
    tags = extracted.tags;
    category = extracted.category;
  } catch {
    // non-fatal tagging failure
  }

  try {
    addEntry({
      filename: result.filename,
      name: result.skill_name,
      tags,
      category,
      crystallized_at: new Date().toISOString(),
      session_id: sessionId,
      rule_chars: result.rules_text.length,
      code_block_count: result.code_blocks.length,
      forked_from: null,
    });
    libAdded = true;
  } catch {
    // non-fatal index failure
  }

  res.json({
    status: 'crystallized',
    filename: result.filename,
    skill_name: result.skill_name,
    saved_path: result.saved_path,
    rules_chars: result.rules_text.length,
    code_block_count: result.code_blocks.length,
    available_to_mcp: available,
    tags,
    category,
    library_entry_added: libAdded,
  });
});

if (process.env.NODE_ENV === 'production' && fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (_req: Request, res: Response) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
} else {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: { middlewareMode: true, allowedHosts: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
}

const PORT = Number(process.env.PORT || '3000');
app.listen(PORT, '0.0.0.0', () => {
  console.log(`[server] Self-Evolving MCP Brain listening on http://0.0.0.0:${PORT}`);
});
