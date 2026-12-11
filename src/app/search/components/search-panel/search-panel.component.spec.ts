import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { SearchModule } from '../../search.module';
import { SearchPanelComponent } from './search-panel.component';
import { ArticleHit, PostHit, SearchResponse } from '../../models/search.models';

const post = (i: number, excerpt = `Gestión académica ${i}`): PostHit =>
  ({ uuid: `p${i}`, excerpt, date: '2025-03-01T09:00:00' });

const article = (i: number): ArticleHit =>
  ({ uuid: `a${i}`, title: `Artículo ${i}`, excerpt: 'texto', date: '2025-03-01T09:00:00', sectionUuid: 's1', sectionPath: 'mision', navItemPath: 'nosotros' });

const response = (posts: PostHit[], articles: ArticleHit[] = [], opts: { postsHasMore?: boolean; postsTotal?: number } = {}): SearchResponse => ({
  query: 'gestion',
  posts: { items: posts, page: 0, size: 10, total: opts.postsTotal ?? posts.length, hasMore: opts.postsHasMore ?? false },
  articles: { items: articles, page: 0, size: 10, total: articles.length, hasMore: false }
});

describe('SearchPanelComponent', () => {
  let fixture: ComponentFixture<SearchPanelComponent>;
  let component: SearchPanelComponent;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SearchModule, HttpClientTestingModule, RouterTestingModule.withRoutes([])]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => http.verify());

  function create(): void {
    fixture = TestBed.createComponent(SearchPanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const el = (): HTMLElement => fixture.nativeElement;
  const input = (): HTMLInputElement => el().querySelector('#search-input') as HTMLInputElement;
  const submitButton = (): HTMLButtonElement => el().querySelector('ui-button button') as HTMLButtonElement;

  function type(text: string): void {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submit(): void {
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  const searchRequests = (match?: (r: { params: { get(name: string): string | null } }) => boolean): TestRequest =>
    http.expectOne(r => r.url.endsWith('/search') && (!match || match(r)));

  it('escribir NO lanza ninguna petición', () => {
    create();
    type('gestion');
    type('gestion academica');
    http.expectNone(r => r.url.endsWith('/search'));
    expect(component.state).toBe('idle');
  });

  it('pulsar Buscar / Enter lanza UNA sola petición con q, type=all y page=0', () => {
    create();
    type('  gestion   academica ');
    submit();

    const req = searchRequests();
    expect(req.request.params.get('q')).toBe('gestion academica');
    expect(req.request.params.get('type')).toBe('all');
    expect(req.request.params.get('page')).toBe('0');
    req.flush(response([post(1)]));
  });

  it('un doble envío mientras carga no duplica la petición', () => {
    create();
    type('gestion');
    submit();
    submit();
    expect(submitButton().disabled).toBeTrue();

    searchRequests().flush(response([post(1)]));
  });

  it('con menos de 3 caracteres el botón está deshabilitado, avisa y no envía', () => {
    create();
    type('ab');
    submit();

    expect(submitButton().disabled).toBeTrue();
    expect(el().querySelector('#search-hint')!.textContent).toContain('Escribe al menos 3 caracteres');
    http.expectNone(r => r.url.endsWith('/search'));
  });

  it('con más de 5 palabras no envía y avisa', () => {
    create();
    type('uno dos tres cuatro cinco seis');
    submit();

    expect(submitButton().disabled).toBeTrue();
    expect(el().querySelector('#search-hint')!.textContent).toContain('Máximo 5 palabras');
    http.expectNone(r => r.url.endsWith('/search'));
  });

  it('muestra los resultados agrupados en Publicaciones y Artículos y oculta el feed (activeChange)', async () => {
    create();
    const emitted: boolean[] = [];
    component.activeChange.subscribe(v => emitted.push(v));

    type('gestion');
    submit();
    searchRequests().flush(response([post(1)], [article(1)]));
    fixture.detectChanges();
    await Promise.resolve();

    const titles = Array.from(el().querySelectorAll('.search-results__title')).map(t => t.textContent);
    expect(titles.length).toBe(2);
    expect(titles[0]).toContain('Publicaciones');
    expect(titles[1]).toContain('Artículos');
    expect(emitted).toEqual([true]);
  });

  it('muestra el estado vacío con el término buscado', () => {
    create();
    type('inexistente');
    submit();
    searchRequests().flush(response([]));
    fixture.detectChanges();

    expect(el().textContent).toContain('No se encontraron resultados para “inexistente”');
  });

  it('muestra el error y "Reintentar" vuelve a pedir el mismo término', () => {
    create();
    type('gestion');
    submit();
    searchRequests().flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(el().querySelector('[role="alert"]')!.textContent).toContain('No se pudo completar la búsqueda');

    component.retry();
    fixture.detectChanges();
    const retried = searchRequests(r => r.params.get('q') === 'gestion');
    retried.flush(response([post(1)]));
    fixture.detectChanges();
    expect(el().querySelector('.search-results')).not.toBeNull();
  });

  it('muestra un mensaje de red cuando no hay conexión', () => {
    create();
    type('gestion');
    submit();
    searchRequests().error(new ProgressEvent('error'));
    fixture.detectChanges();

    expect(el().querySelector('[role="alert"]')!.textContent).toContain('No se pudo conectar con el servidor');
  });

  it('muestra el mensaje del backend cuando responde 400', () => {
    create();
    type('gestion');
    submit();
    searchRequests().flush({ status: 400, message: 'La búsqueda no puede tener más de 5 palabras' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(el().querySelector('[role="alert"]')!.textContent).toContain('La búsqueda no puede tener más de 5 palabras');
  });

  it('una búsqueda nueva cancela la petición anterior', () => {
    create();
    component.onSubmit('primera');
    const first = searchRequests(r => r.params.get('q') === 'primera');

    component.onSubmit('segunda');
    expect(first.cancelled).toBeTrue();
    searchRequests(r => r.params.get('q') === 'segunda').flush(response([post(1)]));
  });

  it('limpiar vuelve al feed sin petición y cancela la que estuviera en curso', async () => {
    create();
    const emitted: boolean[] = [];
    component.activeChange.subscribe(v => emitted.push(v));

    type('gestion');
    submit();
    const pending = searchRequests();

    el().querySelector<HTMLButtonElement>('.search-box__clear')!.click();
    fixture.detectChanges();
    await Promise.resolve();

    expect(pending.cancelled).toBeTrue();
    expect(component.state).toBe('idle');
    expect(input().value).toBe('');
    expect(emitted).toEqual([true, false]);
    http.expectNone(r => r.url.endsWith('/search'));
  });

  it('"Ver más" pide la página siguiente del tipo correcto y agrega los resultados', () => {
    create();
    type('gestion');
    submit();
    const tenPosts = Array.from({ length: 10 }, (_, i) => post(i));
    searchRequests().flush(response(tenPosts, [], { postsHasMore: true, postsTotal: 12 }));
    fixture.detectChanges();

    const more = Array.from(el().querySelectorAll<HTMLButtonElement>('ui-button button'))
      .find(b => b.textContent?.includes('Ver más publicaciones'))!;
    more.click();
    fixture.detectChanges();

    const req = searchRequests(r => r.params.get('type') === 'posts');
    expect(req.request.params.get('page')).toBe('1');
    req.flush(response([post(10), post(11)], [], { postsHasMore: false, postsTotal: 12 }));
    fixture.detectChanges();

    expect(el().querySelectorAll('.search-results__section')[0].querySelectorAll('li').length).toBe(12);
    expect(Array.from(el().querySelectorAll('ui-button button')).some(b => b.textContent?.includes('Ver más publicaciones'))).toBeFalse();
  });

  it('guarda el término en la URL al enviar', () => {
    create();
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);

    type('gestion');
    submit();

    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({
      queryParams: { q: 'gestion' },
      queryParamsHandling: 'merge'
    }));
    searchRequests().flush(response([post(1)]));
  });

  it('restaura la búsqueda desde ?q= al cargar', async () => {
    await router.navigateByUrl('/?q=gestion%20academica');
    create();

    const req = searchRequests();
    expect(req.request.params.get('q')).toBe('gestion academica');
    expect(input().value).toBe('gestion academica');
    req.flush(response([post(1)]));
  });

  it('ignora un ?q= demasiado corto', async () => {
    await router.navigateByUrl('/?q=ab');
    create();

    http.expectNone(r => r.url.endsWith('/search'));
    expect(component.state).toBe('idle');
  });

  it('pinta extractos con interpolación: el HTML no se interpreta', () => {
    create();
    type('gestion');
    submit();
    searchRequests().flush(response([post(1, '<img src=x onerror=alert(1)> <b>negrita</b>')]));
    fixture.detectChanges();

    const excerpt = el().querySelector('.search-hit__excerpt')!;
    expect(excerpt.textContent).toBe('<img src=x onerror=alert(1)> <b>negrita</b>');
    expect(el().querySelector('.search-results img')).toBeNull();
    expect(el().querySelector('.search-results b')).toBeNull();
  });
});
