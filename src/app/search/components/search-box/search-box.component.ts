import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormControl } from '@angular/forms';
import { SEARCH_MAX_LENGTH, SEARCH_MAX_WORDS, SEARCH_MIN_LENGTH } from '../../models/search.models';

@Component({
  selector: 'app-search-box',
  templateUrl: './search-box.component.html',
  styleUrl: './search-box.component.scss'
})
export class SearchBoxComponent {
  readonly minLength = SEARCH_MIN_LENGTH;
  readonly maxLength = SEARCH_MAX_LENGTH;

  readonly control = new FormControl('', { nonNullable: true });

  /** true mientras se espera la respuesta: bloquea el envío (evita dobles peticiones). */
  @Input() loading = false;
  /** true si hay una búsqueda activa: el botón limpiar sigue visible aunque el campo esté vacío. */
  @Input() active = false;

  /**
   * Para restaurar el texto desde la URL. Se recibe un objeto nuevo cada vez (no un string) para que
   * restaurar el mismo texto dos veces seguidas también actualice el campo.
   */
  @Input() set restore(value: { text: string } | null) {
    if (value) {
      this.control.setValue(value.text, { emitEvent: false });
      this.control.markAsPristine();
    }
  }

  /** Se emite al pulsar "Buscar" o Enter, con el término ya limpio (trim y espacios colapsados). */
  @Output() submitted = new EventEmitter<string>();
  /** Se emite al pulsar el botón de limpiar. */
  @Output() cleared = new EventEmitter<void>();

  get term(): string {
    return this.control.value.trim().replace(/\s+/g, ' ');
  }

  /** Ayuda mientras el término todavía no es válido (solo tras empezar a escribir). */
  get hint(): string | null {
    const term = this.term;
    if (!term || !this.control.dirty) return null;
    if (term.length < this.minLength) return `Escribe al menos ${this.minLength} caracteres`;
    if (term.split(' ').length > SEARCH_MAX_WORDS) return `Máximo ${SEARCH_MAX_WORDS} palabras`;
    return null;
  }

  get isValid(): boolean {
    const term = this.term;
    return term.length >= this.minLength
      && term.length <= this.maxLength
      && term.split(' ').length <= SEARCH_MAX_WORDS;
  }

  get canSubmit(): boolean {
    return this.isValid && !this.loading;
  }

  get showClear(): boolean {
    return this.control.value.length > 0 || this.active;
  }

  submit(): void {
    if (!this.canSubmit) return;
    this.submitted.emit(this.term);
  }

  clear(): void {
    this.control.setValue('');
    this.control.markAsPristine();
    this.cleared.emit();
  }
}
