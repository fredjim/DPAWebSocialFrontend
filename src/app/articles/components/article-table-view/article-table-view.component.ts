import { Component, Input } from '@angular/core';
import { TableData } from '../../models/article-table';

/**
 * Muestra la tabla de un artículo. Las celdas se pintan solo con interpolación ({{ }}),
 * nunca con [innerHTML], para que ningún valor pueda inyectar HTML.
 */
@Component({
  selector: 'app-article-table-view',
  templateUrl: './article-table-view.component.html',
  styleUrl: './article-table-view.component.scss'
})
export class ArticleTableViewComponent {
  @Input() table: TableData | null = null;
}
