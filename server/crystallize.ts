import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '..');
export const SKILLS_DIR = path.join(PROJECT_ROOT, '.mcp_skills');

export const FENCE_SOURCE = '```(\\w+)?\\n([\\s\\S]*?)```';

const RULES_HEADING_RE =
  /^\s*(?:#+\s*)?(?:core\s+(?:architectural\s+)?rules?|architectural\s+patterns?|rules?\s+and\s+standards?|coding\s+standards?|ui\/?ux\s+rules?|summary|analysis)\b[^\n]*$/im;

export interface CodeBlock {
  lang: string;
  code: string;
}

export interface CrystallizeResult {
  saved_path: string;
  skill_name: string;
  filename: string;
  rules_text: string;
  code_blocks: CodeBlock[];
}

export function extractCodeBlocks(text: string): CodeBlock[] {
  const re = new RegExp(FENCE_SOURCE, 'gm');
  const out: CodeBlock[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    out.push({
      lang: (match[1] || '').toLowerCase(),
      code: match[2].replace(/\n+$/, ''),
    });
  }
  return out;
}

export function extractRules(text: string): string {
  if (!text.trim()) return '';

  const m = RULES_HEADING_RE.exec(text);
  if (m) {
    const rest = text.slice(m.index + m[0].length);
    const nextHeading = /^\s*#+\s+\S/m.exec(rest);
    const firstFence = rest.indexOf('```');
    const cutoffs: number[] = [];
    if (nextHeading) cutoffs.push(nextHeading.index);
    if (firstFence !== -1) cutoffs.push(firstFence);
    const end = cutoffs.length > 0 ? Math.min(...cutoffs) : rest.length;
    return rest.slice(0, end).trim();
  }

  return text.replace(new RegExp(FENCE_SOURCE, 'gm'), '').trim();
}

export function slugify(name: string, maxLen = 40): string {
  const s = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return s.slice(0, maxLen) || 'skill';
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatCompactTimestamp(date: Date): string {
  return (
    String(date.getFullYear()) +
    pad2(date.getMonth() + 1) +
    pad2(date.getDate()) +
    pad2(date.getHours()) +
    pad2(date.getMinutes())
  );
}

function formatHumanTimestamp(date: Date): string {
  return (
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ` +
    `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
  );
}

export function makeFilename(skillName: string, now: Date = new Date()): string {
  return `skill_${slugify(skillName)}_${formatCompactTimestamp(now)}.md`;
}

export function makeSkillNameDefault(text: string): string {
  const m = /^\s*#+\s*(.+?)\s*$/m.exec(text);
  if (m) return m[1];
  for (const line of text.split('\n')) {
    const trimmed = line.replace(/^[\s\-*]+|[\s\-*]+$/g, '');
    if (trimmed) return trimmed.slice(0, 60);
  }
  return 'untitled-skill';
}

export function buildMarkdown(
  skillName: string,
  rulesText: string,
  codeBlocks: CodeBlock[],
): string {
  const rulesSection = rulesText.trim()
    ? rulesText.trim()
    : '_(No explicit rules were extracted from the approved response.)_';

  let boilerplate: string;
  if (codeBlocks.length > 0) {
    boilerplate = codeBlocks
      .map((block, idx) => {
        const label = block.lang ? block.lang.toUpperCase() : 'CODE';
        return `### Snippet ${idx + 1} — ${label}\n\n\`\`\`${block.lang}\n${block.code}\n\`\`\``;
      })
      .join('\n\n');
  } else {
    boilerplate = '_(No code snippets were present in the approved response.)_';
  }

  const timestamp = formatHumanTimestamp(new Date());
  const footer = `\n\n---\n_Crystallized on ${timestamp} via the Self-Evolving MCP Brain._`;

  return (
    `# ${skillName.trim()}\n\n` +
    `## Core Rules\n\n${rulesSection}\n\n` +
    `## Architecture Boilerplate\n\n${boilerplate}` +
    `${footer}\n`
  );
}

export function saveSkill(
  skillName: string,
  rulesText: string,
  codeBlocks: CodeBlock[],
  now: Date = new Date(),
): CrystallizeResult {
  fs.mkdirSync(SKILLS_DIR, { recursive: true });
  const initialFilename = makeFilename(skillName, now);
  let target = path.join(SKILLS_DIR, initialFilename);

  let i = 1;
  while (fs.existsSync(target)) {
    const stem = path.basename(target, '.md');
    target = path.join(SKILLS_DIR, `${stem}_${i}.md`);
    i += 1;
  }

  const markdown = buildMarkdown(skillName, rulesText, codeBlocks);
  const tmp = `${target}.tmp`;
  fs.writeFileSync(tmp, markdown, 'utf-8');
  fs.renameSync(tmp, target);

  return {
    saved_path: target,
    skill_name: skillName,
    filename: path.basename(target),
    rules_text: rulesText,
    code_blocks: codeBlocks,
  };
}

export function crystallizeReply(
  reply: string,
  skillName?: string | null,
  now: Date = new Date(),
): CrystallizeResult {
  const rules = extractRules(reply);
  const blocks = extractCodeBlocks(reply);
  const name = (skillName || '').trim() || makeSkillNameDefault(reply);
  return saveSkill(name, rules, blocks, now);
}
