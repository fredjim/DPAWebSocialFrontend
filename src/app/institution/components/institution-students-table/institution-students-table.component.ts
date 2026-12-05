import { Component, Input, OnInit, signal, ViewChild } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { finalize } from 'rxjs';
import { AdminUserService } from '../../../root-dashboard/services/admin-user.service';
import { AdminUser, UpdateUserDTO } from '../../../root-dashboard/models/admin-user.model';
import { TableColumn } from '../../../shared/components/custom-table/custom-table.component';
import { CustomToastComponent } from '../../../shared/components/custom-toast/custom-toast.component';

const ONLY_LETTERS = /^[a-zA-Z\s]+$/;
const PHONE_8_DIGITS = /^\d{8}$/;
interface PasswordValidationErrors {
  passwordLength?: true;
  missingLowercase?: true;
  missingUppercase?: true;
  missingNumber?: true;
  missingSpecialChar?: true;
}

@Component({
  selector: 'app-institution-students-table',
  templateUrl: './institution-students-table.component.html',
  styleUrl: './institution-students-table.component.scss'
})
export class InstitutionStudentsTableComponent implements OnInit {

  @Input({ required: true }) institutionUuid!: string;

  students: AdminUser[] = [];
  totalRecords = 0;
  isLoading = signal(false);
  showDialog = signal(false);
  isSaving = signal(false);
  selectedStudent: AdminUser | null = null;
  showPassword = false;
  private lastLazyLoadEvent: any = null;

  public readonly MIN_LENGTH_NAME = 3;
  public readonly MAX_LENGTH_NAME = 50;
  public readonly MIN_LENGTH_PASSWORD = 8;
  public readonly MAX_LENGTH_PASSWORD = 20;
  public readonly MAX_LENGTH_EMAIL = 50;

  columns: TableColumn[] = [
    { field: 'name',          header: 'Nombre',          sortable: true,  type: 'text' },
    { field: 'lastName',      header: 'Apellidos',       sortable: true,  type: 'text' },
    { field: 'email',         header: 'Email',           sortable: true,  type: 'text' },
    { field: 'phone',         header: 'Teléfono',        sortable: false, type: 'text' },
    { field: 'emailVerified', header: 'Email verificado', sortable: false, type: 'boolean' },
    { field: 'enabled',       header: 'Estado',          sortable: false, type: 'boolean' }
  ];

  globalFilterFields = ['name', 'lastName', 'email', 'phone'];

  form!: FormGroup;
  @ViewChild('toastRef') private readonly toastRef!: CustomToastComponent;

