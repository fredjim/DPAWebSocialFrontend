import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import {
  TABLE_MAX_CELL_LENGTH,
  TABLE_MAX_COLUMNS,
  TABLE_MAX_ROWS,
  TABLE_MAX_TITLE_LENGTH,
  TABLE_MAX_URL_LENGTH
} from '../../constants/article-text.constants';
import { TableData, isSafeUrl, isLinkCell } from '../../models/article-table';

/**
 * Editor de una tabla simple. Mantiene un borrador y emite la tabla en cada cambio
 * para que el formulario del artículo pueda actualizar su contador de caracteres.
 * No conoce el formato de almacenamiento (eso es responsabilidad de ArticleTextService).
*/

interface EditorCell { text: string; url: string; linkOpen: boolean; }

@Component({
  selector: 'app-article-table-editor',
  templateUrl: './article-table-editor.component.html',
  styleUrl: './article-table-editor.component.scss'
})
export class ArticleTableEditorComponent implements OnInit {
  @Input() table: TableData | null = null;
  @Output() tableChange = new EventEmitter<TableData | null>();
  @Output() closed = new EventEmitter<void>();

  public readonly MAX_COLUMNS = TABLE_MAX_COLUMNS;
  public readonly MAX_ROWS = TABLE_MAX_ROWS;
  public readonly MAX_CELL_LENGTH = TABLE_MAX_CELL_LENGTH;
  public readonly MAX_TITLE_LENGTH = TABLE_MAX_TITLE_LENGTH;
  public readonly MAX_URL_LENGTH = TABLE_MAX_URL_LENGTH;
  public readonly isSafeUrl = isSafeUrl;
  
  private newCell(): EditorCell {
    return { text: '', url: '', linkOpen: false };
  }

  public title = '';
  public columns: string[] = [];
  public rows: EditorCell[][] = [];

  ngOnInit(): void {
    if (this.table) {
      this.title = this.table.title ?? '';
      this.columns = [...this.table.columns];
      this.rows = this.table.rows.map(row => row.map(cell =>
        isLinkCell(cell)
          ? { text: cell.text, url: cell.url, linkOpen: false }
          : { text: cell, url: '', linkOpen: false }
      ));
    } else {
      this.columns = ['Columna 1', 'Columna 2'];
      this.rows = [[this.newCell(), this.newCell()]];
      this.emitChange();
    }
  }

  public trackByIndex(index: number): number {
    return index;
  }

  public setTitle(value: string): void {
    this.title = value;
    this.emitChange();
  }

  public setColumn(index: number, value: string): void {
    this.columns[index] = value;
    this.emitChange();
  }

  public setCell(r: number, c: number, value: string): void {
    this.rows[r][c].text = value;
    this.emitChange();
  }

  public setCellUrl(r: number, c: number, value: string): void {
    this.rows[r][c].url = value;
    this.emitChange();
  }

  public toggleLink(r: number, c: number): void {
    this.rows[r][c].linkOpen = !this.rows[r][c].linkOpen;
  }

  public removeLink(r: number, c: number): void {
    const cell = this.rows[r][c];
    cell.url = '';
    cell.linkOpen = false;
    this.emitChange();
  }

  public addColumn(): void {
    if (this.columns.length >= this.MAX_COLUMNS) return;
    this.columns.push(`Columna ${this.columns.length + 1}`);
    this.rows.forEach(row => row.push(this.newCell()));
    this.emitChange();
  }

  public removeColumn(index: number): void {
    if (this.columns.length <= 1) return;
    this.columns.splice(index, 1);
    this.rows.forEach(row => row.splice(index, 1));
    this.emitChange();
  }

  public addRow(): void {
    if (this.rows.length >= this.MAX_ROWS) return;
    this.rows.push(this.columns.map(() => this.newCell()));
    this.emitChange();
  }

  public removeRow(index: number): void {
    if (this.rows.length <= 1) return;
    this.rows.splice(index, 1);
    this.emitChange();
  }

  public removeTable(): void {
    this.tableChange.emit(null);
    this.closed.emit();
  }

  public close(): void {
    this.closed.emit();
  }

  private emitChange(): void {
    this.tableChange.emit({
      ...(this.title ? { title: this.title } : {}),
      columns: [...this.columns],
      rows: this.rows.map(row => row.map(cell => {
        const url = cell.url.trim();
        return url ? { text: cell.text, url } : cell.text;
      }))
    });
  }
}
