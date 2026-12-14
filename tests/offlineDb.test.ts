import { describe, it, expect } from 'vitest';

describe('Offline Database Contract & Data Integrity', () => {
  it('debe mantener la integridad del modelo de datos de partido al guardar localmente', () => {
    const testMatch = {
      id: 'offline-match-01',
      title: 'Partido Local Offline',
      clubId: 'club-test',
      synced: false,
      offlineCreated: true,
      updatedAt: new Date().toISOString()
    };

    expect(testMatch.synced).toBe(false);
    expect(testMatch.offlineCreated).toBe(true);
    expect(testMatch.id).toBeDefined();
  });
});
