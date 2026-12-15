// Los ids de video de YouTube son de 11 caracteres [A-Za-z0-9_-]. Validarlo evita que un enlace
// manipulado inyecte atributos al construir el HTML del preview.
const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

/** Devuelve el id del video si la URL es un enlace de YouTube (watch, youtu.be, shorts, embed); si no, null. */
export function getYouTubeVideoId(url: string): string | null {
  try {
    const parsedUrl = new URL(url);
    const hostname = parsedUrl.hostname.toLowerCase().replace(/^www\./, '');
    let videoId: string | null = null;

    if (hostname === 'youtu.be') {
      videoId = parsedUrl.pathname.slice(1).split('/')[0] || null;
    } else if (hostname === 'youtube.com' || hostname === 'm.youtube.com') {
      if (parsedUrl.pathname === '/watch') {
        videoId = parsedUrl.searchParams.get('v');
      } else {
        const pathParts = parsedUrl.pathname.split('/').filter(Boolean);
        if (pathParts[0] === 'shorts' || pathParts[0] === 'embed') {
          videoId = pathParts[1] || null;
        }
      }
    }

    return videoId && YOUTUBE_ID_REGEX.test(videoId) ? videoId : null;
  } catch {
    return null;
  }
}

/**
 * HTML del preview (iframe + enlace "Abrir video en YouTube"), mismo markup y clase que usan los
 * artículos. Sin espacios entre etiquetas: los posts se pintan con white-space: pre-wrap.
 */
export function buildYouTubePreviewHtml(videoId: string): string {
  // videoId ya viene validado por getYouTubeVideoId (solo [A-Za-z0-9_-]), por eso no necesita escape
  return '<div class="article-video-preview">'
    + `<iframe src="https://www.youtube-nocookie.com/embed/${videoId}" title="Video de YouTube" loading="lazy"`
    + ' allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"'
    + ' allowfullscreen="true"></iframe>'
    + `<a href="https://www.youtube.com/watch?v=${videoId}" target="_blank" rel="noopener noreferrer">Abrir video en YouTube</a>`
    + '</div>';
}
