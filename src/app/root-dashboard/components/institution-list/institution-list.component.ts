import { Component, OnInit, signal, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { CustomToastComponent } from '../../../shared/components/custom-toast/custom-toast.component';
import { Institution } from '../../models/institution.model';
import { InstitutionAdminService } from '../../services/institution-admin.service';
import { TableColumn } from '../../../shared/components/custom-table/custom-table.component';

@Component({
  selector: 'app-institution-list',
  templateUrl: './institution-list.component.html',
  styleUrl: './institution-list.component.scss'
})
export class InstitutionListComponent implements OnInit {

  institutions: Institution[] = [];
  isLoading = signal(false);
  showCreateModal = signal(false);
  /** 'active' = unidades activas, 'deleted' = papelera (desactivadas) */
  view = signal<'active' | 'deleted'>('active');
  @ViewChild('toastRef') private readonly toastRef!: CustomToastComponent;

  private readonly activeColumns: TableColumn[] = [
    { field: 'name', header: 'Nombre', sortable: true, type: 'text' },
    { field: 'slug', header: 'Slug', sortable: true, type: 'badge' },
    { field: 'email', header: 'Email', sortable: true, type: 'text' },
    { field: 'category', header: 'Categoría', sortable: true, type: 'text' },
    { field: 'url', header: 'Sitio Web', sortable: false, type: 'text' }
  ];

  private readonly deletedColumns: TableColumn[] = [
    { field: 'name', header: 'Nombre', sortable: true, type: 'text' },
    { field: 'slug', header: 'Slug', sortable: true, type: 'badge' },
    { field: 'email', header: 'Email', sortable: true, type: 'text' },
    { field: 'deletedAt', header: 'Desactivada el', sortable: true, type: 'date' }
  ];

  columns: TableColumn[] = this.activeColumns;

  globalFilterFields = ['name', 'slug', 'email', 'category'];

  constructor(
    private readonly institutionService: InstitutionAdminService,
    private readonly confirmationService: ConfirmationService,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    this.loadInstitutions();
  }

  setView(view: 'active' | 'deleted'): void {
    if (this.view() === view) return;
    this.view.set(view);
    this.columns = view === 'active' ? this.activeColumns : this.deletedColumns;
    this.institutions = [];
    this.loadInstitutions();
  }

  loadInstitutions(): void {
    this.isLoading.set(true);
    const request$ = this.view() === 'active'
      ? this.institutionService.getAll()
      : this.institutionService.getDeleted();
    request$.subscribe({
      next: data => {
        this.institutions = data;
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.toastRef.showError('No se pudieron cargar las instituciones', 'Error');
      }
    });
  }

  onInstitutionCreated(institution: Institution): void {
    this.showCreateModal.set(false);
    this.router.navigate(['/root/institutions', institution.uuid]);
  }

  goToDetail(uuid: string): void {
    this.router.navigate(['/root/institutions', uuid]);
  }

  confirmDelete(institution: Institution): void {
    this.confirmationService.confirm({
      message: `¿Desea desactivar la unidad <strong>${institution.name}</strong>?<br><br>`
        + 'La unidad dejará de estar visible y sus usuarios no podrán iniciar sesión. '
        + 'Podrá restaurarla desde la pestaña <strong>Eliminadas</strong>.',
      header: 'Desactivar unidad',
      icon: 'fa-solid fa-triangle-exclamation',
      acceptLabel: 'Desactivar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger p-button-sm',
      rejectButtonStyleClass: 'p-button-secondary p-button-sm',
      acceptIcon: 'fa-solid fa-trash-can me-2',
      rejectIcon: 'fa-solid fa-xmark me-2',
      accept: () => this.deleteInstitution(institution.uuid!)
    });
  }

  private deleteInstitution(uuid: string): void {
    this.institutionService.delete(uuid).subscribe({
      next: () => {
        this.toastRef.showSuccess('Unidad desactivada. Puede restaurarla desde "Eliminadas".', 'Éxito');
        this.institutions = this.institutions.filter(i => i.uuid !== uuid);
      },
      error: () => this.toastRef.showError('No se pudo desactivar la unidad', 'Error')
    });
  }

  confirmRestore(institution: Institution): void {
    this.confirmationService.confirm({
      message: `¿Desea restaurar la unidad <strong>${institution.name}</strong>?<br><br>`
        + `Volverá a estar disponible con el slug <strong>${institution.slug}</strong> `
        + 'y sus usuarios podrán iniciar sesión nuevamente.',
      header: 'Restaurar unidad',
      icon: 'fa-solid fa-rotate-left',
      acceptLabel: 'Restaurar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-success p-button-sm',
      rejectButtonStyleClass: 'p-button-secondary p-button-sm',
      acceptIcon: 'fa-solid fa-rotate-left me-2',
      rejectIcon: 'fa-solid fa-xmark me-2',
      accept: () => this.restoreInstitution(institution)
    });
  }

  private restoreInstitution(institution: Institution): void {
    this.institutionService.restore(institution.uuid!).subscribe({
      next: () => {
        this.toastRef.showSuccess('Unidad restaurada', 'Éxito');
        this.institutions = this.institutions.filter(i => i.uuid !== institution.uuid);
      },
      error: err => {
        const msg = err?.status === 409
          ? `El slug "${institution.slug}" ya lo usa otra unidad activa. Cambie el slug de esa unidad e intente de nuevo.`
          : 'No se pudo restaurar la unidad';
        this.toastRef.showError(msg, 'Error');
      }
    });
  }
}
