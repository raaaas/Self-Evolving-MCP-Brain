export type LikeType = 'pattern' | 'snippet' | 'url' | 'image' | 'skill';
export type LikeSource = 'app' | 'extension' | 'bookmarklet';

export interface DesignLike {
  id: string;
  title: string;
  url: string;
  type: LikeType;
  category: string;
  summary: string;
  code: string;
  tags: string[];
  colors: string[];
  fonts: string[];
  source: LikeSource;
  enabled: boolean;
  createdAt: string;
}

export interface LikeInputPayload {
  title?: unknown;
  url?: unknown;
  type?: unknown;
  category?: unknown;
  summary?: unknown;
  code?: unknown;
  tags?: unknown;
  colors?: unknown;
  fonts?: unknown;
  source?: unknown;
  enabled?: unknown;
}

export const LIKE_CATEGORIES = [
  'Layout',
  'UI Component',
  'Motion',
  'Typography',
  'Color',
  'Interaction',
  'Architecture',
] as const;

const KEYWORD_TAGS: Array<[RegExp, string]> = [
  [/\bgsap\b/i, 'gsap'],
  [/\bthree(\.?js)?\b/i, 'threejs'],
  [/\bvue(\.?js)?\b/i, 'vue'],
  [/\breact\b/i, 'react'],
  [/\bcss\b|backdrop-filter|border-radius/i, 'css'],
  [/\bgrid\b|bento/i, 'grid'],
  [/\bflex(box)?\b/i, 'flexbox'],
  [/\bglass|blur|frosted/i, 'glassmorphism'],
  [/\bdark\s*(mode|theme|ui)?\b|#0[a-f0-9]{5}|#1[a-f0-9]{5}/i, 'dark-mode'],
  [/\banimat|transition|spring|ease|keyframe/i, 'motion'],
  [/\bscroll|parallax/i, 'scroll'],
  [/\btypo|font|tracking|leading/i, 'typography'],
  [/\bminimal|clean|whitespace|calm/i, 'minimal'],
  [/\bcard|modal|drawer|sidebar/i, 'component'],
  [/\bhover|micro-?interaction|ripple/i, 'micro-interaction'],
  [/\bgradient|glow|neon/i, 'gradient'],
];

function cleanStringArray(value: unknown, maxItems = 12): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(trimmed);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function extractQuickTags(title: string, summary: string, code: string): string[] {
  const haystack = `${title}\n${summary}\n${code}`;
  const out: string[] = [];
  for (const [re, tag] of KEYWORD_TAGS) {
    if (re.test(haystack) && !out.includes(tag)) {
      out.push(tag);
      if (out.length >= 6) break;
    }
  }
  return out;
}

export function validateLikeInput(raw: unknown):
  | { ok: true; value: Omit<DesignLike, 'id' | 'createdAt'> }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }
  const input = raw as LikeInputPayload;
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  const url = typeof input.url === 'string' ? input.url.trim() : '';
  const summary = typeof input.summary === 'string' ? input.summary.trim() : '';
  const code = typeof input.code === 'string' ? input.code.trim() : '';

  if (!title) {
    return { ok: false, error: 'Please give this liked design a short title.' };
  }
  if (!summary && !code && !url) {
    return {
      ok: false,
      error: 'Include at least a short note, a code snippet, or a source URL.',
    };
  }
  if (url && !/^https?:\/\//i.test(url)) {
    return { ok: false, error: 'Source URL must start with http:// or https://.' };
  }

  const validTypes = new Set<LikeType>(['pattern', 'snippet', 'url', 'image', 'skill']);
  const type: LikeType =
    typeof input.type === 'string' && validTypes.has(input.type as LikeType)
      ? (input.type as LikeType)
      : code
        ? 'snippet'
        : url
          ? 'url'
          : 'pattern';

  const validSources = new Set<LikeSource>(['app', 'extension', 'bookmarklet']);
  const source: LikeSource =
    typeof input.source === 'string' && validSources.has(input.source as LikeSource)
      ? (input.source as LikeSource)
      : 'app';

  const category =
    typeof input.category === 'string' && input.category.trim()
      ? input.category.trim().slice(0, 40)
      : 'UI Component';

  const explicitTags = cleanStringArray(input.tags, 8).map((t) => t.toLowerCase());
  const tags = explicitTags.length > 0 ? explicitTags : extractQuickTags(title, summary, code);

  const colors = cleanStringArray(input.colors, 8);
  const fonts = cleanStringArray(input.fonts, 6);
  const enabled = input.enabled === undefined ? true : Boolean(input.enabled);

  return {
    ok: true,
    value: {
      title: title.slice(0, 120),
      url: url.slice(0, 500),
      type,
      category,
      summary: summary.slice(0, 2000),
      code: code.slice(0, 12000),
      tags,
      colors,
      fonts,
      source,
      enabled,
    },
  };
}

