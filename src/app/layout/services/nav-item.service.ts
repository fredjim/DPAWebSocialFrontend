import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { HttpClient } from '@angular/common/http';
import { finalize, forkJoin, map, Observable, shareReplay, switchMap } from 'rxjs';
import { NavItem } from '../../shared/models/nav-item';
import { UserStateService } from '../../core/services/user-state.service';

@Injectable({
  providedIn: 'root'
})
export class NavItemService {

  private readonly ROOT_URL = `${environment.BACK_END_HOST_DEV}`;
  private readonly navItemUrl: string = 'navitems';

  // Lista de menus compartida: header, menu, page-container y article-container la piden
  // al mismo tiempo; con esta cache se hace una sola peticion GET.
  private navItemsCache$?: Observable<NavItem[]>;

  constructor(
    private readonly http: HttpClient
  ) {
    // Los menus pueden depender del usuario: al iniciar o cerrar sesion se descarta la cache
    inject(UserStateService).currentUser$.subscribe(() => this.invalidateCache());
  }

  // NavItem
  // GET nav items (compartido y cacheado; cada suscriptor recibe su propia copia)
  getAllNavItems(): Observable<NavItem[]> {
    // shareReplay(1) reintenta en la siguiente suscripcion si la peticion falla
    this.navItemsCache$ ??= this.fetchNavItems().pipe(shareReplay(1));
    return this.navItemsCache$.pipe(map(items => structuredClone(items)));
  }

  getNavItemById(uuid: string): Observable<NavItem> {
    return this.http.get<NavItem>(`${this.ROOT_URL}/${this.navItemUrl}/${uuid}`);
  }

  // PUT nav item
  updateNavItem(updatedNavItem: NavItem): Observable<NavItem[]> {
    return this.http.put<NavItem>(`${this.ROOT_URL}/${this.navItemUrl}/${updatedNavItem.uuid}`, updatedNavItem).pipe(
      switchMap(updatedItem => {
        // Lista fresca (sin cache) para recalcular el orden
        return this.fetchNavItems().pipe(
          switchMap(allItems => {
            const itemsToUpdate = this.calculateNewOrder(allItems, updatedItem.uuid, updatedItem.orderIndex);
            return this.bulkUpdateNavItems(itemsToUpdate);
          })
        );
      }),
      finalize(() => this.invalidateCache())
    );
  }
  
  // POST nav item
  createNavItem(newNavItem: Omit<NavItem, 'uuid' | 'user_id' | 'createdDate' | 'lastModifiedDate'>): Observable<NavItem[]> {
    return this.http.post<NavItem>(`${this.ROOT_URL}/${this.navItemUrl}`, newNavItem).pipe(
      switchMap(createdItem => {
        // Lista fresca (sin cache) para recalcular el orden
        return this.fetchNavItems().pipe(
          switchMap(allItems => {
            const itemsToUpdate = this.calculateNewOrder(allItems, createdItem.uuid, createdItem.orderIndex);
            return this.bulkUpdateNavItems(itemsToUpdate);
          })
        );
      }),
      finalize(() => this.invalidateCache())
    );
  }

  // Peticion real de la lista (sin cache)
  private fetchNavItems(): Observable<NavItem[]> {
    return this.http.get<NavItem[]>(`${this.ROOT_URL}/${this.navItemUrl}`);
  }

  private invalidateCache(): void {
    this.navItemsCache$ = undefined;
  }

  // Actualizar múltiples items
  private bulkUpdateNavItems(items: NavItem[]): Observable<NavItem[]> {
    const updateRequests = items.map(item =>
      this.http.put<NavItem>(`${this.ROOT_URL}/${this.navItemUrl}/${item.uuid}`, item)
    );

    return forkJoin(updateRequests);
  }

  // Calcular nuevo orden de menu items
  private calculateNewOrder(items: NavItem[], modifiedItemUuid: string, newOrderIndex: number): NavItem[] {
    // Remover el item modificado de la lista
    const itemsWithoutModified = items.filter(item => item.uuid !== modifiedItemUuid);

    // Crear nuevo array con el orden correcto
    const reorderedItems: NavItem[] = [];

    // Insertar items antes de la nueva posición
    for (let i = 0; i < newOrderIndex - 1; i++) {
      if (itemsWithoutModified[i]) {
        reorderedItems.push({ ...itemsWithoutModified[i], orderIndex: i + 1 });
      }
    }

    // Insertar el item modificado en su nueva posición
    const modifiedItem = items.find(item => item.uuid === modifiedItemUuid)!;
    reorderedItems.push({ ...modifiedItem, orderIndex: newOrderIndex });

    // Insertar el resto de items después de la nueva posición
    for (let i = newOrderIndex - 1; i < itemsWithoutModified.length; i++) {
      if (itemsWithoutModified[i]) {
        reorderedItems.push({ ...itemsWithoutModified[i], orderIndex: i + 2 });
      }
    }

    return reorderedItems;
  }

  // DELETE nav item
  deleteNavItem(uuid: string): Observable<void> {
    return this.http.delete<void>(`${this.ROOT_URL}/${this.navItemUrl}/${uuid}`).pipe(
      finalize(() => this.invalidateCache())
    );
  }

}
