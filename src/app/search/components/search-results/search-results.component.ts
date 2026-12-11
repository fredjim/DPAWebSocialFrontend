import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ArticleHit, PostHit, SearchSection } from '../../models/search.models';

/**
 * Lista de resultados agrupados en "Publicaciones" y "Artículos". Es presentacional: todo el texto
 * (título, extracto) se pinta solo con interpolación {{ }}; nunca con [innerHTML].
 */
@Component({
  selector: 'app-search-results',
  templateUrl: './search-results.component.html',
  styleUrl: './search-results.component.scss'
})
export class SearchResultsComponent {
  @Input({ required: true }) posts!: SearchSection<PostHit>;
  @Input({ required: true }) articles!: SearchSection<ArticleHit>;

  @Output() loadMore = new EventEmitter<'posts' | 'articles'>();
}
