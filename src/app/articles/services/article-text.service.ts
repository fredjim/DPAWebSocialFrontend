import { Injectable } from '@angular/core';
import {
  ARTICLE_TEXT_MAX_LENGTH,
  TABLE_FORMAT_VERSION,
  TABLE_MAX_CELL_LENGTH,
  TABLE_MAX_COLUMNS,
  TABLE_MAX_ROWS,
  TABLE_MAX_TITLE_LENGTH,
  TABLE_MAX_URL_LENGTH
} from '../constants/article-text.constants';
import { 
  ParsedArticleText, 
  TableData,
  TableCell, 
  isLinkCell, 
  cellText, 
  isSafeUrl
} from '../models/article-table';

// El formato de almacenamiento es un detalle privado de este servicio:
// ningún otro archivo debe conocer el separador ni el JSON.
const TABLE_START = '<!--TABLE:';
const TABLE_END = '-->';
// Barra invertida (sin escribirla literal en el código fuente)
const BACKSLASH = String.fromCharCode(92);

/**
 * Combina el HTML del editor (Quill) con una tabla opcional en un único string `text`:
 *   <html de Quill><!--TABLE:{"v":1,"table":{...}}-->
 * Si no hay tabla, el texto queda idéntico al HTML (compatible con artículos antiguos).
 */
@Injectable({ providedIn: 'root' })
export class ArticleTextService {

  /** Devuelve el string a guardar en `text`. Sin tabla (o tabla vacía) → el html tal cual. */
  serialize(html: string, table: TableData | null): string {
    const normalized = this.normalizeTable(table);
    if (!normalized || normalized.columns.length === 0 || normalized.rows.length === 0) {
      return html;
    }
    const json = JSON.stringify({ v: TABLE_FORMAT_VERSION, table: normalized })
      .replace(/</g, BACKSLASH + 'u003c')
      .replace(/>/g, BACKSLASH + 'u003e');
    return `${html}${TABLE_START}${json}${TABLE_END}`;
  }

  /**
   * Separa el html de Quill de la tabla. Nunca lanza: ante JSON dañado, versión desconocida
   * o forma inválida devuelve el html (sin el bloque) y table = null.
   */
  parse(text: string | null | undefined): ParsedArticleText {
    const source = text ?? '';
    const start = source.lastIndexOf(TABLE_START);
    if (start === -1) {
      return { html: source, table: null };
    }

    // El bloque se elimina siempre del html, aunque esté dañado.
    const html = source.slice(0, start);
    const block = source.slice(start);
    try {
      if (!block.endsWith(TABLE_END)) {
        throw new Error('bloque de tabla sin cierre');
      }
      const json = block.slice(TABLE_START.length, block.length - TABLE_END.length);
      const data = JSON.parse(json);
      if (!data || data.v !== TABLE_FORMAT_VERSION) {
        throw new Error(`versión de tabla desconocida: ${data?.v}`);
      }
      const table = this.toValidTable(data.table);
      if (!table) {
        throw new Error('forma de tabla inválida');
      }
      return { html, table };
    } catch (error) {
      console.warn('[ArticleTextService] No se pudo leer la tabla del artículo:', error);
      return { html, table: null };
    }
  }

