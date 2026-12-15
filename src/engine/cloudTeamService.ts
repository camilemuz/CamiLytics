import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { MatchEvent, PitchZone, TacticalPlaylist } from '../types/events';
import { MatchMetadata } from '../types/match';

export type MemberRole = 'owner' | 'coach' | 'player';
export type MemberPosition = 'GK' | 'DEF' | 'MID' | 'FWD' | 'STAFF';

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoUrl?: string;
  preferredRole: 'coach' | 'player';
  activeTeamId?: string;
}

export interface CloudTeam {
  id: string;
  name: string;
  clubCategory?: string;
  primaryColor: string;
  secondaryColor?: string;
  ownerId: string;
  inviteCode: string;
}

export interface CloudTeamMember {
  uid: string;
  teamId: string;
  displayName: string;
  role: MemberRole;
  jerseyNumber: number;
  position: MemberPosition;
}

export interface CompactCloudClip {
  id: string;
  type: MatchEvent['type'];
  title: string;
  description: string;
  timestamp: number;
  clipStart: number;
  clipEnd: number;
  team: 'home' | 'away';
  zone: PitchZone;
  severity: MatchEvent['severity'];
  aiConfidence: number;
  primaryPlayerId: string;
  primaryPlayerName?: string;
  primaryPlayerNumber?: number;
  coachTip?: string;
  freezeFrameAt?: number;
  telestratorDrawings?: MatchEvent['telestratorDrawings'];
}

export interface CloudMatchDoc {
  id: string;
  teamId: string;
  ownerId: string;
  title: string;
  competition?: string;
  date: string;
  durationSeconds: number;
  homeTeamName: string;
  awayTeamName: string;
  homeColor?: string;
  awayColor?: string;
  homeScore?: number;
  awayScore?: number;
  videoExternalUrl?: string;
  clipsCount: number;
  z1Count: number;
  z2Count: number;
  z3Count: number;
  clips: CompactCloudClip[];
}

export interface CloudPlaylistDoc {
  id: string;
  teamId: string;
  matchId: string;
  authorId: string;
  name: string;
  description?: string;
  clipIds: string[];
}

function clampStr(val: string | undefined, max: number, fallback = ''): string {
  const s = (val ?? fallback).trim();
  return s.length > max ? s.slice(0, max) : s;
}

