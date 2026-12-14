import { MatchMetadata, PlayerStats } from '../types/match';
import { MatchEvent } from '../types/events';
import { TelestratorElement } from '../types/telestrator';

export interface ClubRecord {
  id: string;
  name: string;
  country: string;
  category: string; // ej. 'Primera División', 'Sub-20', 'Academia'
  updatedAt: string;
  synced: boolean;
}

export interface MatchRecord extends MatchMetadata {
  clubId: string;
  synced: boolean;
  offlineCreated: boolean;
  updatedAt: string;
}

export interface SyncQueueItem {
  id: string;
  entityType: 'match' | 'event' | 'telestrator' | 'player' | 'club';
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  payload: MatchRecord | ClubRecord | PlayerStats | MatchEvent | TelestratorElement;
  timestamp: number;
  retries: number;
}

/**
 * Base de Datos Local Híbrida (Offline-First) utilizando IndexedDB nativo del navegador.
 * Permite trabajar al 100% en el campo de fútbol sin internet y sincronizar con la nube cuando haya conexión.
 */
class OfflineDatabase {
  private dbName = 'CamiLyticsOfflineDB';
  private dbVersion = 1;
  private db: IDBDatabase | null = null;

  public async init(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Tabla de Clubes
        if (!db.objectStoreNames.contains('clubs')) {
          db.createObjectStore('clubs', { keyPath: 'id' });
        }

        // Tabla de Partidos
        if (!db.objectStoreNames.contains('matches')) {
          db.createObjectStore('matches', { keyPath: 'id' });
        }

        // Tabla de Jugadores
        if (!db.objectStoreNames.contains('players')) {
          db.createObjectStore('players', { keyPath: 'id' });
        }

        // Tabla de Cola de Sincronización en la Nube
        if (!db.objectStoreNames.contains('sync_queue')) {
          db.createObjectStore('sync_queue', { keyPath: 'id' });
        }
      };

      request.onsuccess = (event) => {
        this.db = (event.target as IDBOpenDBRequest).result;
        resolve();
      };

      request.onerror = (event) => {
        reject((event.target as IDBOpenDBRequest).error);
      };
    });
  }

  public async saveMatch(match: MatchMetadata, clubId: string = 'default-club'): Promise<void> {
    if (!this.db) await this.init();

    const record: MatchRecord = {
      ...match,
      clubId,
      synced: false,
      offlineCreated: true,
      updatedAt: new Date().toISOString()
    };

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(['matches', 'sync_queue'], 'readwrite');
      const matchStore = tx.objectStore('matches');
      const queueStore = tx.objectStore('sync_queue');

      matchStore.put(record);

      // Añadir a la cola de sincronización con la nube
      const queueItem: SyncQueueItem = {
        id: `sync-match-${record.id}-${Date.now()}`,
        entityType: 'match',
        action: 'UPDATE',
        payload: record,
        timestamp: Date.now(),
        retries: 0
      };
      queueStore.put(queueItem);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async getMatch(id: string): Promise<MatchRecord | null> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction('matches', 'readonly');
      const store = tx.objectStore('matches');
      const request = store.get(id);

      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  public async getAllMatches(): Promise<MatchRecord[]> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction('matches', 'readonly');
      const store = tx.objectStore('matches');
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  }

  public async getPendingSyncCount(): Promise<number> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction('sync_queue', 'readonly');
      const store = tx.objectStore('sync_queue');
      const request = store.count();

      request.onsuccess = () => resolve(request.result || 0);
      request.onerror = () => reject(request.error);
    });
  }

  public async clearSyncQueue(): Promise<void> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction('sync_queue', 'readwrite');
      const store = tx.objectStore('sync_queue');
      store.clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  public async saveClub(club: ClubRecord): Promise<void> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(['clubs', 'sync_queue'], 'readwrite');
      const store = tx.objectStore('clubs');
      const queueStore = tx.objectStore('sync_queue');

      store.put(club);

      const queueItem: SyncQueueItem = {
        id: `sync-club-${club.id}-${Date.now()}`,
        entityType: 'club',
        action: 'UPDATE',
        payload: club,
        timestamp: Date.now(),
        retries: 0
      };
      queueStore.put(queueItem);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async getClub(id: string): Promise<ClubRecord | null> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction('clubs', 'readonly');
      const store = tx.objectStore('clubs');
      const request = store.get(id);

      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  public async getAllClubs(): Promise<ClubRecord[]> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction('clubs', 'readonly');
      const store = tx.objectStore('clubs');
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  }

  public async savePlayer(player: PlayerStats & { synced: boolean; updatedAt: string }): Promise<void> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(['players', 'sync_queue'], 'readwrite');
      const store = tx.objectStore('players');
      const queueStore = tx.objectStore('sync_queue');

      store.put(player);

      const queueItem: SyncQueueItem = {
        id: `sync-player-${player.id}-${Date.now()}`,
        entityType: 'player',
        action: 'UPDATE',
        payload: player,
        timestamp: Date.now(),
        retries: 0
      };
      queueStore.put(queueItem);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async getPlayer(id: string): Promise<(PlayerStats & { synced: boolean; updatedAt: string }) | null> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction('players', 'readonly');
      const store = tx.objectStore('players');
      const request = store.get(id);

      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  public async getAllPlayers(): Promise<(PlayerStats & { synced: boolean; updatedAt: string })[]> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction('players', 'readonly');
      const store = tx.objectStore('players');
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  }

  public async getPlayersByTeam(teamId: string): Promise<(PlayerStats & { synced: boolean; updatedAt: string })[]> {
    const allPlayers = await this.getAllPlayers();
    return allPlayers.filter(p => p.team === teamId);
  }

  public async getSyncQueue(): Promise<SyncQueueItem[]> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction('sync_queue', 'readonly');
      const store = tx.objectStore('sync_queue');
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  }

  public async removeSyncItem(id: string): Promise<void> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction('sync_queue', 'readwrite');
      const store = tx.objectStore('sync_queue');
      const request = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }
}

export const offlineDb = new OfflineDatabase();
