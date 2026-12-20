import path from 'node:path';
import JSZip from 'jszip';

const SKIP_DIRS = new Set([
  'node_modules', '.git', '.svn', '.hg', '__pycache__',
  '.tox', '.venv', 'venv', '.mypy_cache', '.pytest_cache',
  'dist', 'build', '.next', '.nuxt', 'coverage',
]);

const TEXT_EXTENSIONS = new Set([
  '.html', '.htm', '.css', '.scss', '.sass', '.less',
  '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.mts', '.cts',
  '.vue', '.svelte',
  '.json', '.json5', '.yaml', '.yml', '.toml',
  '.py', '.rb', '.php', '.java', '.kt', '.rs', '.go', '.swift',
  '.c', '.cpp', '.h', '.hpp', '.cs',
  '.sh', '.bash', '.zsh', '.fish',
  '.md', '.mdx', '.txt', '.csv', '.xml', '.svg',
  '.env', '.env.local', '.env.development',
  '.astro', '.wasm',
]);

const EXTRA_TEXT_EXTENSIONS = new Set([
  '.txt', '.log', '.cfg', '.ini', '.conf', '.dockerfile',
  '.makefile', '.cmake', '.gradle',
]);

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp']);

const MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
};

const ZIP_BOMB_THRESHOLD = 50 * 1024 * 1024;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export interface UploadResult {
  upload_type: 'zip_text' | 'image' | 'text_file' | 'unknown';
  content: string | Array<Record<string, unknown>>;
  summary: string;
  filename: string;
}

function isBinary(buf: Buffer): boolean {
  const limit = Math.min(buf.length, 8192);
  for (let i = 0; i < limit; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

function isSafeZipPath(entryName: string): boolean {
  if (!entryName || entryName.endsWith('/')) return false;
  const normalized = entryName.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return false;
  const parts = normalized.split('/');
  for (const part of parts) {
    if (part === '..' || SKIP_DIRS.has(part)) return false;
  }
  return true;
}

function decodeStrictUtf8(buf: Buffer): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return null;
  }
}

export async function processZip(
  fileBytes: Buffer,
  originalFilename: string,
): Promise<UploadResult> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(fileBytes);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid ZIP file: ${msg}`);
  }

  const chunks: string[] = [];
  let totalExtracted = 0;
  let fileCount = 0;
  let skippedBinary = 0;
  let skippedUnrecognized = 0;

  const entryNames = Object.keys(zip.files).sort();
  for (const entryName of entryNames) {
    const entry = zip.files[entryName];
    if (entry.dir || !isSafeZipPath(entryName)) continue;

    const ext = path.posix.extname(entryName).toLowerCase();
    if (!TEXT_EXTENSIONS.has(ext)) {
      skippedUnrecognized += 1;
      continue;
    }

    const data = await entry.async('nodebuffer');
    totalExtracted += data.length;
    if (totalExtracted > ZIP_BOMB_THRESHOLD) {
      throw new Error(
        `ZIP extraction exceeded ${ZIP_BOMB_THRESHOLD} bytes (potential zip bomb). Aborted after ${fileCount} files.`,
      );
    }

    if (isBinary(data)) {
      skippedBinary += 1;
      continue;
    }

    const text = decodeStrictUtf8(data);
    if (text === null) {
      skippedBinary += 1;
      continue;
    }

    chunks.push(`--- ${entryName} ---\n${text}`);
    fileCount += 1;
  }

  if (chunks.length === 0) {
    return {
      upload_type: 'zip_text',
      content: '',
      summary: `ZIP '${originalFilename}' contained no readable code files. (skipped ${skippedUnrecognized} unrecognized, ${skippedBinary} binary)`,
      filename: originalFilename,
    };
  }

  const combined = chunks.join('\n\n');
  return {
    upload_type: 'zip_text',
    content: combined,
    summary: `ZIP '${originalFilename}': extracted ${fileCount} code files (${combined.length} chars). Skipped ${skippedUnrecognized} unrecognized, ${skippedBinary} binary.`,
    filename: originalFilename,
  };
}

export function processImage(fileBytes: Buffer, originalFilename: string): UploadResult {
  if (fileBytes.length > MAX_IMAGE_BYTES) {
    throw new Error(
      `Image too large: ${fileBytes.length} bytes (max ${MAX_IMAGE_BYTES}). Compress or resize before uploading.`,
    );
  }
  const ext = path.extname(originalFilename).toLowerCase();
  const mime = MIME_MAP[ext] || 'image/png';
  const b64 = fileBytes.toString('base64');
  const dataUrl = `data:${mime};base64,${b64}`;

  return {
    upload_type: 'image',
    content: [
      { type: 'text', text: `Analyze this image (screenshot) named '${originalFilename}'.` },
      { type: 'image_url', image_url: { url: dataUrl } },
    ],
    summary: `Image '${originalFilename}' (${fileBytes.length} bytes, ${mime}) encoded as base64.`,
    filename: originalFilename,
  };
}

export function processTextFile(fileBytes: Buffer, originalFilename: string): UploadResult {
  if (isBinary(fileBytes)) {
    throw new Error(
      `File '${originalFilename}' appears to be binary. Only text/code files are supported for direct upload.`,
    );
  }
  const text = decodeStrictUtf8(fileBytes);
  if (text === null) {
    throw new Error(`File '${originalFilename}' is not valid UTF-8 text.`);
  }
  return {
    upload_type: 'text_file',
    content: text,
    summary: `Text file '${originalFilename}' (${text.length} chars).`,
    filename: originalFilename,
  };
}

export async function processUpload(
  fileBytes: Buffer,
  filename: string,
): Promise<UploadResult> {
  const ext = path.extname(filename).toLowerCase();

  if (ext === '.zip') {
    return processZip(fileBytes, filename);
  }
  if (IMAGE_EXTENSIONS.has(ext)) {
    return processImage(fileBytes, filename);
  }
  if (TEXT_EXTENSIONS.has(ext) || EXTRA_TEXT_EXTENSIONS.has(ext)) {
    return processTextFile(fileBytes, filename);
  }

  if (!isBinary(fileBytes)) {
    const text = decodeStrictUtf8(fileBytes);
    if (text !== null) {
      return {
        upload_type: 'text_file',
        content: text,
        summary: `File '${filename}' (${text.length} chars, extension '${ext}' unrecognized, treated as text).`,
        filename,
      };
    }
  }

  throw new Error(
    `Unsupported file type: '${filename}' (extension '${ext}'). Upload .zip, .png/.jpg/.jpeg, or text/code files.`,
  );
}
