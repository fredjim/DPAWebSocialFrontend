import { Component, Input } from '@angular/core';

/**
 * Skeleton con la forma del titulo de seccion y de las tarjetas de articulo
 * (article-container.component). Se muestra mientras se cargan los articulos.
 */
@Component({
  selector: 'app-article-skeleton',
  templateUrl: './article-skeleton.component.html',
  styleUrl: './article-skeleton.component.scss'
})
export class ArticleSkeletonComponent {
  @Input() set count(value: number) {
    this.items = Array.from({ length: Math.max(0, Math.floor(value)) });
  }

  public items: undefined[] = Array.from({ length: 3 });
}
