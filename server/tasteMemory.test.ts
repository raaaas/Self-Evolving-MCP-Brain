import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBookmarkletHref,
  buildExtensionFiles,
  buildTasteContext,
  extractQuickTags,
  validateLikeInput,
  type DesignLike,
} from './tasteMemory.ts';
import {
  extractCodeBlocks,
  extractRules,
  slugify,
} from './crystallize.ts';

function makeLike(overrides: Partial<DesignLike> = {}): DesignLike {
  return {
    id: overrides.id ?? 'id-1',
    title: overrides.title ?? 'Dark Bento Card',
    url: overrides.url ?? 'https://example.com',
    type: overrides.type ?? 'pattern',
    category: overrides.category ?? 'Layout',
    summary: overrides.summary ?? 'Tight grid with subtle 1px border.',
    code: overrides.code ?? '',
    tags: overrides.tags ?? ['grid', 'dark-mode'],
    colors: overrides.colors ?? ['#0f1115'],
    fonts: overrides.fonts ?? ['Inter'],
    source: overrides.source ?? 'app',
    enabled: overrides.enabled ?? true,
    createdAt: overrides.createdAt ?? '2026-12-19T00:00:00.000Z',
  };
}

test('validateLikeInput rejects missing title and empty content', () => {
  assert.equal(validateLikeInput({}).ok, false);
  assert.equal(validateLikeInput({ title: 'Only title' }).ok, false);
  assert.equal(
    validateLikeInput({ title: 'Bad URL', url: 'javascript:alert(1)' }).ok,
    false,
  );
});

test('validateLikeInput accepts valid payload and extracts quick tags', () => {
  const result = validateLikeInput({
    title: 'Frosted GSAP Navbar',
    url: 'https://linear.app',
    summary: 'Minimal dark-mode glass header with smooth scroll transition.',
    category: 'Motion',
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.title, 'Frosted GSAP Navbar');
    assert.equal(result.value.enabled, true);
    assert.ok(result.value.tags.includes('gsap'));
    assert.ok(result.value.tags.includes('glassmorphism'));
    assert.ok(result.value.tags.includes('motion'));
  }
});

test('extractQuickTags caps at 6 unique tags', () => {
  const tags = extractQuickTags(
    'Vue GSAP Three.js React CSS Grid',
    'Dark mode glass minimal card hover scroll animation gradient',
    'backdrop-filter: blur(12px);',
  );
  assert.ok(tags.length > 0 && tags.length <= 6);
  assert.equal(new Set(tags).size, tags.length);
});

test('buildTasteContext includes only enabled likes and respects maxChars', () => {
  const disabled = makeLike({ id: 'off', title: 'Hidden Item', enabled: false });
  const active1 = makeLike({ id: 'on1', title: 'Preferred Card', summary: 'Crisp borders and calm contrast.' });
  const active2 = makeLike({ id: 'on2', title: 'Second Pattern', summary: 'A'.repeat(400) });

  const emptyCtx = buildTasteContext([disabled]);
  assert.equal(emptyCtx, '');

  const ctx = buildTasteContext([disabled, active1, active2], { maxChars: 260 });
  assert.ok(ctx.includes('Preferred Card'));
  assert.ok(!ctx.includes('Hidden Item'));
  assert.ok(ctx.includes('omitted for brevity'));
});

test('buildBookmarkletHref and buildExtensionFiles embed origin cleanly', () => {
  const origin = 'https://my-brain.example.com/';
  const href = buildBookmarkletHref(origin);
  assert.ok(href.startsWith('javascript:'));
  assert.ok(href.includes('https://my-brain.example.com'));

  const files = buildExtensionFiles(origin);
  const manifest = JSON.parse(files['manifest.json']);
  assert.equal(manifest.manifest_version, 3);
  assert.ok(files['content.js'].includes('https://my-brain.example.com'));
  assert.ok(files['popup.html'].includes('https://my-brain.example.com'));
  assert.ok(files['popup.js'].includes('https://my-brain.example.com'));
});

test('crystallize helpers extract rules, code blocks, and slugs accurately', () => {
  const reply = [
    '## Core Rules',
    'Keep border radius at 10px and contrast readable.',
    '',
    '```vue',
    '<template><div class="card">Hi</div></template>',
    '```',
  ].join('\n');

  assert.equal(extractRules(reply), 'Keep border radius at 10px and contrast readable.');
  const blocks = extractCodeBlocks(reply);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].lang, 'vue');
  assert.equal(slugify('GSAP Nav Animations!'), 'gsap_nav_animations');
});
