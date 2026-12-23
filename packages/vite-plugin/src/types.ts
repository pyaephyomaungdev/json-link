export interface JsonLinkPluginOptions {
  /**
   * Directory containing translation JSON files.
   * @default './src/locales'
   */
  localesDir?: string;

  /**
   * Subpath route on the Vite dev server to host the JSON Link dashboard.
   * @default '/__jsonlink'
   */
  route?: string;

  /**
   * JSON indentation spacing when writing back to disk.
   * @default 2
   */
  indent?: number;

  /**
   * Force every locale file to nested objects (`true`) or flat dotted keys (`false`) on save.
   * Leave unset to keep the structure each file already has.
   * @default undefined
   */
  nested?: boolean;
}

export interface TranslationRecord {
  key: string;
  [languageCode: string]: string;
}

export interface LocalesDataResponse {
  success: boolean;
  localesDir: string;
  languages: string[];
  records: TranslationRecord[];
  /** Locale files that are not valid JSON objects and were left out. */
  invalidFiles?: string[];
  error?: string;
}

export interface SaveLocalesRequest {
  records: TranslationRecord[];
  languages?: string[];
  /** Languages the user deleted. Only these files are removed from disk. */
  removedLanguages?: string[];
}
