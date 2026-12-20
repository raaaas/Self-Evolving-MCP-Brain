import type { CodeBlock } from '../types.ts';

export function extractCodeBlocks(text: string): CodeBlock[] {
  const re = /```(\w+)?\n([\s\S]*?)```/g;
  const out: CodeBlock[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    out.push({
      lang: (match[1] || '').toLowerCase(),
      code: match[2].replace(/\n$/, ''),
    });
  }
  return out;
}

export function stripCodeBlocks(text: string): string {
  return text.replace(/```(\w+)?\n([\s\S]*?)```/g, '').trim();
}

export function guessTitleFromReply(text: string): string {
  const heading = /^\s*#+\s*(.+?)\s*$/m.exec(text);
  if (heading) return heading[1].slice(0, 60);
  for (const line of text.split('\n')) {
    const clean = line.trim().replace(/^[-*]\s+/, '');
    if (clean) return clean.slice(0, 60);
  }
  return 'Saved Pattern';
}

export function splitMessageSegments(
  content: string,
): Array<{ kind: 'text'; value: string } | { kind: 'code'; lang: string; value: string }> {
  const re = /```(\w+)?\n([\s\S]*?)```/g;
  const segments: Array<
    { kind: 'text'; value: string } | { kind: 'code'; lang: string; value: string }
  > = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(content)) !== null) {
    if (match.index > cursor) {
      segments.push({ kind: 'text', value: content.slice(cursor, match.index) });
    }
    segments.push({
      kind: 'code',
      lang: (match[1] || 'code').toLowerCase(),
      value: match[2].replace(/\n$/, ''),
    });
    cursor = match.index + match[0].length;
  }
  if (cursor < content.length) {
    segments.push({ kind: 'text', value: content.slice(cursor) });
  }
  return segments;
}

export interface ParsedVueSFC {
  template: string;
  script: string;
  isSetup: boolean;
  styles: string[];
}

export function parseVueSFC(src: string): ParsedVueSFC | null {
  if (!src) return null;
  const templateMatch = /<template[^>]*>([\s\S]*?)<\/template>/i.exec(src);
  const setupMatch = /<script\s+setup[^>]*>([\s\S]*?)<\/script>/i.exec(src);
  const plainMatch = /<script[^>]*>([\s\S]*?)<\/script>/i.exec(src);
  const styles: string[] = [];
  const styleRe = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  let styleMatch: RegExpExecArray | null;
  while ((styleMatch = styleRe.exec(src)) !== null) {
    styles.push(styleMatch[1]);
  }
  return {
    template: templateMatch ? templateMatch[1].trim() : '',
    script: (setupMatch || plainMatch)?.[1].trim() || '',
    isSetup: Boolean(setupMatch),
    styles,
  };
}

export function buildLivePreviewSrcDoc(blocks: CodeBlock[]): string {
  if (blocks.length === 0) return '';
  const candidate = blocks.find((b) => /<template[\s>]/.test(b.code)) || blocks[0];
  if (candidate.lang === 'html' && /<html|<body|<div/i.test(candidate.code)) {
    return candidate.code;
  }
  const parsed = parseVueSFC(candidate.code);
  if (!parsed || !parsed.template) return '';

  const templateJson = JSON.stringify(parsed.template);
  const styleLines = parsed.styles
    .map(
      (css) =>
        `(function(){var el=document.createElement("style");el.textContent=${JSON.stringify(
          css,
        )};document.head.appendChild(el);})();`,
    )
    .join('\n');

  let setupFn = 'function(){}';
  let topImports = '';

  if (parsed.script && parsed.isSetup) {
    const imports: string[] = [];
    const code = parsed.script.replace(/^import\s+(.+)$/gm, (m) => {
      imports.push(m);
      return '';
    });
    topImports = imports.filter((l) => !/from\s+['"]vue['"]/.test(l)).join('\n');

    const vars: string[] = [];
    let depth = 0;
    const declRe = /^\s*(?:const|let|var|function)\s+([\w$]+)/;
    const reserved = new Set([
      'if',
      'for',
      'while',
      'switch',
      'return',
      'else',
      'do',
      'try',
      'catch',
      'finally',
    ]);
    for (const line of code.split('\n')) {
      const stripped = line.replace(/\/\/.*$/, '').replace(/\/\*[\s\S]*?\*\//g, '');
      if (depth === 0) {
        const m = declRe.exec(stripped);
        if (m && !reserved.has(m[1]) && !vars.includes(m[1])) {
          vars.push(m[1]);
        }
      }
      depth += (stripped.match(/\{/g) || []).length - (stripped.match(/\}/g) || []).length;
      if (depth < 0) depth = 0;
    }
    const returnStmt = vars.length ? `\nreturn { ${vars.join(', ')} };` : '';
    setupFn =
      'function(){var ref=Vue.ref,reactive=Vue.reactive,computed=Vue.computed,watch=Vue.watch,onMounted=Vue.onMounted,onUnmounted=Vue.onUnmounted,nextTick=Vue.nextTick;\n' +
      code +
      returnStmt +
      '\n}';
  } else if (parsed.script) {
    setupFn =
      'function(){var ref=Vue.ref,reactive=Vue.reactive,computed=Vue.computed,watch=Vue.watch,onMounted=Vue.onMounted;\n' +
      parsed.script +
      '\nreturn (typeof exports !== "undefined" ? exports.default : {});}';
  }

  setupFn = setupFn.replace(/<\/script>/gi, '<\\/script>');

  return (
    '<!DOCTYPE html><html><head><meta charset="UTF-8">' +
    '<script type="importmap">{"imports":{"vue":"https://unpkg.com/vue@3/dist/vue.esm-browser.js","gsap":"https://unpkg.com/gsap@3.12.5/index.js","three":"https://unpkg.com/three@0.160.0/build/three.module.js"}}</script>' +
    '</head><body><div id="app"></div>' +
    `<script type="module">import * as Vue from "vue";${topImports}\n${styleLines}\nVue.createApp({template:${templateJson},setup:${setupFn}}).mount("#app");</script>` +
    '</body></html>'
  );
}

export function formatShortDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function validateLikeForm(form: {
  title: string;
  url: string;
  summary: string;
  code: string;
}): string | null {
  if (!form.title.trim()) {
    return 'Give this design a short title.';
  }
  if (!form.summary.trim() && !form.code.trim() && !form.url.trim()) {
    return 'Add a note, a code snippet, or a source URL.';
  }
  if (form.url.trim() && !/^https?:\/\//i.test(form.url.trim())) {
    return 'Source URL must start with http:// or https://.';
  }
  return null;
}
