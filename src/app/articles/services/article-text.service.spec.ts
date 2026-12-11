import { TestBed } from '@angular/core/testing';
import { ArticleTextService } from './article-text.service';
import { TableData } from '../models/article-table';
import {
  ARTICLE_TEXT_MAX_LENGTH,
  TABLE_MAX_CELL_LENGTH,
  TABLE_MAX_COLUMNS,
  TABLE_MAX_ROWS
} from '../constants/article-text.constants';

describe('ArticleTextService', () => {
  let service: ArticleTextService;

  const authorities: TableData = {
    title: 'Autoridades',
    columns: ['Nombre', 'Cargo', 'Gestión'],
    rows: [
      ['Ana Pérez', 'Directora', '2020-2024'],
      ['Luis Rojas', 'Jefe de área', '2021-2025']
    ]
  };

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ArticleTextService);
  });

  describe('artículo antiguo (sin tabla)', () => {
    it('parse devuelve el texto intacto y table null', () => {
      const text = '<p>Hola <strong>mundo</strong></p>';
      expect(service.parse(text)).toEqual({ html: text, table: null });
    });

    it('serialize sin tabla devuelve el html idéntico (sin separador)', () => {
      const html = '<p>Hola</p>';
      expect(service.serialize(html, null)).toBe(html);
    });

    it('serialize con tabla vacía no agrega separador', () => {
      const html = '<p>Hola</p>';
      expect(service.serialize(html, { columns: ['A'], rows: [['', '']] })).toBe(html);
      expect(service.serialize(html, { columns: [], rows: [] })).toBe(html);
    });

    it('parse tolera null, undefined y cadena vacía', () => {
      expect(service.parse(null)).toEqual({ html: '', table: null });
      expect(service.parse(undefined)).toEqual({ html: '', table: null });
      expect(service.parse('')).toEqual({ html: '', table: null });
    });
  });

  describe('artículo con tabla', () => {
    it('ida y vuelta conserva html y tabla', () => {
      const html = '<p>Texto del artículo</p>';
      const parsed = service.parse(service.serialize(html, authorities));
      expect(parsed.html).toBe(html);
      expect(parsed.table).toEqual(authorities);
    });

    it('el html devuelto por parse nunca contiene el bloque de la tabla', () => {
      const serialized = service.serialize('<p>x</p>', authorities);
      expect(serialized).toContain('<!--TABLE:');
      expect(service.parse(serialized).html).not.toContain('TABLE');
    });

    it('aplica trim y elimina filas totalmente vacías', () => {
      const messy: TableData = {
        title: '  Título  ',
        columns: ['  Nombre ', ' Cargo'],
        rows: [['  Ana ', ' Directora '], ['', '   '], ['Luis', '']]
      };
      const { table } = service.parse(service.serialize('', messy));
      expect(table).toEqual({
        title: 'Título',
        columns: ['Nombre', 'Cargo'],
        rows: [['Ana', 'Directora'], ['Luis', '']]
      });
    });
  });

  describe('JSON dañado o versión desconocida', () => {
    beforeEach(() => {
      spyOn(console, 'warn');
    });

    it('JSON dañado: no lanza, devuelve el html limpio y table null', () => {
      const text = '<p>hola</p><!--TABLE:{no es json-->';
      let result: ReturnType<typeof service.parse> | undefined;
      expect(() => (result = service.parse(text))).not.toThrow();
      expect(result).toEqual({ html: '<p>hola</p>', table: null });
      expect(console.warn).toHaveBeenCalled();
    });

    it('bloque sin cierre: elimina el bloque y table null', () => {
      const result = service.parse('<p>hola</p><!--TABLE:{"v":1');
      expect(result).toEqual({ html: '<p>hola</p>', table: null });
    });

    it('versión desconocida: table null y html limpio', () => {
      const text = '<p>hola</p><!--TABLE:{"v":99,"table":{"columns":["A"],"rows":[["1"]]}}-->';
      expect(service.parse(text)).toEqual({ html: '<p>hola</p>', table: null });
    });

    it('forma inválida (fila de distinto largo): table null', () => {
      const text = '<p>a</p><!--TABLE:{"v":1,"table":{"columns":["A","B"],"rows":[["1"]]}}-->';
      expect(service.parse(text)).toEqual({ html: '<p>a</p>', table: null });
    });

    it('forma inválida (columns no es string[]): table null', () => {
      const text = '<p>a</p><!--TABLE:{"v":1,"table":{"columns":[1,2],"rows":[["1","2"]]}}-->';
      expect(service.parse(text).table).toBeNull();
    });
  });

  describe('celdas con "-->" y "<script>"', () => {
    const hostile: TableData = {
      columns: ['A --> B', '<script>alert(1)</script>'],
      rows: [['--> <!-- fin', '<img src=x onerror=alert(1)>']]
    };

    it('el bloque serializado no contiene "<", ">" ni "-->" salvo el cierre real', () => {
      const serialized = service.serialize('<p>x</p>', hostile);
      const block = serialized.slice(serialized.indexOf('<!--TABLE:'));
      const inner = block.slice('<!--TABLE:'.length, block.length - '-->'.length);
      expect(inner).not.toContain('<');
      expect(inner).not.toContain('>');
      expect(inner).not.toContain('-->');
      expect(block.endsWith('-->')).toBeTrue();
      expect(block.indexOf('-->')).toBe(block.length - 3);
    });

    it('al parsear se restauran los valores originales como texto', () => {
      const { html, table } = service.parse(service.serialize('<p>x</p>', hostile));
      expect(html).toBe('<p>x</p>');
      expect(table).toEqual(hostile);
    });
  });

  describe('validate', () => {
    it('sin tabla y con texto corto no hay errores', () => {
      expect(service.validate('<p>ok</p>', null)).toEqual([]);
    });

    it('tabla válida sin errores', () => {
      expect(service.validate('<p>ok</p>', authorities)).toEqual([]);
    });

    it('rechaza más de 10 columnas', () => {
      const columns = Array.from({ length: TABLE_MAX_COLUMNS + 1 }, (_, i) => `C${i}`);
      const errors = service.validate('', { columns, rows: [columns.map(() => 'x')] });
      expect(errors.some(e => e.includes('columnas'))).toBeTrue();
    });

    it('rechaza más filas que el máximo', () => {
      const rows = Array.from({ length: TABLE_MAX_ROWS + 1 }, () => ['x']);
      const errors = service.validate('', { columns: ['A'], rows });
      expect(errors.some(e => e.includes('filas'))).toBeTrue();
    });

    it('rechaza celdas y columnas de más de 40 caracteres', () => {
      const long = 'x'.repeat(TABLE_MAX_CELL_LENGTH + 1);
      expect(service.validate('', { columns: ['A'], rows: [[long]] }).length).toBeGreaterThan(0);
      expect(service.validate('', { columns: [long], rows: [['x']] }).length).toBeGreaterThan(0);
    });

    it('rechaza nombres de columna vacíos', () => {
      const errors = service.validate('', { columns: ['A', '  '], rows: [['1', '2']] });
      expect(errors.some(e => e.includes('vacíos'))).toBeTrue();
    });

    it('rechaza una tabla sin filas con datos', () => {
      const errors = service.validate('', { columns: ['A'], rows: [[''], ['  ']] });
      expect(errors.some(e => e.includes('1 fila'))).toBeTrue();
    });

    it('texto que supera 5000 caracteres: indica cuántos se pasó', () => {
      const html = 'a'.repeat(ARTICLE_TEXT_MAX_LENGTH + 25);
      const errors = service.validate(html, null);
      expect(errors.length).toBe(1);
      expect(errors[0]).toContain('25 caracteres');
    });

    it('cuenta también la tabla dentro del límite total', () => {
      const html = 'a'.repeat(ARTICLE_TEXT_MAX_LENGTH - 10);
      const errors = service.validate(html, authorities);
      expect(errors.some(e => e.includes('excede el límite'))).toBeTrue();
      expect(service.length(html, authorities)).toBeGreaterThan(ARTICLE_TEXT_MAX_LENGTH);
    });
  });
});
