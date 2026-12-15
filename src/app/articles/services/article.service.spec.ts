import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ArticleService } from './article.service';
import { environment } from '../../../environments/environment';

describe('ArticleService', () => {
  let service: ArticleService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(ArticleService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reorderArticle hace PUT articles/{uuid}/order con la nueva posicion', () => {
    service.reorderArticle('abc', 3).subscribe();

    const req = http.expectOne(`${environment.BACK_END_HOST_DEV}/articles/abc/order`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ orderIndex: 3 });
    req.flush({});
  });
});
