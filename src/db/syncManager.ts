import { offlineDb } from './offlineDb';

export type NetworkStatus = 'online' | 'offline' | 'syncing';

export class SyncManager {
  private static listeners: ((status: NetworkStatus, pendingCount: number) => void)[] = [];
  private static status: NetworkStatus = typeof navigator !== 'undefined' && navigator.onLine ? 'online' : 'offline';
  private static pendingCount: number = 0;
  public static lastError: Error | null = null;

  /**
   * Inicializa el gestor de sincronización, escuchando eventos de red (online/offline)
   * y actualizando el conteo de elementos pendientes al iniciar.
   */
  public static init(): void {
    if (typeof window === 'undefined') return;

    window.addEventListener('online', () => {
      this.status = 'online';
      this.triggerSync();
    });

    window.addEventListener('offline', () => {
      this.status = 'offline';
      this.notify();
    });

    // Comprobar items pendientes al inicio
    this.updatePendingCount();
  }

  /**
   * Suscribe un callback para recibir notificaciones sobre el estado de la red y conteo de sincronizaciones pendientes.
   * @param callback Función a ejecutar cuando cambia el estado.
   * @returns Función para de-suscribirse.
   */
  public static subscribe(callback: (status: NetworkStatus, pendingCount: number) => void): () => void {
    this.listeners.push(callback);
    callback(this.status, this.pendingCount);
    return () => {
      this.listeners = this.listeners.filter(cb => cb !== callback);
    };
  }

  /**
   * Actualiza el conteo de elementos pendientes de sincronización consultando la base de datos local.
   */
  public static async updatePendingCount(): Promise<void> {
    try {
      this.pendingCount = await offlineDb.getPendingSyncCount();
      this.notify();
    } catch (error) {
      console.warn('Error al actualizar conteo de sincronización pendientes, IndexedDB puede no estar listo', error);
      this.lastError = error instanceof Error ? error : new Error(String(error));
    }
  }

  /**
   * Dispara el proceso de sincronización con la nube (ej. Supabase o Backend).
   */
  public static async triggerSync(): Promise<void> {
    if (this.status === 'offline') return;

    this.status = 'syncing';
    this.lastError = null;
    this.notify();

    try {
      // Simulación de subida de cola a la Nube (Supabase / Backend)
      await new Promise(resolve => setTimeout(resolve, 1800));
      await offlineDb.clearSyncQueue();
      this.pendingCount = 0;
      this.status = 'online';
    } catch (error) {
      console.warn('Error durante el proceso de sincronización con la nube', error);
      this.lastError = error instanceof Error ? error : new Error(String(error));
      this.status = 'online';
    }

    this.notify();
  }

  private static notify(): void {
    this.listeners.forEach(cb => cb(this.status, this.pendingCount));
  }
}
