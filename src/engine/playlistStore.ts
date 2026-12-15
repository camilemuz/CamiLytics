import { TacticalPlaylist } from '../types/events';

const STORAGE_KEY = 'camilytics_tactical_playlists_v1';

export function loadPlaylists(): TacticalPlaylist[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePlaylists(playlists: TacticalPlaylist[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(playlists));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
