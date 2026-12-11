import { Component, EventEmitter, inject, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, ViewChild } from '@angular/core';
import { SectionService } from '../../services/section.service';
import { Section } from '../../../shared/models/section';
import { UserDetail } from '../../../shared/models/user-detail';
import { AuthService } from '../../../authentication/services/auth.service';
import { UserStateService } from '../../../core/services/user-state.service';
import { NavItem } from '../../../shared/models/nav-item';
import { filter, Subject, takeUntil } from 'rxjs';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { CustomToastComponent } from '../../../shared/components/custom-toast/custom-toast.component';

@Component({
  selector: 'app-sections-panel',
  templateUrl: './sections-panel.component.html',
  styleUrl: './sections-panel.component.scss'
})
export class SectionsPanelComponent implements OnInit, OnChanges, OnDestroy {
  private readonly sectionService = inject(SectionService);
  private readonly authService = inject(AuthService);
  private readonly userStateService = inject(UserStateService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy$ = new Subject<void>();
  public sections: Section[] = []; 
  // true mientras llega el listado de secciones (muestra el skeleton si aun no hay ninguna)
  public isLoadingSections = true;
  // Anchos (variados) de las barras del skeleton
  public readonly skeletonWidths = ['85%', '65%', '75%', '55%', '70%'];
  isMobileMenuOpen = false;
  public currentUser!: UserDetail;
  public showButtonNewSection = true;

  @Input() currentNavItem!: NavItem;
  @Input() isMobile: boolean = false;
  @Output() collapse = new EventEmitter<void>(); 
  uuidSectionToEdit: string = '';
  @ViewChild('customToast') customToast!: CustomToastComponent;

  ngOnInit(): void {
    this.userStateService.currentUser$
      .pipe(
      takeUntil(this.destroy$)
    ).subscribe(user => {
      if(!user) return;
      this.currentUser = user;
    });

    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      takeUntil(this.destroy$)
    ).subscribe(() => {
      const currentNavItemPath = this.route.snapshot.paramMap.get('pathNavItem');
      
      if (currentNavItemPath && currentNavItemPath === this.currentNavItem?.path) {
        if (this.sections.length > 0 && !this.isCurrentSectionValid()) {
          this.navigateToFirstSection();
        }
      }
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if(changes['currentNavItem'] && this.currentNavItem){
      // Al cambiar de menu se descartan las secciones del menu anterior (se vuelve a ver el skeleton)
      const previousNavItem = changes['currentNavItem'].previousValue as NavItem | undefined;
      if (previousNavItem && previousNavItem.uuid !== this.currentNavItem.uuid) {
        this.sections = [];
      }
      this.isLoadingSections = true;
      this.loadSections();
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadSections(): void {
    this.sectionService.getAllSectionsByNavItemId(this.currentNavItem.uuid)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: secs => {
          this.sections = secs;
          this.isLoadingSections = false;

          // Navegar al primer elemento solo si no estamos ya en una sección válida
          if (this.sections.length > 0 && this.isCurrentNavItemValid() && !this.isCurrentSectionValid()) {
            this.navigateToFirstSection();
          }
        },
        error: () => {
          // Si falla, el skeleton debe apagarse igualmente
          this.isLoadingSections = false;
        }
      });
  }

  // Skeleton solo en la primera carga (al refrescar tras crear/editar no se oculta la lista)
  public get showSkeleton(): boolean {
    return this.isLoadingSections && this.sections.length === 0;
  }

  private isCurrentNavItemValid(): boolean {
    const currentNavItemPath = this.route.snapshot.paramMap.get('pathNavItem');
    // Comparar con el navItem actual del componente
    return currentNavItemPath === this.currentNavItem?.path;
  }

  private isCurrentSectionValid(): boolean {
    const currentSectionPath = this.route.snapshot.firstChild?.paramMap.get('pathSection') ?? null;
    return this.sections.some(section => section.path === currentSectionPath);
  }

  private navigateToFirstSection(): void {
    const firstSection = this.sections[0];
    this.router.navigate([firstSection.path], {
      relativeTo: this.route,
      replaceUrl: true // Reemplaza la URL actual en el historial
    });
  }
  
  toggleMobileMenu() {
    this.isMobileMenuOpen = !this.isMobileMenuOpen;
  }

  closeMobileMenu() {
    this.collapse.emit();
  }

  onCreatedSection(event: {section?: Section, error?: any}): void {
    if (event.section) {
      // El backend puede haber desplazado el orderIndex de otras sections al insertar en una posición
      // explícita: se refresca la lista completa en vez de parchear el array local.
      this.loadSections();
      this.customToast.showSuccess('Sección creada exitosamente');
    } else {
      if (event.error?.status === 409) {
        this.customToast.showError('Ya existe una sección con esa ruta.');
      } else {
        this.customToast.showError('Error al crear sección');
      }
    }
  }

  onDeletedSection(event: {section?: Section, error?: any}): void {
    if (event.section) {
      // El backend cierra el hueco dejado en el orderIndex del resto de sections al eliminar
      this.loadSections();
      this.customToast.showSuccess('Sección eliminada exitosamente');
    } else {
      this.customToast.showError('Error al eliminar sección');
    }
  }

  onEditSection(event: {section?: Section, error?: any}): void {
    if (event.section) {
      // El backend puede haber desplazado el orderIndex de otras sections al mover esta a una nueva posición
      this.loadSections();
      this.customToast.showSuccess('Sección actualizada exitosamente');
    } else {
      if (event.error?.status === 409) {
        this.customToast.showError('Ya existe una sección con esa ruta.');
      } else {
        this.customToast.showError('Error al actualizar sección');
      }
    }
  }

  getLastOrderIndexSection(): number {
    return this.sections.at(-1)?.orderIndex ?? this.sections.length;
  }

  hideButtonNewSection(): void {
    this.showButtonNewSection = false;
  }

  editSectionByUuid(uuid: string): void {
    this.uuidSectionToEdit = uuid;
  }

  onCloseEditSection(): void {
    this.uuidSectionToEdit = '';
  }
}
