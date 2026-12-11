// Contrato de GET /api/v1/search (ver SearchResponseDTO en el backend).

export type SearchType = 'all' | 'posts' | 'articles';

export interface PageResult<T> {
  items:   T[];
  page:    number;
  size:    number;
  total:   number;
  hasMore: boolean;
}

export interface PostHit {
  uuid:    string;
  excerpt: string;
  date:    string;
}

export interface ArticleHit {
  uuid:        string;
  title:       string;
  excerpt:     string;
  date:        string;
  sectionUuid: string;
  sectionPath: string;
  /** Puede ser null: sección sin menú, no hay ruta navegable. */
  navItemPath: string | null;
}

export interface SearchResponse {
  query:    string;
  posts:    PageResult<PostHit>;
  articles: PageResult<ArticleHit>;
}

/** Estado de una sección de resultados (lo que pinta SearchResultsComponent). */
export interface SearchSection<T> {
  items:       T[];
  total:       number;
  hasMore:     boolean;
  loadingMore: boolean;
  moreError:   boolean;
}

export const SEARCH_MIN_LENGTH = 3;
export const SEARCH_MAX_LENGTH = 100;
export const SEARCH_MAX_WORDS  = 5;
// Tamaño de página por defecto del backend (máximo 20)
export const SEARCH_PAGE_SIZE  = 10;
