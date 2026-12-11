import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { SearchService } from './search.service';
import { environment } from '../../../environments/environment';

describe('SearchService', () => {
  let service: SearchService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(SearchService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('hace GET search con q, type, page y size', () => {
    service.search('  gestión  ', 'posts', 2, 5).subscribe();

    const req = http.expectOne(r => r.url === `${environment.BACK_END_HOST_DEV}/search`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('q')).toBe('gestión');
    expect(req.request.params.get('type')).toBe('posts');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('size')).toBe('5');
    req.flush({});
  });

  it('usa type=all, page=0 y el tamaño de página por defecto', () => {
    service.search('becas').subscribe();

    const req = http.expectOne(r => r.url === `${environment.BACK_END_HOST_DEV}/search`);
    expect(req.request.params.get('type')).toBe('all');
    expect(req.request.params.get('page')).toBe('0');
    expect(req.request.params.get('size')).toBe('10');
    req.flush({});
  });

  it('codifica el término como parámetro (no lo concatena en la URL)', () => {
    service.search('a&b=c %_').subscribe();

    const req = http.expectOne(r => r.url === `${environment.BACK_END_HOST_DEV}/search`);
    expect(req.request.params.get('q')).toBe('a&b=c %_');
    // El "&" del término viaja codificado: no puede inyectar otro parámetro en la consulta
    expect(req.request.urlWithParams).toContain('q=a%26b');
    expect(req.request.urlWithParams).not.toContain('&b=');
    req.flush({});
  });
});