export function buildTasteContext(
  likes: DesignLike[],
  options: { maxItems?: number; maxChars?: number } = {},
): string {
  const maxItems = options.maxItems ?? 12;
  const maxChars = options.maxChars ?? 6000;
  const active = likes.filter((item) => item.enabled).slice(0, maxItems);

  if (active.length === 0) {
    return '';
  }

  const lines: string[] = [
    'USER DESIGN TASTE MEMORY (apply these saved preferences automatically when analyzing, suggesting UI/UX rules, or writing sample code):',
  ];

  let total = lines[0].length;
  for (let i = 0; i < active.length; i++) {
    const item = active[i];
    const parts: string[] = [
      `\n${i + 1}. [${item.category}] ${item.title}`,
    ];
    if (item.tags.length > 0) parts.push(`   Tags: ${item.tags.join(', ')}`);
    if (item.colors.length > 0) parts.push(`   Colors: ${item.colors.join(', ')}`);
    if (item.fonts.length > 0) parts.push(`   Fonts: ${item.fonts.join(', ')}`);
    if (item.url) parts.push(`   Reference: ${item.url}`);
    if (item.summary) parts.push(`   Notes: ${item.summary.replace(/\s+/g, ' ').slice(0, 320)}`);
    if (item.code) {
      parts.push(`   Snippet:\n   \`\`\`\n${item.code.slice(0, 480)}\n   \`\`\``);
    }

    const block = parts.join('\n');
    if (total + block.length > maxChars && i > 0) {
      lines.push(`\n...(${active.length - i} additional saved preference(s) omitted for brevity)`);
      break;
    }
    lines.push(block);
    total += block.length;
  }

  return lines.join('\n');
}

export function buildBookmarkletHref(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const code =
    `(function(){` +
    `var o=${JSON.stringify(cleanOrigin)};` +
    `var sel=(window.getSelection?String(window.getSelection()):'').trim();` +
    `var cs=getComputedStyle(document.body);` +
    `var colors=[cs.backgroundColor,cs.color].filter(Boolean);` +
    `var fonts=[cs.fontFamily.split(',')[0].replace(/['"]/g,'').trim()].filter(Boolean);` +
    `var payload={title:document.title||location.hostname,url:location.href,type:'url',category:'UI Component',source:'bookmarklet',summary:sel||('Saved design reference from '+location.hostname),colors:colors,fonts:fonts};` +
    `var t=document.createElement('div');` +
    `t.style.cssText='position:fixed;bottom:20px;right:20px;z-index:2147483647;padding:10px 16px;border-radius:999px;background:#10141c;color:#7cf0bd;border:1px solid #7cf0bd;font:600 13px system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35)';` +
    `t.textContent='Saving to Design Memory...';document.body.appendChild(t);` +
    `fetch(o+'/likes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})` +
    `.then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);t.textContent='♥ Saved to Design Memory';setTimeout(function(){t.remove()},2400);})` +
    `.catch(function(e){t.style.color='#ff6b6b';t.style.borderColor='#ff6b6b';t.textContent='Save failed: '+e.message;setTimeout(function(){t.remove()},3500);});` +
    `})();`;
  return `javascript:${code}`;
}

