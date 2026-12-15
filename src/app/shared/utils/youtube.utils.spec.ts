import { buildLinkedHtml } from './url.utils';
import { buildYouTubePreviewHtml, getYouTubeVideoId } from './youtube.utils';

const ID = 'dQw4w9WgXcQ';

describe('getYouTubeVideoId', () => {
  it('reconoce watch, youtu.be, shorts, embed y m.youtube.com', () => {
    expect(getYouTubeVideoId(`https://www.youtube.com/watch?v=${ID}&t=10s`)).toBe(ID);
    expect(getYouTubeVideoId(`https://youtu.be/${ID}?si=abc`)).toBe(ID);
    expect(getYouTubeVideoId(`https://youtube.com/shorts/${ID}`)).toBe(ID);
    expect(getYouTubeVideoId(`https://www.youtube.com/embed/${ID}`)).toBe(ID);
    expect(getYouTubeVideoId(`https://m.youtube.com/watch?v=${ID}`)).toBe(ID);
  });

  it('devuelve null para otros sitios, rutas o ids inválidos', () => {
    expect(getYouTubeVideoId('https://example.com/watch?v=' + ID)).toBeNull();
    expect(getYouTubeVideoId('https://www.youtube.com/channel/abc')).toBeNull();
    expect(getYouTubeVideoId('https://www.youtube.com/watch')).toBeNull();
    expect(getYouTubeVideoId('https://www.youtube.com/watch?v="><script>x</script>')).toBeNull();
    expect(getYouTubeVideoId('no es una url')).toBeNull();
  });
});

describe('buildLinkedHtml con embedYouTube', () => {
  it('por defecto deja el enlace de YouTube como un <a> normal', () => {
    const html = buildLinkedHtml(`mira https://youtu.be/${ID}`);
    expect(html).toContain('<a href="https://youtu.be/' + ID + '"');
    expect(html).not.toContain('iframe');
  });

  it('con embedYouTube reemplaza el enlace por el preview y conserva el texto y la puntuación', () => {
    const html = buildLinkedHtml(`mira https://youtu.be/${ID}. Genial`, 'detected-url', 'detected-email', true);

    expect(html).toBe('mira ' + buildYouTubePreviewHtml(ID) + '. Genial');
    expect(html).toContain(`https://www.youtube-nocookie.com/embed/${ID}`);
    expect(html).toContain('class="article-video-preview"');
  });

  it('los enlaces que no son de YouTube siguen siendo enlaces aunque embedYouTube esté activo', () => {
    const html = buildLinkedHtml('ver https://example.com/x', 'detected-url', 'detected-email', true);
    expect(html).toContain('<a href="https://example.com/x"');
    expect(html).not.toContain('iframe');
  });

  it('el texto del usuario sigue escapado (sin inyección de HTML)', () => {
    const html = buildLinkedHtml(`<img src=x onerror=1> https://youtu.be/${ID}`, 'detected-url', 'detected-email', true);
    expect(html).toContain('&lt;img src=x onerror=1&gt;');
    expect(html).not.toContain('<img');
  });

  it('www.youtube.com sin protocolo también genera preview', () => {
    const html = buildLinkedHtml(`www.youtube.com/watch?v=${ID}`, 'detected-url', 'detected-email', true);
    expect(html).toContain('iframe');
  });
});
