import { Component, EventEmitter, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, Subject, catchError, map, of, switchMap, takeUntil } from 'rxjs';
import { SearchService } from '../../services/search.service';
import {
  ArticleHit, PageResult, PostHit, SEARCH_MAX_LENGTH, SEARCH_MIN_LENGTH, SEARCH_PAGE_SIZE,
  SearchResponse, SearchSection
} from '../../models/search.models';

type SearchState = 'idle' | 'loading' | 'results' | 'empty' | 'error';

const emptySection = <T>(): SearchSection<T> => ({ items: [], total: 0, hasMore: false, loadingMore: false, moreError: false });

const toSection = <T>(page: PageResult<T>): SearchSection<T> => ({
  items: page.items, total: page.total, hasMore: page.hasMore, loadingMore: false, moreError: false
});

type SearchOutcome = { ok: true; res: SearchResponse } | { ok: false; err: unknown };

/**
 * Buscador de la página principal: la búsqueda se lanza SOLO al enviar (botón o Enter), nunca mientras
 * se escribe. El término se guarda en la URL (?q=) para poder compartir/recargar la búsqueda.
 */
@Component({
  selector: 'app-search-panel',
  templateUrl: './search-panel.component.html',
  styleUrl: './search-panel.component.scss'
})
export class SearchPanelComponent implements OnInit, OnDestroy {
  private readonly searchService = inject(SearchService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly search$ = new Subject<string | null>();
  private readonly destroy$ = new Subject<void>();
  // Cada búsqueda nueva o reinicio invalida las cargas de "Ver más" que estuvieran en curso
  private searchSeq = 0;

  /** true mientras hay una búsqueda activa: la página principal oculta el feed normal. */
  @Output() activeChange = new EventEmitter<boolean>();

  /** Último término buscado ('' si no hay búsqueda activa). */
  term = '';
  state: SearchState = 'idle';
  errorMessage = '';
  isActive = false;
  /** Texto a restaurar en el campo (desde la URL). Objeto nuevo cada vez. */
  restore: { text: string } | null = null;

  posts: SearchSection<PostHit> = emptySection<PostHit>();
  articles: SearchSection<ArticleHit> = emptySection<ArticleHit>();

  ngOnInit(): void {
    // Un solo flujo de búsqueda: switchMap descarta la respuesta de una búsqueda anterior
    // y `null` (reinicio) cancela la petición en curso.
    this.search$.pipe(
      switchMap(term => {
        if (term === null) return EMPTY;
        return this.searchService.search(term, 'all', 0, SEARCH_PAGE_SIZE).pipe(
          map((res): SearchOutcome => ({ ok: true, res })),
          catchError(err => of<SearchOutcome>({ ok: false, err }))
        );
      }),
      takeUntil(this.destroy$)
    ).subscribe(outcome => this.handleOutcome(outcome));

    // La URL manda al cargar y al navegar atrás/adelante. Si q ya es el término actual
    // (lo acabamos de escribir nosotros al enviar) no hay nada que hacer.
    this.route.queryParamMap.pipe(
      map(params => (params.get('q') ?? '').trim().replace(/\s+/g, ' ')),
      takeUntil(this.destroy$)
    ).subscribe(q => {
      if (q === this.term) return;
      if (q.length < SEARCH_MIN_LENGTH || q.length > SEARCH_MAX_LENGTH) {
        this.reset();
        return;
      }
      this.restore = { text: q };
      this.runSearch(q);
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Envío explícito desde el campo (botón o Enter). */
  onSubmit(term: string): void {
    this.runSearch(term);
    this.updateUrl(term);
  }

  onClear(): void {
    this.reset();
    this.updateUrl(null);
  }

  retry(): void {
    if (this.term) this.runSearch(this.term);
  }

  /** "Ver más": pide la siguiente página del tipo indicado y la agrega a la lista. */
  loadMore(type: 'posts' | 'articles'): void {
    const section = type === 'posts' ? this.posts : this.articles;
    if (!this.term || section.loadingMore || !section.hasMore) return;

    const term = this.term;
    const seq = this.searchSeq;
    const nextPage = Math.floor(section.items.length / SEARCH_PAGE_SIZE);
    section.loadingMore = true;
    section.moreError = false;

    this.searchService.search(term, type, nextPage, SEARCH_PAGE_SIZE).subscribe({
      next: res => {
        if (seq !== this.searchSeq) return;
        if (type === 'posts') {
          this.posts = { ...this.posts, items: [...this.posts.items, ...res.posts.items], total: res.posts.total, hasMore: res.posts.hasMore, loadingMore: false };
        } else {
          this.articles = { ...this.articles, items: [...this.articles.items, ...res.articles.items], total: res.articles.total, hasMore: res.articles.hasMore, loadingMore: false };
        }
      },
      error: () => {
        if (seq !== this.searchSeq) return;
        section.loadingMore = false;
        section.moreError = true;
      }
    });
  }

  private runSearch(term: string): void {
    this.searchSeq++;
    this.term = term;
    this.state = 'loading';
    this.errorMessage = '';
    this.posts = emptySection<PostHit>();
    this.articles = emptySection<ArticleHit>();
    this.setActive(true);
    this.search$.next(term);
  }

  /** Vuelve a la vista normal (feed): sin petición y cancelando la que estuviera en curso. */
  private reset(): void {
    this.searchSeq++;
    this.term = '';
    this.state = 'idle';
    this.errorMessage = '';
    this.posts = emptySection<PostHit>();
    this.articles = emptySection<ArticleHit>();
    this.restore = { text: '' };
    this.setActive(false);
    this.search$.next(null);
  }

  private handleOutcome(outcome: SearchOutcome): void {
    if (!outcome.ok) {
      this.state = 'error';
      this.errorMessage = this.messageFor(outcome.err);
      return;
    }
    this.posts = toSection(outcome.res.posts);
    this.articles = toSection(outcome.res.articles);
    this.state = this.posts.total === 0 && this.articles.total === 0 ? 'empty' : 'results';
  }

  private messageFor(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 0) return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
      if (err.status === 400 && typeof err.error?.message === 'string') return err.error.message;
      if (err.status === 429) return 'Demasiadas búsquedas seguidas. Espera un momento e inténtalo de nuevo.';
    }
    return 'No se pudo completar la búsqueda. Inténtalo de nuevo.';
  }

  private updateUrl(term: string | null): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: term },
      queryParamsHandling: 'merge'
    });
  }

  // El padre oculta el feed con este valor; se emite en un microtask para no cambiar su estado
  // en medio de su propio ciclo de detección de cambios (p. ej. al restaurar desde la URL en ngOnInit).
  private setActive(active: boolean): void {
    if (this.isActive === active) return;
    this.isActive = active;
    Promise.resolve().then(() => this.activeChange.emit(active));
  }
}
