import { Component, inject, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { NavItemService } from '../../../layout/services/nav-item.service';
import { SectionService } from '../../../layout/services/section.service';
import { ArticleService } from '../../services/article.service';
import { Section } from '../../../shared/models/section';
import { UserStateService } from '../../../core/services/user-state.service';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Article } from '../../models/article';
import { UserDetail } from '../../../shared/models/user-detail';
import { SectionStateService } from '../../../layout/services/sections-state.service';
import { catchError, filter, finalize, map, Observable, of, Subscription, switchMap, tap } from 'rxjs';
import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { Link } from '../../models/link';
import { MediaArticle } from '../../models/media-article';
import { NavItem } from '../../../shared/models/nav-item';
import { CustomToastComponent } from '../../../shared/components/custom-toast/custom-toast.component';
import { Media } from '../../../shared/models/media';
import { ArticleTextService } from '../../services/article-text.service';
import { ParsedArticleText, TableData } from '../../models/article-table';

@Component({
  selector: 'app-article-container',
  templateUrl: './article-container.component.html',
  styleUrl: './article-container.component.scss'
})
export class ArticleContainerComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly navItemService = inject(NavItemService);
  private readonly sectionService = inject(SectionService);
  private readonly articleService = inject(ArticleService);
  private readonly userStateService = inject(UserStateService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly articleTextService = inject(ArticleTextService);
  private readonly parsedTextCache = new Map<string, ParsedArticleText>();
  private readonly sectionStateService = inject(SectionStateService);
  private sectionUpdateSubscription?: Subscription;
  private readonly subscriptions = new Subscription();
  
  currentSection!: Section;
  articles: Article[] = []; 
  public currentUser!: UserDetail;
  public currentNavItem!: NavItem;
  public idArticleToEdit: string = '';
  public isEditReady = false;
  public showButtonNewArticle = true;
  public visibleModalNewButton = false;
  public buttonsOfArticle: Link[] | Omit<Link, 'uuid'>[] = [];
  public visibleModalImagesArticle = false;
  public mediasToModal: MediaArticle[] = [];
  public initialImageModal: number = 0;
  public typeImages = ['image', 'image/webp', 'image/jpg', 'image/jpeg', 'image/png'];
  public typeDocs = ['document', 'application/pdf'];
  public currentNavItemPath!: string | null;
  // true mientras se cargan la seccion y sus articulos (muestra el skeleton)
  public isLoadingArticles = true;
  // true mientras se espera la respuesta del backend al reordenar
  public reordering = false;

  @ViewChild('sectionToastRef') private readonly sectionToastRef!: CustomToastComponent;

  // Variable para el zoom
  zoomLevel = 1;
  minZoom = 1;
  maxZoom = 3;
  zoomStep = 0.5;

  panX = 0;
  panY = 0;
  private isPanning = false;
  private lastX = 0;
  private lastY = 0;
  private pointerId: number | null = null;
  private maxPanX = 0;
  private maxPanY = 0;

  ngOnInit() {
    this.subscriptions.add(
      this.userStateService.currentUser$.subscribe(user => {
        if (!user) return;
        this.currentUser = user;
      })
    )

    this.subscriptions.add(
      this.route.parent?.paramMap.pipe(
        switchMap(params => {
          this.currentNavItemPath = params.get('pathNavItem');

          if(this.currentNavItemPath)
            return this.navItemService.getAllNavItems();
          return [];
        })
      ).subscribe(navItems => {
        const navItemFinded = navItems.find(
          navItem => navItem.path === this.currentNavItemPath
        );
        
        if (navItemFinded) {
          this.currentNavItem = navItemFinded;
        } else {
          this.router.navigate(['/posts']);
        }
      })
    );

    this.subscriptions.add(
      this.route.paramMap.pipe(
        map(params => params.get('pathSection')),
        filter((sectionPath): sectionPath is string => !!sectionPath),
        tap(() => {
          // Muestra el skeleton y descarta los articulos de la seccion anterior
          this.isLoadingArticles = true;
          this.articles = [];
          this.setupSectionUpdates();
        }),
        // switchMap cancela la peticion anterior si se cambia rapido de seccion
        switchMap(sectionPath => this.loadSection(sectionPath))
      ).subscribe(articles => {
        this.articles = articles;
        this.isLoadingArticles = false;
      })
    );
  }

  ngOnDestroy() {
    this.sectionUpdateSubscription?.unsubscribe();
    this.subscriptions.unsubscribe();
  }

  private loadSection(path: string): Observable<Article[]> {
    // SectionResolver ya pidio la seccion antes de activar la ruta: se reutiliza para no repetir el GET.
    // Solo si coincide con la ruta actual; si no (o fue null), se pide como antes.
    const resolvedSection = this.route.snapshot.data['section'] as Section | null | undefined;
    const section$ = resolvedSection?.path === path
      ? of(resolvedSection)
      : this.sectionService.getSectionByPath(path);

    return section$.pipe(
      switchMap(section => {
        this.currentSection = section;
        this.checkForSectionUpdates(); // Verificación inicial
        return this.articleService.getArticlesBySectionUuid(section.uuid);
      }),
      // Si falla, el skeleton debe apagarse igualmente
      catchError(() => {
        this.sectionToastRef?.showError('No se pudieron cargar los artículos', 'Error');
        return of([] as Article[]);
      })
    );
  }

  private setupSectionUpdates() {
    this.sectionUpdateSubscription = this.sectionStateService.currentSection$.subscribe(updated => {
      if (updated && this.currentSection?.uuid === updated?.uuid) {
        this.currentSection.name = updated.name;
        this.sectionStateService.clearSection();
      }
    });
  }

  // Verificación inicial por si ya hay una sección en el estado
  private checkForSectionUpdates() {
    const currentState = this.sectionStateService.getCurrentSectionValue();
    if (currentState && this.currentSection?.uuid === currentState?.uuid) {
      this.currentSection.name = currentState.name;
    }
  }

  closeEdit(){
    this.idArticleToEdit = '';
    this.isEditReady = false;
  }

  // Separa el html del articulo de su tabla (con memo para no re-parsear en cada deteccion de cambios)
  private parsedText(text: string): ParsedArticleText {
    let parsed = this.parsedTextCache.get(text);
    if (!parsed) {
      if (this.parsedTextCache.size > 200) this.parsedTextCache.clear();
      parsed = this.articleTextService.parse(text);
      this.parsedTextCache.set(text, parsed);
    }
    return parsed;
  }

  // Html del articulo sin el bloque de la tabla (siempre usar este y no article.text)
  public articleHtml(text: string): SafeHtml {
    return this.safeText(this.parsedText(text).html);
  }

  public articleTable(text: string): TableData | null {
    return this.parsedText(text).table;
  }

  public safeText(textToSanitizer: string): SafeHtml {
    const normalizedHtml = this.normalizeLineBreaks(textToSanitizer);
    const articleDocument = new DOMParser().parseFromString(normalizedHtml, 'text/html');

    articleDocument.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(link => {
      const videoId = this.getYouTubeVideoId(link.href);
      if (!videoId) return;

      const preview = articleDocument.createElement('div');
      preview.className = 'article-video-preview';

      const iframe = articleDocument.createElement('iframe');
      iframe.src = `https://www.youtube-nocookie.com/embed/${videoId}`;
      iframe.title = link.textContent?.trim() || 'Video de YouTube';
      iframe.loading = 'lazy';
      iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
      iframe.setAttribute('allowfullscreen', 'true');

      const videoLink = articleDocument.createElement('a');
      videoLink.href = `https://www.youtube.com/watch?v=${videoId}`;
      videoLink.target = '_blank';
      videoLink.rel = 'noopener noreferrer';
      videoLink.textContent = 'Abrir video en YouTube';

      preview.append(iframe, videoLink);
      link.replaceWith(preview);
    });

    return this.sanitizer.bypassSecurityTrustHtml(articleDocument.body.innerHTML);
  }

  private getYouTubeVideoId(url: string): string | null {
    try {
      const parsedUrl = new URL(url);
      const hostname = parsedUrl.hostname.toLowerCase().replace(/^www\./, '');

      if (hostname === 'youtu.be') {
        return parsedUrl.pathname.slice(1).split('/')[0] || null;
      }

      if (hostname !== 'youtube.com' && hostname !== 'm.youtube.com') return null;

      if (parsedUrl.pathname === '/watch') {
        return parsedUrl.searchParams.get('v');
      }

      const pathParts = parsedUrl.pathname.split('/').filter(Boolean);
      if (pathParts[0] === 'shorts' || pathParts[0] === 'embed') {
        return pathParts[1] || null;
      }

      return null;
    } catch {
      return null;
    }
  }

  private normalizeLineBreaks(html: string): string {
    return html.replaceAll('\n', '<br>').replaceAll('&nbsp;', ' ');
  }

  public editInfo(idEdit: string): void{
    this.idArticleToEdit = idEdit;
    this.isEditReady = false;
  }

  public onUpdateArticle(updatedArticle: Article): void {
    this.articles = this.articles.map(art => art.uuid === updatedArticle.uuid ? updatedArticle : art);
    this.sectionToastRef.showSuccess('Artículo editado exitosamente', 'Exitoso');
  }

  // Solo un ADMIN puede reordenar, y no mientras se edita un articulo o hay un cambio de orden en curso
  public get canReorder(): boolean {
    return this.currentUser?.role === 'ADMIN'
      && !this.idArticleToEdit
      && !this.reordering
      && this.articles.length > 1;
  }

  // Drag & drop (CDK): el backend desplaza el resto de articulos de la seccion
  public onDropArticle(event: CdkDragDrop<Article[]>): void {
    if (event.previousIndex === event.currentIndex) return;
    this.moveArticle(event.previousIndex, event.currentIndex);
  }

  // Alternativa accesible al arrastre (teclado / movil): subir o bajar una posicion
  public moveArticleBy(index: number, delta: number): void {
    const target = index + delta;
    if (!this.canReorder || target < 0 || target >= this.articles.length) return;
    this.moveArticle(index, target);
  }

  private moveArticle(fromIndex: number, toIndex: number): void {
    const backup = this.articles;
    const moved = backup[fromIndex];
    const reordered = [...backup];
    moveItemInArray(reordered, fromIndex, toIndex);

    // Actualizacion optimista; si el backend falla se restaura el orden anterior
    this.articles = this.renumber(reordered);
    this.reordering = true;
    this.articleService.reorderArticle(moved.uuid, toIndex + 1)
      .pipe(finalize(() => this.reordering = false))
      .subscribe({
        error: () => {
          this.articles = backup;
          this.sectionToastRef.showError('No se pudo cambiar el orden del artículo', 'Error');
        }
      });
  }

  private renumber(list: Article[]): Article[] {
    return list.map((art, i) => ({ ...art, orderIndex: i + 1 }));
  }

  public onDeleteArticle(deletedArticle: Article): void {
    this.articles = this.renumber(this.articles.filter(art => art.uuid !== deletedArticle.uuid));
    this.sectionToastRef.showSuccess('Artículo eliminado exitosamente', 'Exitoso');
  }

  public onCreateArticle(createdArticle: Article): void {
    this.articles.push(createdArticle);
    this.sectionToastRef.showSuccess('Artículo creado exitosamente', 'Exitoso');
  }

  onEditComponentReady() {
    this.isEditReady = true;
  }

  hideButtonNewArticle(): void {
    this.showButtonNewArticle = false
  }

  showModalArticleMedias(mediasArticle: MediaArticle[], imgUuid: string): void {
    this.mediasToModal = mediasArticle.filter(media => media.type.includes('image'));
    this.initialImageModal = this.mediasToModal.findIndex((media) => media.uuid === imgUuid)
    this.visibleModalImagesArticle = true;
  }
  
  closeModalArticleMedias(): void {
    this.mediasToModal = [];
    this.initialImageModal = 0;
    this.resetZoom();
  }

  existTypeMedia(article: Article, typesExist: string[]): boolean {
    return article.medias.some(media => typesExist.includes(media.type));
  }

  // Metodos para el zoom en carousel
  async downloadMedia(media: Media, event: MouseEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation(); // evita que el click llegue al <video> o <img> de atrás

    if(!media.path) return;
    try {
      const response = await fetch(media.path);
      const originalBlob = await response.blob();

      // Forzamos el tipo genérico para que el navegador no intente "previsualizar"
      // el archivo y en su lugar dispare la descarga directa.
      const forcedBlob = new Blob([originalBlob], { type: 'application/octet-stream' });

      const blobUrl = window.URL.createObjectURL(forcedBlob);
      const filename = media.name || media.path.split('/').pop() || `media-${Date.now()}`;

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      window.URL.revokeObjectURL(blobUrl);
    } catch (error) {
      console.error('Error al descargar el archivo', error);
      this.sectionToastRef.showError('Error al descargar el archivo', 'Error');
    }
  }

  zoomIn(): void {
    this.zoomLevel = Math.min(this.zoomLevel + this.zoomStep, this.maxZoom);
    this.panX = 0;
    this.panY = 0;
  }

  zoomOut(): void {
    this.zoomLevel = Math.max(this.zoomLevel - this.zoomStep, this.minZoom);
    this.panX = 0;
    this.panY = 0;
  }

  resetZoom(): void {
    this.zoomLevel = 1;
    this.panX = 0;
    this.panY = 0;
  }

  onCarouselPageChange(): void {
    this.resetZoom();
  }

  startPan(event: PointerEvent): void {
    if (this.zoomLevel === 1) return;
    this.isPanning = true;
    this.pointerId = event.pointerId;
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
    this.lastX = event.clientX;
    this.lastY = event.clientY;

    this.calculatePanBounds(event.target as HTMLImageElement);
  }


  onPan(event: PointerEvent): void {
    if (!this.isPanning || event.pointerId !== this.pointerId) return;

    const deltaX = event.clientX - this.lastX;
    const deltaY = event.clientY - this.lastY;

    const newPanX = this.panX + deltaX / this.zoomLevel;
    const newPanY = this.panY + deltaY / this.zoomLevel;

    // clamp: no dejamos que el pan supere los límites calculados
    this.panX = Math.max(-this.maxPanX, Math.min(this.maxPanX, newPanX));
    this.panY = Math.max(-this.maxPanY, Math.min(this.maxPanY, newPanY));

    this.lastX = event.clientX;
    this.lastY = event.clientY;
  }

  endPan(event: PointerEvent): void {
    this.isPanning = false;

    if (this.pointerId !== null) {
      const target = event.target as HTMLElement;
      if (target.hasPointerCapture(this.pointerId)) {
        target.releasePointerCapture(this.pointerId);
      }
    }

    this.pointerId = null;
  }

  startPanTouch(event: TouchEvent): void {
    if (this.zoomLevel === 1) return;
    const touch = event.touches[0];
    this.isPanning = true;
    this.lastX = touch.clientX;
    this.lastY = touch.clientY;
  }

  onPanTouch(event: TouchEvent): void {
    if (!this.isPanning) return;
    event.preventDefault(); // evita que el navegador haga scroll de la página mientras arrastrás
    event.stopPropagation();
    const touch = event.touches[0];
    const deltaX = touch.clientX - this.lastX;
    const deltaY = touch.clientY - this.lastY;
    this.panX += deltaX / this.zoomLevel;
    this.panY += deltaY / this.zoomLevel;
    this.lastX = touch.clientX;
    this.lastY = touch.clientY;
  }

  private calculatePanBounds(imgEl: HTMLImageElement): void {
    const container = imgEl.closest('.zoom-container') as HTMLElement;
    if (!container) return;

    // offsetWidth/offsetHeight dan el tamaño "de layout" sin el transform aplicado,
    // que es lo que necesitamos como base antes de escalar
    const scaledWidth = imgEl.offsetWidth * this.zoomLevel;
    const scaledHeight = imgEl.offsetHeight * this.zoomLevel;

    const overflowX = Math.max(0, scaledWidth - container.offsetWidth);
    const overflowY = Math.max(0, scaledHeight - container.offsetHeight);

    // dividimos por zoomLevel porque panX/panY se acumulan en unidades
    // "pre-escala" (ver por qué en onPan: deltaX / zoomLevel)
    this.maxPanX = overflowX / 2 / this.zoomLevel;
    this.maxPanY = overflowY / 2 / this.zoomLevel;
  }
}
