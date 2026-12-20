import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLivePreviewSrcDoc,
  extractCodeBlocks,
  guessTitleFromReply,
  parseVueSFC,
  splitMessageSegments,
  stripCodeBlocks,
  validateLikeForm,
} from './preview.ts';

test('extractCodeBlocks and stripCodeBlocks split prose from fenced code', () => {
  const sample = 'Keep padding generous.\n```css\n.card { padding: 24px; }\n```\nDone.';
  const blocks = extractCodeBlocks(sample);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].lang, 'css');
  assert.equal(blocks[0].code, '.card { padding: 24px; }');
  assert.equal(stripCodeBlocks(sample), 'Keep padding generous.\n\nDone.');
});

test('splitMessageSegments preserves ordering safely without raw HTML injection', () => {
  const segs = splitMessageSegments('Intro\n```html\n<div>Hi</div>\n```\nOutro');
  assert.equal(segs.length, 3);
  assert.deepEqual(segs[0], { kind: 'text', value: 'Intro\n' });
  assert.deepEqual(segs[1], { kind: 'code', lang: 'html', value: '<div>Hi</div>' });
  assert.deepEqual(segs[2], { kind: 'text', value: '\nOutro' });
});

test('parseVueSFC and buildLivePreviewSrcDoc handle Vue SFC and raw HTML', () => {
  const vueCode = '<template><div>{{ count }}</div></template>\n<script setup>\nconst count = ref(1);\n</script>';
  const parsed = parseVueSFC(vueCode);
  assert.equal(parsed?.isSetup, true);
  const srcdoc = buildLivePreviewSrcDoc([{ lang: 'vue', code: vueCode }]);
  assert.ok(srcdoc.includes('Vue.createApp'));
  assert.ok(srcdoc.includes('return { count }'));

  const htmlDoc = buildLivePreviewSrcDoc([{ lang: 'html', code: '<html><body>Hello</body></html>' }]);
  assert.equal(htmlDoc, '<html><body>Hello</body></html>');
});

test('guessTitleFromReply and validateLikeForm behave deterministically', () => {
  assert.equal(guessTitleFromReply('# Frosted Nav Bar\nDetails'), 'Frosted Nav Bar');
  assert.equal(validateLikeForm({ title: '', url: '', summary: 'x', code: '' }), 'Give this design a short title.');
  assert.equal(validateLikeForm({ title: 'Nav', url: '', summary: '', code: '' }), 'Add a note, a code snippet, or a source URL.');
  assert.equal(validateLikeForm({ title: 'Nav', url: 'ftp://bad', summary: '', code: '' }), 'Source URL must start with http:// or https://.');
  assert.equal(validateLikeForm({ title: 'Nav', url: 'https://linear.app', summary: 'Clean', code: '' }), null);
});
