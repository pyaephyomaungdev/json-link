export type RowStatus = 'draft' | 'needs-review' | 'approved';

export interface TranslationItem {
  key: string;
  description?: string; // Developer context, usage notes, or translator comment
  status?: RowStatus; // Workflow review status
  maxLength?: number; // Optional character limit for UI/mobile labels
  contextUrl?: string; // Optional Figma/screenshot/reference URL for translators
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [lang: string]: any; // e.g. en: "Retry", my: "ထပ်ကြိုးစားမည်"
}

export interface LanguageMeta {
  code: string;
  name: string;
  flag?: string;
  isRtl?: boolean;
}

export type ExportFormat =
  | 'excel'
  | 'xlsx'
  | 'csv'
  | 'json-zip'
  | 'json-combined'
  | 'yaml-zip'
  | 'android-xml'
  | 'ios-strings'
  | 'arb-zip'
  | 'typescript-dts'
  | 'project-bundle'
  | 'vite-starter'
  | 'xliff-zip'
  | 'gettext-po';

export interface ExportOptions {
  format: ExportFormat;
  nested: boolean; // if true, unflatten dot notation like auth.login.title -> { auth: { login: { title: "..." } } }
  indent: number; // JSON indent spacing (e.g. 2 spaces)
  includeMissing: boolean; // whether to include empty keys
  prefix?: string;
  filename?: string;
}

export interface ImportSummary {
  totalKeys: number;
  newKeysCount: number;
  languagesDetected: string[];
  sampleKeys: string[];
}

export type GitHubSyncFormat =
  | 'json-nested'
  | 'json-flat'
  | 'arb'
  | 'yaml'
  | 'xml'
  | 'strings'
  | 'xliff'
  | 'po';

export interface GitHubProjectConfig {
  repo: string;
  branch?: string;
  targetFolder?: string;
  targetFormat?: GitHubSyncFormat;
  lastSyncedAt?: string;
}

export interface JsonLinkProject {
  format: 'jsonlink';
  version: string;
  name: string;
  updatedAt: string;
  languages: string[];
  items: TranslationItem[];
  githubSync?: GitHubProjectConfig;
}
