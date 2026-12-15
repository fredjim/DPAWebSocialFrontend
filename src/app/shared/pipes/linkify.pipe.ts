// shared/pipes/linkify.pipe.ts
import { Pipe, PipeTransform } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { buildLinkedHtml } from '../utils/url.utils';

@Pipe({
  name: 'linkify',
})
export class LinkifyPipe implements PipeTransform {
  constructor(private readonly sanitizer: DomSanitizer) {}

  /** `embedYouTube`: los enlaces de YouTube se muestran como preview del video en lugar de un enlace. */
  transform(value: string | null | undefined, embedYouTube = false): SafeHtml {
    if (!value) return '';
    const html = buildLinkedHtml(value, 'detected-url', 'detected-email', embedYouTube);
    return this.sanitizer.bypassSecurityTrustHtml(html);
  }
}