function sanitizeId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
  return clean || `id-${Date.now()}`;
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function ensureUserProfile(user: User): Promise<CloudUserProfile> {
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: data.uid,
        displayName: data.displayName,
        email: data.email,
        photoUrl: data.photoUrl,
        preferredRole: data.preferredRole || 'coach',
        activeTeamId: data.activeTeamId || '',
      };
    }

    const displayName = clampStr(user.displayName || user.email?.split('@')[0], 80, 'Entrenador');
    const email = clampStr(user.email || '', 160, 'usuario@camilytics.app');
    const photoUrl = clampStr(user.photoURL || '', 500);

    const payload: Record<string, unknown> = {
      uid: user.uid,
      displayName,
      email,
      preferredRole: 'coach',
      activeTeamId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (photoUrl) payload.photoUrl = photoUrl;

    await setDoc(ref, payload);
    return {
      uid: user.uid,
      displayName,
      email,
      photoUrl: photoUrl || undefined,
      preferredRole: 'coach',
      activeTeamId: '',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function createTeamWorkspace(
  user: User,
  params: { name: string; clubCategory: string; primaryColor: string }
): Promise<CloudTeam> {
  const teamId = sanitizeId(`team-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const inviteCode = generateInviteCode();
  const teamName = clampStr(params.name, 80, 'Mi Equipo');
  const clubCategory = clampStr(params.clubCategory, 60, 'Primera / Academia');
  const primaryColor = /^#[0-9a-fA-F]{6}$/.test(params.primaryColor)
    ? params.primaryColor
    : '#00F5D4';

  const batch = writeBatch(db);
  const teamRef = doc(db, 'teams', teamId);
  const memberRef = doc(db, 'teams', teamId, 'members', user.uid);
  const codeRef = doc(db, 'inviteCodes', inviteCode);
  const userRef = doc(db, 'users', user.uid);

  batch.set(teamRef, {
    id: teamId,
    name: teamName,
    clubCategory,
    primaryColor,
    secondaryColor: '#0F172A',
    ownerId: user.uid,
    inviteCode,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(memberRef, {
    uid: user.uid,
    teamId,
    displayName: clampStr(user.displayName || user.email?.split('@')[0], 80, 'DT Principal'),
    role: 'owner',
    jerseyNumber: 0,
    position: 'STAFF',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(codeRef, {
    code: inviteCode,
    teamId,
    teamName,
    ownerId: user.uid,
    createdAt: serverTimestamp(),
  });

  batch.update(userRef, {
    activeTeamId: teamId,
    preferredRole: 'coach',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      id: teamId,
      name: teamName,
      clubCategory,
      primaryColor,
      secondaryColor: '#0F172A',
      ownerId: user.uid,
      inviteCode,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `teams/${teamId}`);
  }
}

export async function joinTeamByInviteCode(
  user: User,
  rawCode: string,
  jerseyNumber: number,
  position: MemberPosition
): Promise<CloudTeam> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 6 || code.length > 12) {
    throw new Error('Ingresa un código de invitación válido (6 caracteres).');
  }

  const codePath = `inviteCodes/${code}`;
  let teamId = '';
  try {
    const codeSnap = await getDoc(doc(db, 'inviteCodes', code));
    if (!codeSnap.exists()) {
      throw new Error('Código de invitación no encontrado. Verifica con tu entrenador.');
    }
    teamId = String(codeSnap.data().teamId || '');
  } catch (err) {
    if (err instanceof Error && err.message.includes('Código de invitación')) throw err;
    handleFirestoreError(err, OperationType.GET, codePath);
  }

  const memberPath = `teams/${teamId}/members/${user.uid}`;
  try {
    const memberRef = doc(db, 'teams', teamId, 'members', user.uid);
    const existingMember = await getDoc(memberRef);

    if (!existingMember.exists()) {
      await setDoc(memberRef, {
        uid: user.uid,
        teamId,
        displayName: clampStr(user.displayName || user.email?.split('@')[0], 80, 'Jugador'),
        role: 'player',
        jerseyNumber: Math.max(0, Math.min(99, Math.round(jerseyNumber || 0))),
        position,
        inviteCodeUsed: code,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await updateDoc(doc(db, 'users', user.uid), {
      activeTeamId: teamId,
      preferredRole: 'player',
      updatedAt: serverTimestamp(),
    });

    const teamSnap = await getDoc(doc(db, 'teams', teamId));
    if (!teamSnap.exists()) {
      throw new Error('El equipo asociado ya no existe.');
    }
    const td = teamSnap.data();
    return {
      id: td.id,
      name: td.name,
      clubCategory: td.clubCategory,
      primaryColor: td.primaryColor,
      secondaryColor: td.secondaryColor,
      ownerId: td.ownerId,
      inviteCode: td.inviteCode,
    };
  } catch (err) {
    if (err instanceof Error && err.message.includes('El equipo asociado')) throw err;
    handleFirestoreError(err, OperationType.CREATE, memberPath);
  }
}

export async function loadTeamDetails(
  teamId: string,
  uid: string
): Promise<{
  team: CloudTeam | null;
  myMember: CloudTeamMember | null;
  members: CloudTeamMember[];
  matches: CloudMatchDoc[];
  playlists: CloudPlaylistDoc[];
}> {
  if (!teamId) {
    return { team: null, myMember: null, members: [], matches: [], playlists: [] };
  }

  try {
    const teamSnap = await getDoc(doc(db, 'teams', teamId));
    if (!teamSnap.exists()) {
      return { team: null, myMember: null, members: [], matches: [], playlists: [] };
    }
    const td = teamSnap.data();
    const team: CloudTeam = {
      id: td.id,
      name: td.name,
      clubCategory: td.clubCategory,
      primaryColor: td.primaryColor,
      secondaryColor: td.secondaryColor,
      ownerId: td.ownerId,
      inviteCode: td.inviteCode,
    };

    const [membersSnap, matchesSnap, playlistsSnap] = await Promise.all([
      getDocs(query(collection(db, 'teams', teamId, 'members'), limit(50))),
      getDocs(
        query(collection(db, 'teams', teamId, 'matches'), orderBy('updatedAt', 'desc'), limit(30))
      ),
      getDocs(
        query(collection(db, 'teams', teamId, 'playlists'), orderBy('updatedAt', 'desc'), limit(30))
      ),
    ]);

    const members: CloudTeamMember[] = membersSnap.docs.map((d) => {
      const m = d.data();
      return {
        uid: m.uid,
        teamId: m.teamId,
        displayName: m.displayName,
        role: m.role as MemberRole,
        jerseyNumber: Number(m.jerseyNumber || 0),
        position: (m.position || 'MID') as MemberPosition,
      };
    });

    const myMember = members.find((m) => m.uid === uid) || null;

    const matches: CloudMatchDoc[] = matchesSnap.docs.map((d) => {
      const m = d.data();
      return {
        id: m.id,
        teamId: m.teamId,
        ownerId: m.ownerId,
        title: m.title,
        competition: m.competition,
        date: m.date,
        durationSeconds: Number(m.durationSeconds || 0),
        homeTeamName: m.homeTeamName,
        awayTeamName: m.awayTeamName,
        homeColor: m.homeColor,
        awayColor: m.awayColor,
        homeScore: m.homeScore,
        awayScore: m.awayScore,
        videoExternalUrl: m.videoExternalUrl,
        clipsCount: Number(m.clipsCount || 0),
        z1Count: Number(m.z1Count || 0),
        z2Count: Number(m.z2Count || 0),
        z3Count: Number(m.z3Count || 0),
        clips: Array.isArray(m.clips) ? m.clips : [],
      };
    });

    const playlists: CloudPlaylistDoc[] = playlistsSnap.docs.map((d) => {
      const p = d.data();
      return {
        id: p.id,
        teamId: p.teamId,
        matchId: p.matchId,
        authorId: p.authorId,
        name: p.name,
        description: p.description,
        clipIds: Array.isArray(p.clipIds) ? p.clipIds : [],
      };
    });

    return { team, myMember, members, matches, playlists };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `teams/${teamId}`);
  }
}

export async function updateMemberRole(
  teamId: string,
  memberUid: string,
  role: 'coach' | 'player'
): Promise<void> {
  const path = `teams/${teamId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'teams', teamId, 'members', memberUid), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateMemberDetails(
  teamId: string,
  memberUid: string,
  updates: {
    role?: 'coach' | 'player';
    jerseyNumber?: number;
    position?: MemberPosition;
    displayName?: string;
  }
): Promise<void> {
  const path = `teams/${teamId}/members/${memberUid}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.role) payload.role = updates.role;
  if (typeof updates.jerseyNumber === 'number') {
    payload.jerseyNumber = Math.max(0, Math.min(99, Math.round(updates.jerseyNumber)));
  }
  if (updates.position) payload.position = updates.position;
  if (updates.displayName && updates.displayName.trim()) {
    payload.displayName = clampStr(updates.displayName, 80, 'Jugador');
  }

  try {
    await updateDoc(doc(db, 'teams', teamId, 'members', memberUid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeTeamMember(teamId: string, memberUid: string): Promise<void> {
  const path = `teams/${teamId}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'teams', teamId, 'members', memberUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncMatchToCloud(
  teamId: string,
  user: User,
  match: MatchMetadata,
  videoExternalUrl?: string
): Promise<CloudMatchDoc> {
  const matchId = sanitizeId(match.id === 'demo-match-01' ? `match-${Date.now()}` : match.id);
  const path = `teams/${teamId}/matches/${matchId}`;

  const activeEvents = match.events.filter((e) => e.feedbackStatus !== 'rejected');
  const z1Count = activeEvents.filter((e) => e.zone === 'ZONA_1').length;
  const z2Count = activeEvents.filter((e) => e.zone === 'ZONA_2').length;
  const z3Count = activeEvents.filter((e) => e.zone === 'ZONA_3').length;

  // Compact clips without heavy base64 thumbnails (Firestore 1MB limit & quota efficiency)
  const compactClips: CompactCloudClip[] = activeEvents.slice(0, 80).map((e) => {
    const item: CompactCloudClip = {
      id: sanitizeId(e.id),
      type: e.type,
      title: clampStr(e.title, 120, 'Acción'),
      description: clampStr(e.description, 240, ''),
      timestamp: Math.max(0, Math.round(e.timestamp * 10) / 10),
      clipStart: Math.max(0, Math.round(e.clipStart * 10) / 10),
      clipEnd: Math.max(0, Math.round(e.clipEnd * 10) / 10),
      team: e.team,
      zone: e.zone || 'ZONA_2',
      severity: e.severity,
      aiConfidence: Math.max(0, Math.min(1, Number(e.aiConfidence || 0.8))),
      primaryPlayerId: clampStr(e.primaryPlayerId, 60, ''),
    };
    if (e.primaryPlayerName) item.primaryPlayerName = clampStr(e.primaryPlayerName, 80);
    if (typeof e.primaryPlayerNumber === 'number') item.primaryPlayerNumber = e.primaryPlayerNumber;
    if (e.coachTip) item.coachTip = clampStr(e.coachTip, 200);
    if (typeof e.freezeFrameAt === 'number') item.freezeFrameAt = e.freezeFrameAt;
    if (e.telestratorDrawings && e.telestratorDrawings.length > 0) {
      item.telestratorDrawings = e.telestratorDrawings.slice(0, 12);
    }
    return item;
  });

  const docRef = doc(db, 'teams', teamId, 'matches', matchId);
  try {
    const existingSnap = await getDoc(docRef);
    const baseData: Record<string, unknown> = {
      id: matchId,
      teamId,
      ownerId: existingSnap.exists() ? existingSnap.data().ownerId : user.uid,
      title: clampStr(match.title, 140, 'Partido CamiLytics'),
      competition: clampStr(match.competition, 80, 'Torneo'),
      date: clampStr(match.date || new Date().toISOString().slice(0, 10), 20),
      durationSeconds: Math.max(0, Math.min(20000, Math.round(match.durationSeconds || 0))),
      homeTeamName: clampStr(match.homeTeam.name, 80, 'Local'),
      awayTeamName: clampStr(match.awayTeam.name, 80, 'Rival'),
      homeColor: clampStr(match.homeTeam.primaryColor, 16, '#00F5D4'),
      awayColor: clampStr(match.awayTeam.primaryColor, 16, '#FF4B4B'),
      homeScore: Math.max(0, Math.min(99, Math.round(match.homeTeam.score || 0))),
      awayScore: Math.max(0, Math.min(99, Math.round(match.awayTeam.score || 0))),
      clipsCount: activeEvents.length,
      z1Count,
      z2Count,
      z3Count,
      clips: compactClips,
      updatedAt: serverTimestamp(),
    };

    if (videoExternalUrl && videoExternalUrl.trim()) {
      baseData.videoExternalUrl = clampStr(videoExternalUrl, 600);
    }

    if (existingSnap.exists()) {
      const { id: _id, teamId: _t, ownerId: _o, ...updateFields } = baseData;
      await updateDoc(docRef, updateFields);
    } else {
      await setDoc(docRef, {
        ...baseData,
        createdAt: serverTimestamp(),
      });
    }

    return {
      id: matchId,
      teamId,
      ownerId: String(baseData.ownerId),
      title: String(baseData.title),
      competition: String(baseData.competition),
      date: String(baseData.date),
      durationSeconds: Number(baseData.durationSeconds),
      homeTeamName: String(baseData.homeTeamName),
      awayTeamName: String(baseData.awayTeamName),
      homeColor: String(baseData.homeColor),
      awayColor: String(baseData.awayColor),
      homeScore: Number(baseData.homeScore),
      awayScore: Number(baseData.awayScore),
      videoExternalUrl: videoExternalUrl?.trim() || undefined,
      clipsCount: activeEvents.length,
      z1Count,
      z2Count,
      z3Count,
      clips: compactClips,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncPlaylistToCloud(
  teamId: string,
  user: User,
  playlist: TacticalPlaylist
): Promise<CloudPlaylistDoc> {
  const plId = sanitizeId(playlist.id);
  const path = `teams/${teamId}/playlists/${plId}`;
  const docRef = doc(db, 'teams', teamId, 'playlists', plId);
  const cleanClipIds = playlist.clipIds.slice(0, 50).map((c) => sanitizeId(c));

  try {
    const snap = await getDoc(docRef);
    const payload = {
      id: plId,
      teamId,
      matchId: sanitizeId(playlist.matchId || 'match-general'),
      authorId: snap.exists() ? snap.data().authorId : user.uid,
      name: clampStr(playlist.name, 100, 'Charla Técnica'),
      description: clampStr(playlist.description, 300, ''),
      clipIds: cleanClipIds,
      updatedAt: serverTimestamp(),
    };

    if (snap.exists()) {
      await updateDoc(docRef, {
        name: payload.name,
        description: payload.description,
        clipIds: payload.clipIds,
        matchId: payload.matchId,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }

    return {
      id: plId,
      teamId,
      matchId: payload.matchId,
      authorId: payload.authorId,
      name: payload.name,
      description: payload.description,
      clipIds: cleanClipIds,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCloudMatch(teamId: string, matchId: string): Promise<void> {
  const path = `teams/${teamId}/matches/${matchId}`;
  try {
    await deleteDoc(doc(db, 'teams', teamId, 'matches', matchId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function leaveActiveTeam(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      activeTeamId: '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
