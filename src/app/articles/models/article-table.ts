export interface TableData {
    title?:  string;
    columns: string[];
    rows:    string[][];
}

export interface ParsedArticleText {
    html:  string;
    table: TableData | null;
}
