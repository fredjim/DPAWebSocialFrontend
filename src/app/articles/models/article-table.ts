export interface TableCellLink {
    text: string;
    url:  string;
}

export type TableCell = string | TableCellLink;

export interface TableData {
    title?:  string;
    columns: string[];
    rows:    TableCell[][];
}

export interface ParsedArticleText {
    html:  string;
    table: TableData | null;
}

export function isLinkCell(cell: unknown): cell is TableCellLink {
    return typeof cell === 'object' && cell !== null
        && typeof (cell as TableCellLink).text === 'string'
        && typeof (cell as TableCellLink).url === 'string';
}

export function cellText(cell: TableCell): string {
    return isLinkCell(cell) ? cell.text : cell;
}

export function isSafeUrl(value: string): boolean {
    try {
        const { protocol } = new URL(value);
        return protocol === 'http:' || protocol === 'https:';
    } catch {
        return false;
    }
}