/**
 * Límites del texto de un artículo y de su tabla opcional.
 * Un único lugar para todos los valores configurables.
 */

/** Longitud máxima de `text` (coincide con article.text varchar(15000) en BD y entidad). */
export const ARTICLE_TEXT_MAX_LENGTH = 15000;

/** Versión del formato JSON de la tabla guardada dentro de `text`. */
export const TABLE_FORMAT_VERSION = 1;

export const TABLE_MAX_COLUMNS = 10;
export const TABLE_MAX_ROWS = 30;
/** Máximo de caracteres por celda y por nombre de columna. */
export const TABLE_MAX_CELL_LENGTH = 150;
export const TABLE_MAX_TITLE_LENGTH = 100;

/** Máximo de caracteres para un enlace en celda */
export const TABLE_MAX_URL_LENGTH = 300;