  /** Lista de errores (vacía si todo es válido). Incluye el límite total de caracteres. */
  validate(html: string, table: TableData | null): string[] {
    const errors: string[] = [];

    if (table) {
      const normalized = this.normalizeTable(table)!;
      const cells = normalized.rows.flat();

      if (normalized.columns.length < 1) {
        errors.push('La tabla debe tener al menos 1 columna.');
      }
      if (normalized.columns.length > TABLE_MAX_COLUMNS) {
        errors.push(`La tabla admite máximo ${TABLE_MAX_COLUMNS} columnas.`);
      }
      if (normalized.rows.length < 1) {
        errors.push('La tabla debe tener al menos 1 fila con datos.');
      }
      if (normalized.rows.length > TABLE_MAX_ROWS) {
        errors.push(`La tabla admite máximo ${TABLE_MAX_ROWS} filas.`);
      }
      if (normalized.columns.some(column => column.length === 0)) {
        errors.push('Los nombres de columna no pueden estar vacíos.');
      }
      if (normalized.columns.some(column => column.length > TABLE_MAX_CELL_LENGTH)
        || cells.some(cell => cellText(cell).length > TABLE_MAX_CELL_LENGTH)) {
        errors.push(`Cada celda y cada nombre de columna admite máximo ${TABLE_MAX_CELL_LENGTH} caracteres.`);
      }
      if ((normalized.title ?? '').length > TABLE_MAX_TITLE_LENGTH) {
        errors.push(`El título de la tabla admite máximo ${TABLE_MAX_TITLE_LENGTH} caracteres.`);
      }

      const links = cells.filter(isLinkCell);
      if (links.some(link => !isSafeUrl(link.url))) {
        errors.push('Los enlaces deben ser URLs válidas que empiecen con http:// o https://.');
      }
      if (links.some(link => link.url.length > TABLE_MAX_URL_LENGTH)) {
        errors.push(`Cada enlace admite máximo ${TABLE_MAX_URL_LENGTH} caracteres.`);
      }
    }

    const total = this.serialize(html, table).length;
    if (total > ARTICLE_TEXT_MAX_LENGTH) {
      errors.push(
        `El contenido excede el límite por ${total - ARTICLE_TEXT_MAX_LENGTH} caracteres `
        + `(${total}/${ARTICLE_TEXT_MAX_LENGTH}).`
      );
    }

    return errors;
  }

  /** Longitud total que ocuparía el texto una vez serializado (para el contador). */
  length(html: string, table: TableData | null): number {
    return this.serialize(html, table).length;
  }

  /** Aplica trim a todos los valores y elimina las filas totalmente vacías. */
  private normalizeTable(table: TableData | null): TableData | null {
    if (!table) {
      return null;
    }
    const columns = (table.columns ?? []).map(column => String(column ?? '').trim());
    const rows = (table.rows ?? [])
      .map(row => columns.map((_, index) => this.normalizeCell(row?.[index])))
      .filter(row => row.some(cell => isLinkCell(cell) || cell.length > 0));
    const title = (table.title ?? '').trim();

    return title ? { title, columns, rows } : { columns, rows };
  }

  private normalizeCell(cell: unknown): TableCell {
    if (isLinkCell(cell)) {
      const url = cell.url.trim();
      const text = cell.text.trim();
      return url ? { text, url } : text;   // sin URL, deja de ser enlace
    }
    return String(cell ?? '').trim();
  }

  /** Valida la forma de un objeto parseado; devuelve la tabla tipada o null. */
  private toValidTable(value: unknown): TableData | null {
    if (!value || typeof value !== 'object') {
      return null;
    }
    const { title, columns, rows } = value as Record<string, unknown>;

    if (!Array.isArray(columns) || !Array.isArray(rows)) {
      return null;
    }
    if (columns.length < 1 || columns.length > TABLE_MAX_COLUMNS || rows.length > TABLE_MAX_ROWS) {
      return null;
    }
    if (!columns.every(column => typeof column === 'string')) {
      return null;
    }
    const toCell = (cell: unknown): TableCell | null => {
      if (typeof cell === 'string') return cell;
      if (isLinkCell(cell)) {
        return isSafeUrl(cell.url) ? { text: cell.text, url: cell.url } : cell.text;
      }
      return null;
    };

    const validRows: TableCell[][] = [];
    for (const row of rows) {
      if (!Array.isArray(row) || row.length !== columns.length) return null;
      const cells = row.map(cell => toCell(cell));
      if (cells.some(cell => cell === null)) return null;
      validRows.push(cells as TableCell[]);
    }
    if (title !== undefined && typeof title !== 'string') {
      return null;
    }

    return {
      ...(title ? { title: title as string } : {}),
      columns: columns as string[],
      rows: validRows
    };
  }
}
