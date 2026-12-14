import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SyncManager } from '../src/db/syncManager';

vi.mock('../src/db/offlineDb', () => ({
  offlineDb: {
    getPendingSyncCount: vi.fn().mockResolvedValue(5),
    clearSyncQueue: vi.fn().mockResolvedValue(undefined)
  }
}));

describe('SyncManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (global as any).window = {
      addEventListener: vi.fn()
    };
    (global as any).navigator = {
      onLine: true
    };
    SyncManager.init();
  });

  it('Initial status detection', () => {
    let currentStatus = '';
    SyncManager.subscribe((status) => {
      currentStatus = status;
    });
    expect(currentStatus).toBe('online');
  });

  it('Subscribe/unsubscribe functionality', () => {
    const callback = vi.fn();
    const unsubscribe = SyncManager.subscribe(callback);
    expect(callback).toHaveBeenCalled();
    
    unsubscribe();
    SyncManager.triggerSync();
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('Status transitions', async () => {
    let currentStatus = '';
    SyncManager.subscribe((status) => {
      currentStatus = status;
    });
    
    const syncPromise = SyncManager.triggerSync();
    expect(currentStatus).toBe('syncing');
    
    await syncPromise;
    expect(currentStatus).toBe('online');
  });
});