  constructor(
    private readonly fb: FormBuilder,
    private readonly adminUserService: AdminUserService,
    private readonly confirmationService: ConfirmationService
  ) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      name:          ['', [Validators.required, Validators.minLength(this.MIN_LENGTH_NAME), Validators.maxLength(this.MAX_LENGTH_NAME), Validators.pattern(ONLY_LETTERS)]],
      lastName:      ['', [Validators.required, Validators.minLength(this.MIN_LENGTH_NAME), Validators.maxLength(this.MAX_LENGTH_NAME), Validators.pattern(ONLY_LETTERS)]],
      email:         ['', [Validators.required, Validators.email, Validators.maxLength(this.MAX_LENGTH_EMAIL)]],
      password:      ['', [this.passwordValidator()]],
      phone:         ['', [Validators.pattern(PHONE_8_DIGITS)]],
      emailVerified: [false]
    });
  }

  loadStudents(page: number = 0, size: number = 20, search: string = '', sort?: string): void {
    this.isLoading.set(true);
    this.adminUserService.getByInstitution(this.institutionUuid, page, size, search, 'STUDENT', undefined, sort)
      .subscribe({
        next: res => {
          this.students = res.content;
          this.totalRecords = res.totalElements;
          this.isLoading.set(false);
        },
        error: () => {
          this.isLoading.set(false);
          this.toastRef.showError('No se pudieron cargar los estudiantes', 'Error');
        }
      });
  }

  onLazyLoad(event: any): void {
    this.lastLazyLoadEvent = event;
    const page = event.first / event.rows;
    const size = event.rows;
    const search = event.globalFilter || '';

    let sort: string | undefined;
    if (event.sortField) {
      const direction = event.sortOrder === 1 ? 'asc' : 'desc';
      sort = `${event.sortField},${direction}`;
    }

    this.loadStudents(page, size, search, sort);
  }

  openEditDialog(student: AdminUser): void {
    this.selectedStudent = student;
    this.showPassword = false;
    this.form.reset();
    this.form.patchValue({
      name: student.name,
      lastName: student.lastName,
      email: student.email,
      phone: student.phone ?? '',
      emailVerified: !!student.emailVerified
    });
    this.showDialog.set(true);
  }

  saveStudent(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || !this.selectedStudent) return;

    const value = this.form.value;
    const dto: UpdateUserDTO = {
      name: value.name,
      lastName: value.lastName,
      email: value.email,
      emailVerified: !!value.emailVerified
    };
    if (value.phone) dto.phone = value.phone;
    if (value.password) dto.password = value.password;

    this.isSaving.set(true);
    this.adminUserService.update(this.selectedStudent.uuid, dto)
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: updated => {
          this.students = this.students.map(s => s.uuid === updated.uuid ? updated : s);
          this.toastRef.showSuccess('Estudiante actualizado', 'Actualizado');
          this.showDialog.set(false);
        },
        error: err => this.toastRef.showError(err.error?.message ?? 'No se pudo actualizar el estudiante', 'Error')
      });
  }

  confirmToggle(student: AdminUser): void {
    const isEnabled = student.enabled;
    this.confirmationService.confirm({
      message: isEnabled
        ? `¿Deshabilitar al estudiante <strong>${student.name} ${student.lastName}</strong>?`
        : `¿Habilitar al estudiante <strong>${student.name} ${student.lastName}</strong>?`,
      header: isEnabled ? 'Confirmar deshabilitación' : 'Confirmar habilitación',
      icon: isEnabled ? 'fa-solid fa-user-slash' : 'fa-solid fa-user-check',
      acceptLabel: isEnabled ? 'Deshabilitar' : 'Habilitar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: isEnabled ? 'p-button-danger p-button-sm' : 'p-button-success p-button-sm',
      rejectButtonStyleClass: 'p-button-secondary p-button-sm',
      acceptIcon: isEnabled ? 'fa-solid fa-user-slash me-2' : 'fa-solid fa-user-check me-2',
      rejectIcon: 'fa-solid fa-xmark me-2',
      accept: () => {
        this.adminUserService.disable(student.uuid).subscribe({
          next: () => {
            const msg = isEnabled ? 'Estudiante deshabilitado' : 'Estudiante habilitado';
            this.toastRef.showSuccess(msg, 'Éxito');
            this.reloadStudents();
          },
          error: () => {
            const errMsg = isEnabled ? 'No se pudo deshabilitar el estudiante' : 'No se pudo habilitar el estudiante';
            this.toastRef.showError(errMsg, 'Error');
          }
        });
      }
    });
  }

  hasError(controlName: string, errorType: string) {
    const control = this.form.get(controlName);
    return control?.hasError(errorType) && control?.touched;
  }

  private reloadStudents(): void {
    if (this.lastLazyLoadEvent) {
      this.onLazyLoad(this.lastLazyLoadEvent);
    } else {
      this.loadStudents();
    }
  }

  private passwordValidator(): ValidatorFn {
    return (control: AbstractControl): PasswordValidationErrors | null => {
      const value = control.value as string;

      // Vacío = no se cambia la contraseña
      if (!value) return null;

      const errors: PasswordValidationErrors = {};

      const validations: Array<[keyof PasswordValidationErrors, boolean]> = [
        ['passwordLength', value.length < this.MIN_LENGTH_PASSWORD || value.length > this.MAX_LENGTH_PASSWORD],
        ['missingLowercase', !/[a-z]/.test(value)],
        ['missingUppercase', !/[A-Z]/.test(value)],
        ['missingNumber',    !/\d/.test(value)],
        ['missingSpecialChar', !/[!@#$%^&*()_+]/.test(value)],
      ];

      for (const [key, failed] of validations) {
        if (failed) errors[key] = true;
      }

      return Object.keys(errors).length > 0 ? errors : null;
    };
  }
}
