export type AppView = 'studio' | 'memory' | 'extension' | 'skills';

export type LikeCategory =
  | 'Layout'
  | 'UI Component'
  | 'Motion'
  | 'Typography'
  | 'Color'
  | 'Interaction'
  | 'Architecture';

export const LIKE_CATEGORIES: LikeCategory[] = [
  'Layout',
  'UI Component',
  'Motion',
  'Typography',
  'Color',
  'Interaction',
  'Architecture',
];

export interface DesignLike {
  id: string;
  title: string;
  url: string;
  type: 'pattern' | 'snippet' | 'url' | 'image' | 'skill';
  category: string;
  summary: string;
  code: string;
  tags: string[];
  colors: string[];
  fonts: string[];
  source: 'app' | 'extension' | 'bookmarklet';
  enabled: boolean;
  createdAt: string;
}

export interface LikeCreatePayload {
  title: string;
  url?: string;
  category: string;
  summary: string;
  code?: string;
  type?: DesignLike['type'];
  source?: DesignLike['source'];
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface CodeBlock {
  lang: string;
  code: string;
}

export interface AnalysisMeta {
  model: string;
  routed_via?: string | null;
  input_type?: string;
  memory_used?: number;
}

export interface SessionSnapshot {
  messages: ChatMessage[];
  codeBlocks: CodeBlock[];
  lastReply: string;
  lastMeta: AnalysisMeta | null;
  skillName: string;
  crystalStatus: { kind: 'ok' | 'err'; text: string } | null;
}

export interface HistorySession {
  id: number;
  snippet: string;
  crystallized: boolean;
  timestamp: string;
  snapshot: SessionSnapshot | null;
}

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

export interface HealthInfo {
  status: string;
  provider: string;
  model: string;
  key_configured: boolean;
  likes_total: number;
  likes_active: number;
  error: string | null;
}

export interface ExtensionInfo {
  origin: string;
  endpoint: string;
  bookmarklet_href: string;
  download_url: string;
}

export interface StreamStep {
  step: string;
  label: string;
  status: 'pending' | 'active' | 'done' | 'error';
}
