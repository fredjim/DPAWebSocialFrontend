import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SEARCH_PAGE_SIZE, SearchResponse, SearchType } from '../models/search.models';

@Injectable({
  providedIn: 'root'
})
export class SearchService {

  private readonly ROOT_URL = `${environment.BACK_END_HOST_DEV}`;
  private readonly searchUrl = 'search';

  constructor(private readonly http: HttpClient) {}

  // GET search?q=&type=&page=&size=  (el TenantInterceptor agrega X-Tenant-Slug)
  search(term: string, type: SearchType = 'all', page = 0, size = SEARCH_PAGE_SIZE): Observable<SearchResponse> {
    const params = new HttpParams()
      .set('q', term.trim())
      .set('type', type)
      .set('page', page)
      .set('size', size);

    return this.http.get<SearchResponse>(`${this.ROOT_URL}/${this.searchUrl}`, { params });
  }
}