export function buildExtensionFiles(origin: string): Record<string, string> {
  const cleanOrigin = origin.replace(/\/+$/, '');

  const manifest = {
    manifest_version: 3,
    name: 'Design Memory — Like Button',
    version: '1.0.0',
    description:
      'One-click Like button that saves websites, colors, fonts, and design snippets into your Self-Evolving MCP Brain so Gemini uses your taste automatically.',
    permissions: ['activeTab', 'storage'],
    host_permissions: ['<all_urls>'],
    action: {
      default_popup: 'popup.html',
      default_title: 'Save to Design Memory',
    },
    content_scripts: [
      {
        matches: ['http://*/*', 'https://*/*'],
        js: ['content.js'],
        run_at: 'document_idle',
      },
    ],
  };

  const contentJs = `(() => {
  if (document.getElementById('mcp-design-like-btn')) return;
  const DEFAULT_API = ${JSON.stringify(cleanOrigin)};

  function getApiBase() {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage?.sync) {
        chrome.storage.sync.get({ apiBase: DEFAULT_API }, (res) => resolve(res.apiBase || DEFAULT_API));
      } else {
        resolve(DEFAULT_API);
      }
    });
  }

  function extractDesignHints() {
    const bodyStyle = getComputedStyle(document.body);
    const h1 = document.querySelector('h1');
    const h1Style = h1 ? getComputedStyle(h1) : null;
    const colors = Array.from(new Set([
      bodyStyle.backgroundColor,
      bodyStyle.color,
      h1Style?.color
    ].filter(Boolean))).slice(0, 6);
    const fonts = Array.from(new Set([
      bodyStyle.fontFamily.split(',')[0],
      h1Style?.fontFamily.split(',')[0]
    ].filter(Boolean).map((f) => f.replace(/['"]/g, '').trim()))).slice(0, 4);
    const selection = (window.getSelection?.()?.toString() || '').trim();
    return { colors, fonts, selection };
  }

  const btn = document.createElement('button');
  btn.id = 'mcp-design-like-btn';
  btn.type = 'button';
  btn.textContent = '♥ Like Design';
  btn.setAttribute('aria-label', 'Save this page to Design Memory');
  btn.style.cssText = [
    'position:fixed',
    'right:18px',
    'bottom:18px',
    'z-index:2147483646',
    'padding:9px 14px',
    'border-radius:999px',
    'border:1px solid rgba(124,240,189,0.55)',
    'background:rgba(15,17,21,0.92)',
    'color:#e6e8ee',
    'font:600 12px/1 ui-sans-serif,system-ui,sans-serif',
    'cursor:pointer',
    'backdrop-filter:blur(10px)',
    'box-shadow:0 8px 24px rgba(0,0,0,0.35)',
    'transition:transform .15s,border-color .15s,color .15s'
  ].join(';');

  btn.addEventListener('mouseenter', () => { btn.style.transform = 'translateY(-1px)'; btn.style.borderColor = '#7cf0bd'; });
  btn.addEventListener('mouseleave', () => { btn.style.transform = 'none'; });

  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      const apiBase = (await getApiBase()).replace(/\\/+$/, '');
      const { colors, fonts, selection } = extractDesignHints();
      const resp = await fetch(apiBase + '/likes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: document.title || location.hostname,
          url: location.href,
          type: 'url',
          category: 'UI Component',
          source: 'extension',
          summary: selection || ('Liked design reference on ' + location.hostname),
          colors,
          fonts,
        }),
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      btn.textContent = '♥ Saved';
      btn.style.color = '#7cf0bd';
      setTimeout(() => {
        btn.disabled = false;
        btn.textContent = '♥ Like Design';
        btn.style.color = '#e6e8ee';
      }, 2200);
    } catch (err) {
      btn.textContent = 'Save failed';
      btn.style.color = '#ff6b6b';
      setTimeout(() => {
        btn.disabled = false;
        btn.textContent = '♥ Like Design';
        btn.style.color = '#e6e8ee';
      }, 2600);
    }
  });

  document.body.appendChild(btn);
})();
`;

  const popupHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    body { width: 300px; margin: 0; padding: 14px; background: #0f1115; color: #e6e8ee; font: 13px/1.4 ui-sans-serif, system-ui, sans-serif; }
    h1 { font-size: 14px; margin: 0 0 10px; }
    label { display: block; font-size: 11px; color: #8b93a7; margin: 8px 0 4px; }
    input, textarea, select { width: 100%; box-sizing: border-box; background: #161a22; color: #e6e8ee; border: 1px solid #2a3142; border-radius: 6px; padding: 6px 8px; font: inherit; }
    button { margin-top: 10px; width: 100%; padding: 8px 12px; border: 0; border-radius: 6px; background: #7cf0bd; color: #0b0e14; font-weight: 700; cursor: pointer; }
    .status { margin-top: 8px; font-size: 12px; color: #7cf0bd; min-height: 16px; }
    .err { color: #ff6b6b; }
  </style>
</head>
<body>
  <h1>♥ Design Memory</h1>
  <label for="api">Server URL</label>
  <input id="api" value="${cleanOrigin}" />
  <label for="note">Why do you like this?</label>
  <textarea id="note" rows="2" placeholder="e.g. Clean spacing, crisp border contrast"></textarea>
  <label for="cat">Category</label>
  <select id="cat">
    <option>UI Component</option>
    <option>Layout</option>
    <option>Motion</option>
    <option>Typography</option>
    <option>Color</option>
    <option>Interaction</option>
  </select>
  <button id="save">Save Current Page</button>
  <div id="status" class="status"></div>
  <script src="popup.js"></script>
</body>
</html>
`;

  const popupJs = `const apiInput = document.getElementById('api');
const noteInput = document.getElementById('note');
const catSelect = document.getElementById('cat');
const statusEl = document.getElementById('status');

chrome.storage.sync.get({ apiBase: ${JSON.stringify(cleanOrigin)} }, (res) => {
  apiInput.value = res.apiBase;
});

document.getElementById('save').addEventListener('click', async () => {
  const apiBase = apiInput.value.trim().replace(/\\/+$/, '');
  chrome.storage.sync.set({ apiBase });
  statusEl.className = 'status';
  statusEl.textContent = 'Saving…';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const resp = await fetch(apiBase + '/likes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: tab?.title || 'Saved Page',
        url: tab?.url || '',
        type: 'url',
        category: catSelect.value,
        source: 'extension',
        summary: noteInput.value.trim() || 'Saved from Chrome extension popup',
      }),
    });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    statusEl.textContent = '♥ Saved to Design Memory!';
    noteInput.value = '';
  } catch (err) {
    statusEl.className = 'status err';
    statusEl.textContent = 'Failed: ' + err.message;
  }
});
`;

  const readme = `# Design Memory Chrome Extension

1. Open Chrome and navigate to \`chrome://extensions\`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this extracted folder.
4. Click the floating **♥ Like Design** button on any webpage (or open the toolbar popup) to save it directly into your Self-Evolving MCP Brain memory at \`${cleanOrigin}\`.
`;

  return {
    'manifest.json': JSON.stringify(manifest, null, 2),
    'content.js': contentJs,
    'popup.html': popupHtml,
    'popup.js': popupJs,
    'README.md': readme,
  };
}

export const STARTER_LIKES: Array<Omit<DesignLike, 'id' | 'createdAt'>> = [
  {
    title: 'Calm Dark Surface Hierarchy',
    url: '',
    type: 'pattern',
    category: 'Color',
    summary:
      'Use layered charcoal surfaces (#0f1115 base, #161a22 panel, #1c2230 elevated) with subtle 1px #2a3142 borders instead of heavy drop shadows or neon glows.',
    code: ':root { --bg: #0f1115; --panel: #161a22; --panel-2: #1c2230; --border: #2a3142; }',
    tags: ['dark-mode', 'css', 'minimal'],
    colors: ['#0f1115', '#161a22', '#2a3142', '#7cf0bd'],
    fonts: ['Inter', 'system-ui'],
    source: 'app',
    enabled: true,
  },
  {
    title: 'Crisp Spring Hover Micro-Interaction',
    url: '',
    type: 'snippet',
    category: 'Motion',
    summary:
      'Keep hover feedback fast (150ms cubic-bezier) with a tiny 1px lift and border color shift rather than distracting bounces.',
    code: '.card { transition: transform 150ms cubic-bezier(0.2, 0, 0, 1), border-color 150ms ease; }\n.card:hover { transform: translateY(-1px); border-color: #6ea8fe; }',
    tags: ['motion', 'micro-interaction', 'css'],
    colors: ['#6ea8fe'],
    fonts: [],
    source: 'app',
    enabled: true,
  },
  {
    title: 'Editorial Spacing & Tight Tracking',
    url: '',
    type: 'pattern',
    category: 'Typography',
    summary:
      'Pair compact bold headings (-0.02em letter-spacing) with comfortable 1.5 line-height body copy and generous breathing room inside cards.',
    code: 'h2 { font-size: 18px; font-weight: 600; letter-spacing: -0.02em; }\np { font-size: 14px; line-height: 1.5; color: #b7becf; }',
    tags: ['typography', 'minimal', 'layout'],
    colors: [],
    fonts: ['system-ui', 'SF Mono'],
    source: 'app',
    enabled: true,
  },
];
