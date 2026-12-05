/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional base URL of the Crawl Finder online API. Empty = same origin (/api/crawl). */
  readonly VITE_CRAWL_API_BASE?: string;
}
