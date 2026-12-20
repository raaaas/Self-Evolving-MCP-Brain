import fs from 'node:fs';
import path from 'node:path';
import { SKILLS_DIR } from './crystallize.ts';
import { getActiveTasteContext } from './likesStore.ts';

export function getRhythmStandards(): string {
  fs.mkdirSync(SKILLS_DIR, { recursive: true });

  const chunks: string[] = [];
  const tasteContext = getActiveTasteContext();
  if (tasteContext) {
    chunks.push(`=== design-taste-memory ===\n${tasteContext}`);
  }

  const skillFiles = fs
    .readdirSync(SKILLS_DIR)
    .filter((name) => !name.startsWith('.'))
    .map((name) => ({ name, fullPath: path.join(SKILLS_DIR, name) }))
    .filter((entry) => fs.statSync(entry.fullPath).isFile())
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const file of skillFiles) {
    const body = fs.readFileSync(file.fullPath, 'utf-8').replace(/\s+$/, '');
    chunks.push(`=== ${file.name} ===\n${body}`);
  }

  if (chunks.length === 0) {
    return (
      'No crystallized skills or liked design patterns yet. ' +
      'Like a pattern or approve a response via the UI to populate your memory.'
    );
  }

  return chunks.join('\n\n');
}
