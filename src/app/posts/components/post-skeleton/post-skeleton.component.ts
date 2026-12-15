import { Component, Input } from '@angular/core';

/**
 * Skeleton con la forma de una tarjeta de publicación (post.component).
 * Se muestra mientras se cargan los posts.
 */
@Component({
  selector: 'app-post-skeleton',
  templateUrl: './post-skeleton.component.html',
  styleUrl: './post-skeleton.component.scss'
})
export class PostSkeletonComponent {
  @Input() set count(value: number) {
    this.items = Array.from({ length: Math.max(0, Math.floor(value)) });
  }

  public items: undefined[] = Array.from({ length: 2 });
}
