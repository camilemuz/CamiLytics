import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Cloud,
  CloudUpload,
  Users,
  Shield,
  LogIn,
  LogOut,
  X,
  Copy,
  Check,
  Plus,
  KeyRound,
  FolderOpen,
  Trash2,
  ListVideo,
  Loader2,
  AlertCircle,
  ExternalLink,
  RefreshCw,
  Mail,
  Send,
  Film,
  Download,
  Play,
  Pencil,
  Save,
  UserMinus,
  Upload,
  Sparkles,
  Shirt,
  MessageCircle,
} from 'lucide-react';
import { signInWithGoogle, signOutAccount } from '../../firebase';
import {
  CloudMatchDoc,
  CloudPlaylistDoc,
  CloudTeam,
  CloudTeamMember,
  CloudUserProfile,
  MemberPosition,
  createTeamWorkspace,
  deleteCloudMatch,
  joinTeamByInviteCode,
  leaveActiveTeam,
  loadTeamDetails,
  removeTeamMember,
  syncMatchToCloud,
  syncPlaylistToCloud,
  updateMemberDetails,
} from '../../engine/cloudTeamService';
import { exportClipsAsVideo } from '../../engine/clipVideoExporter';
import { MatchMetadata } from '../../types/match';
import { MatchEvent, PITCH_ZONES_CATALOG, TacticalPlaylist, getActionLabel } from '../../types/events';

export interface IncomingMagicInvite {
  code: string;
  jersey?: number;
  position?: MemberPosition;
  playerName?: string;
  intendedRole?: 'player' | 'coach';
}

interface SentInviteRecord {
  id: string;
  email: string;
  playerName: string;
  jerseyNumber: number;
  position: MemberPosition;
  intendedRole: 'player' | 'coach';
  createdAt: string;
  magicLink: string;
}

interface TeamCloudModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  authReady: boolean;
  userProfile: CloudUserProfile | null;
  activeTeam: CloudTeam | null;
  onTeamChanged: (team: CloudTeam | null) => void;
  currentMatch: MatchMetadata;
  localPlaylists: TacticalPlaylist[];
  onOpenCloudMatch: (cloudMatch: CloudMatchDoc) => void;
  onImportCloudPlaylists: (cloudPlaylists: CloudPlaylistDoc[]) => void;
  videoUrl?: string | null;
  onPlayClip?: (event: MatchEvent) => void;
  onLoadVideoFile?: (file: File) => void;
  incomingInvite?: IncomingMagicInvite | null;
  onClearIncomingInvite?: () => void;
  onMyMemberChanged?: (member: CloudTeamMember | null) => void;
}

const POSITION_LABELS: Record<MemberPosition, string> = {
  GK: 'Portero',
  DEF: 'Defensa',
  MID: 'Mediocampista',
  FWD: 'Delantero',
  STAFF: 'Cuerpo Técnico',
};

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function loadSentInvites(teamId: string): SentInviteRecord[] {
  try {
    const raw = localStorage.getItem(`camilytics_sent_invites_${teamId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSentInvites(teamId: string, list: SentInviteRecord[]) {
  try {
    localStorage.setItem(`camilytics_sent_invites_${teamId}`, JSON.stringify(list.slice(0, 40)));
  } catch {
    // Ignore storage quota errors
  }
}

export const TeamCloudModal: React.FC<TeamCloudModalProps> = ({
  isOpen,
  onClose,
  user,
  authReady,
  userProfile,
  activeTeam,
  onTeamChanged,
  currentMatch,
  localPlaylists,
  onOpenCloudMatch,
  onImportCloudPlaylists,
  videoUrl = null,
  onPlayClip,
  onLoadVideoFile,
  incomingInvite = null,
  onClearIncomingInvite,
  onMyMemberChanged,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'my-videos' | 'matches' | 'squad' | 'playlists'>('matches');
  const [setupMode, setSetupMode] = useState<'create' | 'join'>('create');

  // Create team form
  const [teamName, setTeamName] = useState('');
  const [clubCategory, setClubCategory] = useState('Primera / Academia');
  const [primaryColor, setPrimaryColor] = useState('#00F5D4');

  // Join team form
  const [inviteInput, setInviteInput] = useState('');
  const [jerseyNumber, setJerseyNumber] = useState('10');
  const [position, setPosition] = useState<MemberPosition>('MID');

  // Cloud state
  const [myMember, setMyMember] = useState<CloudTeamMember | null>(null);
  const [members, setMembers] = useState<CloudTeamMember[]>([]);
  const [cloudMatches, setCloudMatches] = useState<CloudMatchDoc[]>([]);
  const [cloudPlaylists, setCloudPlaylists] = useState<CloudPlaylistDoc[]>([]);
  const [videoExternalUrl, setVideoExternalUrl] = useState('');

  // Veo-style direct player invite form (DT)
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePlayerName, setInvitePlayerName] = useState('');
  const [inviteJersey, setInviteJersey] = useState('10');
  const [invitePosition, setInvitePosition] = useState<MemberPosition>('MID');
  const [inviteIntendedRole, setInviteIntendedRole] = useState<'player' | 'coach'>('player');
  const [sentInvites, setSentInvites] = useState<SentInviteRecord[]>([]);
  const [latestGeneratedInvite, setLatestGeneratedInvite] = useState<SentInviteRecord | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  // Inline member editing (DT control over role, jersey, position)
  const [editingMemberUid, setEditingMemberUid] = useState<string | null>(null);
  const [editRole, setEditRole] = useState<'coach' | 'player'>('player');
  const [editJersey, setEditJersey] = useState('10');
  const [editPosition, setEditPosition] = useState<MemberPosition>('MID');
  const [editDisplayName, setEditDisplayName] = useState('');

  // Player video portal state
  const [selectedJerseyFilter, setSelectedJerseyFilter] = useState<number>(10);
  const [exportProgress, setExportProgress] = useState<{ percent: number; text: string } | null>(null);
  const [exportingClipId, setExportingClipId] = useState<string | null>(null);
  const localVideoPickerRef = useRef<HTMLInputElement | null>(null);

  const [isBusy, setIsBusy] = useState(false);
  const [isSyncingMatch, setIsSyncingMatch] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Pre-fill join form when arriving from a Magic Invite Link
  useEffect(() => {
    if (!incomingInvite) return;
    setSetupMode('join');
    setInviteInput(incomingInvite.code);
    if (typeof incomingInvite.jersey === 'number' && incomingInvite.jersey >= 0) {
      setJerseyNumber(String(incomingInvite.jersey));
    }
    if (incomingInvite.position) {
      // Never allow self-joining with STAFF unless DT promotes them later
      const safePos: MemberPosition =
        incomingInvite.position === 'STAFF' ? 'MID' : incomingInvite.position;
      setPosition(safePos);
    }
  }, [incomingInvite]);

  const refreshTeamData = async (teamId: string, uid: string) => {
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const data = await loadTeamDetails(teamId, uid);
      onTeamChanged(data.team);
      setMyMember(data.myMember);
      onMyMemberChanged?.(data.myMember);
      setMembers(data.members);
      setCloudMatches(data.matches);
      setCloudPlaylists(data.playlists);
      setSentInvites(loadSentInvites(teamId));

      if (data.myMember?.role === 'player' && data.myMember.jerseyNumber > 0) {
        setSelectedJerseyFilter(data.myMember.jerseyNumber);
        setActiveSubTab('my-videos');
      }

      if (data.playlists.length > 0) {
        onImportCloudPlaylists(data.playlists);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo cargar el equipo en la nube.');
    } finally {
      setIsBusy(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !user) return;
    const tid = activeTeam?.id || userProfile?.activeTeamId;
    if (tid) {
      refreshTeamData(tid, user.uid);
    }
  }, [isOpen, user?.uid, activeTeam?.id, userProfile?.activeTeamId]);

  const isCoachOrOwner = myMember?.role === 'owner' || myMember?.role === 'coach';
  const isOwner = myMember?.role === 'owner' || activeTeam?.ownerId === user?.uid;

  // Determine available jersey numbers for DT selector & active jersey for Player
  const availableJerseys = useMemo(() => {
    const nums = new Set<number>();
    members.forEach((m) => {
      if (m.jerseyNumber > 0) nums.add(m.jerseyNumber);
    });
    currentMatch.events.forEach((e) => {
      if (typeof e.primaryPlayerNumber === 'number' && e.primaryPlayerNumber > 0) {
        nums.add(e.primaryPlayerNumber);
      }
    });
    return Array.from(nums).sort((a, b) => a - b);
  }, [members, currentMatch.events]);

  useEffect(() => {
    if (myMember?.role === 'player' && myMember.jerseyNumber > 0) {
      setSelectedJerseyFilter(myMember.jerseyNumber);
    } else if (isCoachOrOwner && availableJerseys.length > 0 && !availableJerseys.includes(selectedJerseyFilter)) {
      setSelectedJerseyFilter(availableJerseys[0]);
    }
  }, [myMember?.role, myMember?.jerseyNumber, isCoachOrOwner, availableJerseys]);

  const activeJersey = myMember?.role === 'player' ? myMember.jerseyNumber : selectedJerseyFilter;

  const activePlayerMember = useMemo(() => {
    if (myMember?.role === 'player') return myMember;
    return members.find((m) => m.jerseyNumber === activeJersey) || null;
  }, [myMember, members, activeJersey]);

  // Clips matching the linked jersey in the currently loaded match
  const playerClipsInCurrentMatch = useMemo(() => {
    if (!activeJersey || activeJersey <= 0) return [];
    return currentMatch.events
      .filter((e) => e.feedbackStatus !== 'rejected' && e.primaryPlayerNumber === activeJersey)
      .sort((a, b) => a.timestamp - b.timestamp);
  }, [currentMatch.events, activeJersey]);

  // Cloud matches that contain clips for this jersey
  const cloudMatchesWithPlayerClips = useMemo(() => {
    if (!activeJersey || activeJersey <= 0) return [];
    return cloudMatches
      .map((cm) => ({
        match: cm,
        playerClips: cm.clips.filter((c) => c.primaryPlayerNumber === activeJersey),
      }))
      .filter((entry) => entry.playerClips.length > 0);
  }, [cloudMatches, activeJersey]);

  if (!isOpen) return null;

  const buildMagicLink = (params: {
    code: string;
    jersey: number;
    pos: MemberPosition;
    name: string;
    intendedRole: 'player' | 'coach';
  }): string => {
    const base = `${window.location.origin}${window.location.pathname}`;
    const sp = new URLSearchParams();
    sp.set('invite', params.code);
    if (params.intendedRole === 'player' && params.jersey > 0) {
      sp.set('jersey', String(params.jersey));
    }
    sp.set('pos', params.intendedRole === 'coach' ? 'STAFF' : params.pos);
    if (params.name.trim()) sp.set('name', params.name.trim());
    sp.set('role', params.intendedRole);
    return `${base}?${sp.toString()}`;
  };

  const buildInviteShareUrls = (rec: SentInviteRecord) => {
    const teamTitle = activeTeam?.name || 'Nuestro Equipo';
    const roleDesc =
      rec.intendedRole === 'coach'
        ? 'Cuerpo Técnico'
        : `Jugador · Camiseta #${rec.jerseyNumber} (${POSITION_LABELS[rec.position]})`;
    const subject = `Invitación a ${teamTitle} en CamiLytics AI Pro${
      rec.intendedRole === 'player' ? ` · Camiseta #${rec.jerseyNumber}` : ''
    }`;
    const body = [
      `Hola${rec.playerName ? ` ${rec.playerName}` : ''},`,
      ``,
      `Te invito a unirte a "${teamTitle}" en CamiLytics AI Pro como ${roleDesc}.`,
      `Desde tu cuenta podrás ver tus jugadas etiquetadas con tu camiseta #${rec.jerseyNumber} y descargar tus clips y highlights.`,
      ``,
      `👉 Haz clic aquí para entrar directo con tu camiseta vinculada:`,
      rec.magicLink,
      ``,
      `Si prefieres entrar manualmente:`,
      `• Inicia sesión con Google`,
      `• Código del equipo: ${activeTeam?.inviteCode || ''}`,
      rec.intendedRole === 'player' ? `• Tu camiseta: #${rec.jerseyNumber}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
      rec.email
    )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    const mailtoUrl = `mailto:${encodeURIComponent(rec.email)}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(body)}`;

    return { gmailUrl, mailtoUrl, whatsappUrl, body };
  };

  const handleCreatePlayerInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeam) return;
    const cleanEmail = inviteEmail.trim();
    const cleanName = invitePlayerName.trim();
    const num = inviteIntendedRole === 'coach' ? 0 : Math.max(1, Math.min(99, Number(inviteJersey) || 10));
    const pos: MemberPosition = inviteIntendedRole === 'coach' ? 'STAFF' : invitePosition;

    const magicLink = buildMagicLink({
      code: activeTeam.inviteCode,
      jersey: num,
      pos,
      name: cleanName,
      intendedRole: inviteIntendedRole,
    });

    const record: SentInviteRecord = {
      id: `inv-${Date.now()}`,
      email: cleanEmail,
      playerName: cleanName || (cleanEmail ? cleanEmail.split('@')[0] : `Jugador #${num}`),
      jerseyNumber: num,
      position: pos,
      intendedRole: inviteIntendedRole,
      createdAt: new Date().toISOString(),
      magicLink,
    };

    const next = [record, ...sentInvites];
    setSentInvites(next);
    saveSentInvites(activeTeam.id, next);
    setLatestGeneratedInvite(record);
    setStatusMsg(
      inviteIntendedRole === 'coach'
        ? `Invitación de Cuerpo Técnico lista para ${cleanEmail || record.playerName}. Envíala por Gmail o WhatsApp y luego activa su rol Coach al unirse.`
        : `Invitación lista para ${record.playerName} con camiseta #${num} vinculada. Haz clic en "Enviar por Gmail" o "WhatsApp".`
    );
    setInviteEmail('');
    setInvitePlayerName('');
  };

  const handleDeleteSentInvite = (invId: string) => {
    if (!activeTeam) return;
    const next = sentInvites.filter((i) => i.id !== invId);
    setSentInvites(next);
    saveSentInvites(activeTeam.id, next);
    if (latestGeneratedInvite?.id === invId) setLatestGeneratedInvite(null);
  };

  const handleCopyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedLinkId(id);
    setTimeout(() => setCopiedLinkId(null), 2200);
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setIsBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !teamName.trim()) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const created = await createTeamWorkspace(user, {
        name: teamName.trim(),
        clubCategory: clubCategory.trim(),
        primaryColor,
      });
      onTeamChanged(created);
      await refreshTeamData(created.id, user.uid);
      setStatusMsg(`Equipo "${created.name}" creado. Ya puedes invitar jugadores vinculados a su camiseta en la pestaña Plantilla.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al crear el equipo.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleJoinTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !inviteInput.trim()) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      // Strictly prevent players from joining as STAFF via self-join form
      const safePosition: MemberPosition = position === 'STAFF' ? 'MID' : position;
      const safeJersey = Math.max(1, Math.min(99, Number(jerseyNumber) || 10));

      const joined = await joinTeamByInviteCode(user, inviteInput, safeJersey, safePosition);
      onTeamChanged(joined);
      onClearIncomingInvite?.();
      await refreshTeamData(joined.id, user.uid);
      setStatusMsg(`Te uniste a "${joined.name}" como Jugador · Camiseta #${safeJersey}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al unirte al equipo.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSyncCurrentMatch = async () => {
    if (!user || !activeTeam) return;
    setIsSyncingMatch(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await syncMatchToCloud(activeTeam.id, user, currentMatch, videoExternalUrl);
      for (const pl of localPlaylists.slice(0, 5)) {
        await syncPlaylistToCloud(activeTeam.id, user, pl);
      }
      await refreshTeamData(activeTeam.id, user.uid);
      setStatusMsg('Partido, clips IA por camiseta, dibujos Telestrator y playlists sincronizados.');
      setVideoExternalUrl('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al subir partido a la nube.');
    } finally {
      setIsSyncingMatch(false);
    }
  };

  const startEditingMember = (m: CloudTeamMember) => {
    setEditingMemberUid(m.uid);
    setEditRole(m.role === 'coach' ? 'coach' : 'player');
    setEditJersey(String(m.jerseyNumber || 0));
    setEditPosition(m.position);
    setEditDisplayName(m.displayName);
  };

  const handleSaveMemberEdit = async (member: CloudTeamMember) => {
    if (!activeTeam || !isOwner || member.role === 'owner' || !user) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const nextPos: MemberPosition =
        editRole === 'player' && editPosition === 'STAFF' ? 'MID' : editPosition;
      await updateMemberDetails(activeTeam.id, member.uid, {
        role: editRole,
        jerseyNumber: Math.max(0, Math.min(99, Number(editJersey) || 0)),
        position: nextPos,
        displayName: editDisplayName.trim() || member.displayName,
      });
      setEditingMemberUid(null);
      await refreshTeamData(activeTeam.id, user.uid);
      setStatusMsg(
        `Perfil de ${editDisplayName.trim() || member.displayName} actualizado (${
          editRole === 'coach' ? 'Cuerpo Técnico' : `Jugador #${editJersey}`
        }).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo actualizar el miembro.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleQuickRoleFix = async (member: CloudTeamMember, targetRole: 'player' | 'coach') => {
    if (!activeTeam || !isOwner || member.role === 'owner' || !user) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      await updateMemberDetails(activeTeam.id, member.uid, {
        role: targetRole,
        position: targetRole === 'player' && member.position === 'STAFF' ? 'MID' : member.position,
      });
      await refreshTeamData(activeTeam.id, user.uid);
      setStatusMsg(
        targetRole === 'coach'
          ? `${member.displayName} ahora tiene permisos de Cuerpo Técnico (Coach).`
          : `${member.displayName} pasó a rol Jugador (#${member.jerseyNumber}).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo cambiar el rol.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRemoveMember = async (member: CloudTeamMember) => {
    if (!activeTeam || !isOwner || member.role === 'owner' || !user) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      await removeTeamMember(activeTeam.id, member.uid);
      await refreshTeamData(activeTeam.id, user.uid);
      setStatusMsg(`${member.displayName} fue eliminado del equipo.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo eliminar al miembro.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteCloudMatch = async (matchId: string) => {
    if (!activeTeam || !user) return;
    setIsBusy(true);
    try {
      await deleteCloudMatch(activeTeam.id, matchId);
      await refreshTeamData(activeTeam.id, user.uid);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo eliminar el partido.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopyInvite = () => {
    if (!activeTeam) return;
    const link = `${window.location.origin}${window.location.pathname}?invite=${activeTeam.inviteCode}`;
    const msg = `⚽ Únete a nuestro equipo "${activeTeam.name}" en CamiLytics AI Pro:\n${link}\nCódigo: ${activeTeam.inviteCode}`;
    navigator.clipboard?.writeText(msg).catch(() => {});
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2500);
  };

  const handleSwitchTeam = async () => {
    if (!user) return;
    setIsBusy(true);
    try {
      await leaveActiveTeam(user);
      onTeamChanged(null);
      setMyMember(null);
      onMyMemberChanged?.(null);
      setMembers([]);
      setCloudMatches([]);
      setCloudPlaylists([]);
    } finally {
      setIsBusy(false);
    }
  };

  const handleExportSingleClip = async (clip: MatchEvent) => {
    if (!videoUrl) {
      setErrorMsg('Carga el vídeo del partido (botón "Cargar vídeo para recortar") para descargar este clip en formato vídeo.');
      return;
    }
    setErrorMsg(null);
    setExportingClipId(clip.id);
    setExportProgress({ percent: 5, text: 'Iniciando recorte...' });
    try {
      await exportClipsAsVideo(videoUrl, [clip], {
        matchTitle: currentMatch.title,
        jerseyNumber: activeJersey,
        playerLabel: activePlayerMember?.displayName || clip.primaryPlayerName || `Jugador #${activeJersey}`,
        includeOverlay: true,
        onProgress: (percent, text) => setExportProgress({ percent, text }),
      });
      setStatusMsg(`Clip "${getActionLabel(clip.type)}" (#${activeJersey}) descargado en formato vídeo (.webm).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo exportar el clip de vídeo.');
    } finally {
      setExportingClipId(null);
      setTimeout(() => setExportProgress(null), 1600);
    }
  };

  const handleExportHighlightReel = async () => {
    if (!videoUrl) {
      setErrorMsg('Carga primero el vídeo del partido para generar tu Highlight Reel descargable.');
      return;
    }
    if (playerClipsInCurrentMatch.length === 0) return;
    setErrorMsg(null);
    setExportingClipId('REEL');
    setExportProgress({ percent: 5, text: 'Preparando Highlight Reel...' });
    try {
      await exportClipsAsVideo(videoUrl, playerClipsInCurrentMatch, {
        matchTitle: currentMatch.title,
        jerseyNumber: activeJersey,
        playerLabel: activePlayerMember?.displayName || `Jugador #${activeJersey}`,
        includeOverlay: true,
        onProgress: (percent, text) => setExportProgress({ percent, text }),
      });
      setStatusMsg(
        `¡Highlight Reel #${activeJersey} (${playerClipsInCurrentMatch.length} clips) descargado con éxito!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error generando el Highlight Reel.');
    } finally {
      setExportingClipId(null);
      setTimeout(() => setExportProgress(null), 1800);
    }
  };

  const isInviteLockedByLink = Boolean(incomingInvite && incomingInvite.code === inviteInput);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-slate-900 border border-cyan-500/30 rounded-t-2xl sm:rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-800 bg-gradient-to-r from-cyan-500/10 via-slate-900 to-emerald-500/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5 text-cyan-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-white truncate">
                Nube de Equipo · Jugadores, Camisetas & Descargas
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Invita por correo con dorsal asignado, controla roles y descarga clips por jugador
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {user && (
              <button
                onClick={() => signOutAccount()}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 text-xs font-semibold border border-slate-700"
                title="Cerrar sesión"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Salir</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
          {errorMsg && (
            <div className="bg-rose-500/10 border border-rose-500/30 text-rose-200 px-3.5 py-2.5 rounded-xl text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span className="break-words">{errorMsg}</span>
            </div>
          )}

          {statusMsg && (
            <div className="bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {!authReady ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
              <span className="text-xs">Verificando sesión en la nube...</span>
            </div>
          ) : !user ? (
            /* Sign-In Screen (shows invitation banner if arriving via magic link) */
            <div className="py-6 px-4 flex flex-col items-center text-center gap-4 max-w-md mx-auto">
              {incomingInvite && (
                <div className="w-full bg-emerald-500/10 border border-emerald-500/35 rounded-xl p-3.5 text-left space-y-1">
                  <div className="flex items-center gap-2 text-emerald-300 text-xs font-extrabold">
                    <Shirt className="w-4 h-4" />
                    <span>¡Has recibido una invitación de tu entrenador!</span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    {incomingInvite.playerName ? `${incomingInvite.playerName} · ` : ''}
                    Código <span className="font-mono font-bold text-cyan-300">{incomingInvite.code}</span>
                    {incomingInvite.jersey ? ` · Camiseta #${incomingInvite.jersey}` : ''}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Inicia sesión con Google abajo para entrar directo y vincular tus vídeos.
                  </p>
                </div>
              )}
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-emerald-500/20 border border-cyan-500/30 flex items-center justify-center">
                <Users className="w-8 h-8 text-cyan-400" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  Conecta tu Cuerpo Técnico y Plantilla
                </h3>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Inicia sesión con Google para gestionar tu club, invitar jugadores con su número de camiseta asignado y permitirles ver y descargar sus propios clips.
                </p>
              </div>
              <button
                onClick={handleGoogleLogin}
                disabled={isBusy}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/20 transition-all"
              >
                {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                <span>Continuar con Google</span>
              </button>
            </div>
          ) : !activeTeam ? (
            /* Create or Join Team Screen */
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-slate-950/70 p-3 rounded-xl border border-slate-800">
                <div className="flex items-center gap-2.5 min-w-0">
                  {user.photoURL ? (
                    <img src={user.photoURL} alt={user.displayName || ''} className="w-8 h-8 rounded-full border border-slate-700" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-cyan-500/20 text-cyan-300 flex items-center justify-center font-bold text-xs">
                      {(user.displayName || 'U')[0]}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{user.displayName}</div>
                    <div className="text-[11px] text-slate-400 truncate">{user.email}</div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 bg-slate-950/70 p-1 rounded-xl border border-slate-800">
                <button
                  onClick={() => setSetupMode('create')}
                  className={`py-2 rounded-lg text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 ${
                    setupMode === 'create'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Soy DT · Crear Equipo</span>
                </button>
                <button
                  onClick={() => setSetupMode('join')}
                  className={`py-2 rounded-lg text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 ${
                    setupMode === 'join'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Soy Jugador · Unirme</span>
                </button>
              </div>

              {setupMode === 'create' ? (
                <form onSubmit={handleCreateTeam} className="space-y-3 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
                  <div>
                    <label className="text-xs font-bold text-slate-300 block mb-1">
                      Nombre del Club / Equipo
                    </label>
                    <input
                      type="text"
                      required
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      placeholder="Ej: Atlético Juvenil Sub-19"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">Categoría</label>
                      <input
                        type="text"
                        value={clubCategory}
                        onChange={(e) => setClubCategory(e.target.value)}
                        placeholder="Primera / Sub-17 / Femenino"
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">Color Principal</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={primaryColor}
                          onChange={(e) => setPrimaryColor(e.target.value)}
                          className="w-10 h-10 rounded-lg bg-transparent border border-slate-700 cursor-pointer"
                        />
                        <span className="text-xs font-mono text-slate-300">{primaryColor}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2"
                  >
                    {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
                    <span>Crear Espacio del Equipo</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleJoinTeam} className="space-y-3 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
                  {isInviteLockedByLink && (
                    <div className="bg-cyan-500/10 border border-cyan-500/35 rounded-xl p-3 flex items-center gap-2.5">
                      <Shirt className="w-5 h-5 text-cyan-300 shrink-0" />
                      <div className="text-xs text-cyan-100">
                        <span className="font-extrabold">Invitación directa del DT:</span> tu cuenta se vinculará como{' '}
                        <span className="font-bold text-emerald-300">Jugador</span> con la camiseta{' '}
                        <span className="font-mono font-black text-cyan-300">#{jerseyNumber}</span>.
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-xs font-bold text-slate-300 block mb-1">
                      Código de Invitación (6 letras/números)
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={12}
                      value={inviteInput}
                      readOnly={isInviteLockedByLink}
                      onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                      placeholder="Ej: A7K9M2"
                      className={`w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-center text-lg font-mono font-black tracking-[0.25em] text-cyan-300 uppercase focus:outline-none focus:border-cyan-400 ${
                        isInviteLockedByLink ? 'opacity-80 cursor-not-allowed' : ''
                      }`}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">
                        Tu Camiseta / Dorsal
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={jerseyNumber}
                        readOnly={Boolean(isInviteLockedByLink && incomingInvite?.jersey)}
                        onChange={(e) => setJerseyNumber(e.target.value)}
                        className={`w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white font-mono font-bold ${
                          isInviteLockedByLink && incomingInvite?.jersey ? 'opacity-80 cursor-not-allowed' : ''
                        }`}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-300 block mb-1">Posición</label>
                      <select
                        value={position === 'STAFF' ? 'MID' : position}
                        disabled={Boolean(isInviteLockedByLink && incomingInvite?.position && incomingInvite.position !== 'STAFF')}
                        onChange={(e) => setPosition(e.target.value as MemberPosition)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                      >
                        <option value="GK">Portero (GK)</option>
                        <option value="DEF">Defensa (DEF)</option>
                        <option value="MID">Mediocampista (MID)</option>
                        <option value="FWD">Delantero (FWD)</option>
                      </select>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Por seguridad, todos los nuevos miembros ingresan con rol <strong className="text-slate-200">Jugador</strong>. Solo el DT Principal puede otorgar permisos de Cuerpo Técnico.
                  </p>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2"
                  >
                    {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
                    <span>Confirmar y Unirme (Camiseta #{jerseyNumber})</span>
                  </button>
                </form>
              )}
            </div>
          ) : (
            /* Active Team Dashboard */
            <div className="space-y-4">
              {/* Team Banner + Invite Code */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl border border-white/20 shrink-0 flex items-center justify-center font-mono font-black text-slate-950 text-xs"
                    style={{ backgroundColor: activeTeam.primaryColor }}
                  >
                    {myMember?.role === 'player' && myMember.jerseyNumber > 0
                      ? `#${myMember.jerseyNumber}`
                      : 'DT'}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                        {activeTeam.name}
                      </h3>
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        {myMember?.role === 'owner'
                          ? 'DT Principal'
                          : myMember?.role === 'coach'
                          ? 'Cuerpo Técnico'
                          : `Jugador · #${myMember?.jerseyNumber || '?'}`}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {activeTeam.clubCategory || 'Plantilla Activa'} · {members.length} miembro(s) · {cloudMatches.length} partido(s) en nube
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 bg-slate-900 border border-cyan-500/30 rounded-lg px-2.5 py-1.5">
                    <span className="text-[10px] text-slate-400 uppercase font-bold">Código:</span>
                    <span className="text-xs font-mono font-black tracking-widest text-cyan-300">
                      {activeTeam.inviteCode}
                    </span>
                    <button
                      onClick={handleCopyInvite}
                      className="ml-1 text-cyan-400 hover:text-white"
                      title="Copiar enlace de invitación"
                    >
                      {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <button
                    onClick={() => refreshTeamData(activeTeam.id, user.uid)}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                    title="Actualizar nube"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    onClick={handleSwitchTeam}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold"
                  >
                    Cambiar
                  </button>
                </div>
              </div>

              {/* Sub-navigation Tabs (4 tabs including Player Videos) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-slate-950/70 p-1 rounded-xl border border-slate-800 text-xs">
                <button
                  onClick={() => setActiveSubTab('my-videos')}
                  className={`py-2 px-2 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 ${
                    activeSubTab === 'my-videos'
                      ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Film className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {myMember?.role === 'player'
                      ? `Mis Videos (#${myMember.jerseyNumber})`
                      : 'Clips por Camiseta'}
                  </span>
                </button>
                <button
                  onClick={() => setActiveSubTab('matches')}
                  className={`py-2 px-2 rounded-lg font-bold transition-all ${
                    activeSubTab === 'matches'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Partidos ({cloudMatches.length})
                </button>
                <button
                  onClick={() => setActiveSubTab('squad')}
                  className={`py-2 px-2 rounded-lg font-bold transition-all ${
                    activeSubTab === 'squad'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Plantilla & Invitar ({members.length})
                </button>
                <button
                  onClick={() => setActiveSubTab('playlists')}
                  className={`py-2 px-2 rounded-lg font-bold transition-all ${
                    activeSubTab === 'playlists'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Charlas ({cloudPlaylists.length})
                </button>
              </div>

              {/* TAB 0: MY VIDEOS / PLAYER DOWNLOAD PORTAL */}
              {activeSubTab === 'my-videos' && (
                <div className="space-y-3.5">
                  {/* Jersey Header + Reel Download */}
                  <div className="bg-gradient-to-r from-emerald-950/50 via-slate-950 to-cyan-950/40 border border-cyan-500/30 rounded-xl p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex flex-col items-center justify-center shrink-0">
                          <span className="text-[9px] uppercase font-bold text-cyan-300 leading-none">Dorsal</span>
                          <span className="text-lg font-mono font-black text-white leading-tight">
                            #{activeJersey || '?'}
                          </span>
                        </div>
                        <div>
                          <div className="text-sm font-extrabold text-white flex items-center gap-2 flex-wrap">
                            <span>
                              {activePlayerMember?.displayName || `Jugador Camiseta #${activeJersey || '?'}`}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              {playerClipsInCurrentMatch.length} clip(s) en partido actual
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Descarga tus jugadas individuales o tu Highlight Reel completo con marcador táctico y dibujos Telestrator.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isCoachOrOwner && (
                          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5">
                            <Shirt className="w-3.5 h-3.5 text-cyan-400" />
                            <select
                              value={selectedJerseyFilter}
                              onChange={(e) => setSelectedJerseyFilter(Number(e.target.value))}
                              className="bg-transparent text-xs font-bold text-white focus:outline-none"
                            >
                              {availableJerseys.length === 0 ? (
                                <option value={10} className="bg-slate-900">Camiseta #10</option>
                              ) : (
                                availableJerseys.map((num) => {
                                  const mem = members.find((m) => m.jerseyNumber === num);
                                  return (
                                    <option key={num} value={num} className="bg-slate-900">
                                      #{num} {mem ? `· ${mem.displayName}` : ''}
                                    </option>
                                  );
                                })
                              )}
                            </select>
                          </div>
                        )}

                        <button
                          onClick={handleExportHighlightReel}
                          disabled={
                            !videoUrl ||
                            playerClipsInCurrentMatch.length === 0 ||
                            Boolean(exportingClipId)
                          }
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-40 text-slate-950 font-extrabold text-xs shadow-lg shadow-emerald-500/20"
                        >
                          {exportingClipId === 'REEL' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          <span>Descargar Highlight Reel (#{activeJersey})</span>
                        </button>
                      </div>
                    </div>

                    {/* Progress bar during clip export */}
                    {exportProgress && (
                      <div className="space-y-1 bg-slate-950/90 border border-cyan-500/30 rounded-lg p-2.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-cyan-300 font-bold">{exportProgress.text}</span>
                          <span className="font-mono font-bold text-white">{exportProgress.percent}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-200"
                            style={{ width: `${exportProgress.percent}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Video Source Prompt when no local video is loaded yet */}
                    {!videoUrl && (
                      <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="text-xs text-amber-200">
                          <span className="font-extrabold">Para recortar y descargar archivos de vídeo (.webm):</span>{' '}
                          carga el archivo del partido en este dispositivo (o abre un partido guardado en Biblioteca).
                        </div>
                        {onLoadVideoFile && (
                          <>
                            <input
                              ref={localVideoPickerRef}
                              type="file"
                              accept="video/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  onLoadVideoFile(file);
                                  setStatusMsg(`Vídeo "${file.name}" cargado. Ya puedes descargar tus clips #${activeJersey}.`);
                                }
                              }}
                            />
                            <button
                              onClick={() => localVideoPickerRef.current?.click()}
                              className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs shrink-0"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>Cargar Vídeo del Partido</span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Current Match Clips for this Jersey */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                        Jugadas de Camiseta #{activeJersey} · {currentMatch.title}
                      </h4>
                    </div>

                    {playerClipsInCurrentMatch.length === 0 ? (
                      <div className="text-center py-8 px-4 text-xs text-slate-400 bg-slate-950/60 rounded-xl border border-dashed border-slate-800 space-y-1">
                        <p className="font-bold text-slate-300">
                          No hay clips etiquetados con la camiseta #{activeJersey} en el partido abierto.
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {isCoachOrOwner
                            ? 'Etiqueta cualquier jugada con el dorsal del jugador en el Feed de Clips y aparecerá aquí lista para descargar.'
                            : 'Si tienes un partido en la nube abajo, haz clic en "Abrir partido" para cargar tus clips.'}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {playerClipsInCurrentMatch.map((clip) => {
                          const zoneMeta = clip.zone ? PITCH_ZONES_CATALOG[clip.zone] : null;
                          const isExportingThis = exportingClipId === clip.id;
                          return (
                            <div
                              key={clip.id}
                              className="bg-slate-950/80 border border-slate-800 hover:border-cyan-500/40 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                                    #{activeJersey}
                                  </span>
                                  <span className="text-xs sm:text-sm font-extrabold text-white">
                                    {getActionLabel(clip.type)}
                                  </span>
                                  {zoneMeta && (
                                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${zoneMeta.bgClass}`}>
                                      {zoneMeta.shortLabel}
                                    </span>
                                  )}
                                  <span className="text-[11px] font-mono text-slate-400">
                                    {formatClock(clip.clipStart)} – {formatClock(clip.clipEnd)}
                                  </span>
                                </div>
                                {clip.coachTip && (
                                  <p className="text-[11px] text-slate-400 line-clamp-2">{clip.coachTip}</p>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {onPlayClip && (
                                  <button
                                    onClick={() => {
                                      onPlayClip(clip);
                                      onClose();
                                    }}
                                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700"
                                  >
                                    <Play className="w-3.5 h-3.5 text-emerald-400" />
                                    <span>Ver</span>
                                  </button>
                                )}
                                <button
                                  onClick={() => handleExportSingleClip(clip)}
                                  disabled={!videoUrl || Boolean(exportingClipId)}
                                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold"
                                  title={
                                    videoUrl
                                      ? 'Recortar y descargar este clip en vídeo (.webm)'
                                      : 'Carga el vídeo del partido para descargar'
                                  }
                                >
                                  {isExportingThis ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Download className="w-3.5 h-3.5" />
                                  )}
                                  <span>Descargar Vídeo</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Cloud Matches containing clips for this jersey */}
                  {cloudMatchesWithPlayerClips.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-800">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                        Tus Clips en Partidos de la Nube (#{activeJersey})
                      </h4>
                      <div className="space-y-2">
                        {cloudMatchesWithPlayerClips.map(({ match: cm, playerClips }) => (
                          <div
                            key={cm.id}
                            className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-white truncate">{cm.title}</div>
                              <div className="text-[11px] text-slate-400">
                                {cm.date} ·{' '}
                                <span className="text-cyan-300 font-bold">
                                  {playerClips.length} jugada(s) tuyas (#{activeJersey})
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {cm.videoExternalUrl && (
                                <a
                                  href={cm.videoExternalUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-bold border border-slate-700"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>Vídeo Completo</span>
                                </a>
                              )}
                              <button
                                onClick={() => {
                                  onOpenCloudMatch(cm);
                                  setStatusMsg(`Partido "${cm.title}" cargado. Ahora puedes ver o descargar tus ${playerClips.length} clips.`);
                                }}
                                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold"
                              >
                                <FolderOpen className="w-3.5 h-3.5" />
                                <span>Abrir Clips</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 1: Cloud Matches */}
              {activeSubTab === 'matches' && (
                <div className="space-y-3">
                  {isCoachOrOwner && (
                    <div className="bg-emerald-950/25 border border-emerald-500/30 rounded-xl p-3.5 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold text-emerald-300">
                            Publicar Partido Actual al Equipo
                          </div>
                          <p className="text-[11px] text-slate-400">
                            Sube los {currentMatch.events.length} clips IA, camisetas etiquetadas, Zonas 1-2-3 y dibujos Telestrator para toda la plantilla.
                          </p>
                        </div>
                        <button
                          onClick={handleSyncCurrentMatch}
                          disabled={isSyncingMatch}
                          className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold shrink-0"
                        >
                          {isSyncingMatch ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CloudUpload className="w-3.5 h-3.5" />
                          )}
                          <span>Sincronizar Ahora</span>
                        </button>
                      </div>
                      <input
                        type="url"
                        value={videoExternalUrl}
                        onChange={(e) => setVideoExternalUrl(e.target.value)}
                        placeholder="Enlace opcional del vídeo completo (Drive, YouTube oculto o MP4 directo para que los jugadores lo descarguen)..."
                        className="w-full bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                  )}

                  {cloudMatches.length === 0 ? (
                    <div className="text-center py-8 text-xs text-slate-500 bg-slate-950/50 rounded-xl border border-dashed border-slate-800">
                      Todavía no hay partidos publicados en la nube de este equipo.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {cloudMatches.map((cm) => (
                        <div
                          key={cm.id}
                          className="bg-slate-950/75 border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="text-xs sm:text-sm font-extrabold text-white truncate">
                              {cm.title}
                            </div>
                            <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-400">
                              <span>{cm.date}</span>
                              <span>·</span>
                              <span className="text-emerald-400 font-bold">{cm.clipsCount} clips</span>
                              <span className="px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-300 font-mono">
                                Z1:{cm.z1Count}
                              </span>
                              <span className="px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 font-mono">
                                Z2:{cm.z2Count}
                              </span>
                              <span className="px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-300 font-mono">
                                Z3:{cm.z3Count}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {cm.videoExternalUrl && (
                              <a
                                href={cm.videoExternalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700"
                                title="Abrir enlace externo de vídeo"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button
                              onClick={() => {
                                onOpenCloudMatch(cm);
                                onClose();
                              }}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold"
                            >
                              <FolderOpen className="w-3.5 h-3.5" />
                              <span>Abrir</span>
                            </button>
                            {isCoachOrOwner && (
                              <button
                                onClick={() => handleDeleteCloudMatch(cm.id)}
                                className="p-2 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-slate-700"
                                title="Eliminar de la nube"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: Squad, Direct Veo-Style Email Invites & Role/Jersey Control */}
              {activeSubTab === 'squad' && (
                <div className="space-y-4">
                  {/* Direct Player Invite Card (DT / Coach) */}
                  {isCoachOrOwner && (
                    <div className="bg-gradient-to-br from-cyan-950/35 via-slate-950 to-emerald-950/25 border border-cyan-500/35 rounded-xl p-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <Mail className="w-4 h-4 text-cyan-400" />
                        <h4 className="text-xs sm:text-sm font-extrabold text-white">
                          Invitar Jugador por Correo (vinculado a su camiseta)
                        </h4>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Asigna su número de camiseta y envía la invitación directa por Gmail, Correo o WhatsApp. Al entrar con el enlace quedará vinculado como <strong className="text-emerald-300">Jugador</strong> con su dorsal para descargar sus clips.
                      </p>

                      <form onSubmit={handleCreatePlayerInvite} className="space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="email"
                            required
                            value={inviteEmail}
                            onChange={(e) => setInviteEmail(e.target.value)}
                            placeholder="Correo del jugador (ej: juan@gmail.com)"
                            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                          />
                          <input
                            type="text"
                            value={invitePlayerName}
                            onChange={(e) => setInvitePlayerName(e.target.value)}
                            placeholder="Nombre del jugador (opcional)"
                            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                          />
                        </div>

                        <div className="grid grid-cols-3 gap-2.5">
                          <div>
                            <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                              Tipo de cuenta
                            </label>
                            <select
                              value={inviteIntendedRole}
                              onChange={(e) => setInviteIntendedRole(e.target.value as 'player' | 'coach')}
                              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white font-semibold"
                            >
                              <option value="player">Jugador</option>
                              <option value="coach">Cuerpo Técnico</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                              Camiseta (#)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={99}
                              disabled={inviteIntendedRole === 'coach'}
                              value={inviteIntendedRole === 'coach' ? '' : inviteJersey}
                              onChange={(e) => setInviteJersey(e.target.value)}
                              placeholder={inviteIntendedRole === 'coach' ? 'Staff' : '10'}
                              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white font-mono font-bold disabled:opacity-40"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                              Posición
                            </label>
                            <select
                              disabled={inviteIntendedRole === 'coach'}
                              value={inviteIntendedRole === 'coach' ? 'STAFF' : invitePosition}
                              onChange={(e) => setInvitePosition(e.target.value as MemberPosition)}
                              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white disabled:opacity-40"
                            >
                              <option value="GK">Portero</option>
                              <option value="DEF">Defensa</option>
                              <option value="MID">Medio</option>
                              <option value="FWD">Delantero</option>
                              {inviteIntendedRole === 'coach' && <option value="STAFF">Cuerpo Técnico</option>}
                            </select>
                          </div>
                        </div>

                        <button
                          type="submit"
                          className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>
                            {inviteIntendedRole === 'coach'
                              ? 'Generar Invitación de Cuerpo Técnico'
                              : `Generar Invitación Jugador #${inviteJersey || '?'}`}
                          </span>
                        </button>
                      </form>

                      {/* Ready-to-send 1-click Gmail / Mailto / WhatsApp action bar */}
                      {latestGeneratedInvite && (() => {
                        const urls = buildInviteShareUrls(latestGeneratedInvite);
                        return (
                          <div className="bg-slate-900/90 border border-emerald-500/40 rounded-xl p-3 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-xs font-extrabold text-emerald-300">
                                Invitación lista para {latestGeneratedInvite.playerName}{' '}
                                {latestGeneratedInvite.intendedRole === 'player'
                                  ? `(#${latestGeneratedInvite.jerseyNumber})`
                                  : '(Cuerpo Técnico)'}
                              </div>
                              <button
                                onClick={() => setLatestGeneratedInvite(null)}
                                className="text-slate-500 hover:text-white"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <a
                                href={urls.gmailUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-extrabold"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                <span>Enviar por Gmail</span>
                              </a>
                              <a
                                href={urls.mailtoUrl}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>App de Correo</span>
                              </a>
                              <a
                                href={urls.whatsappUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>WhatsApp</span>
                              </a>
                              <button
                                onClick={() =>
                                  handleCopyText(latestGeneratedInvite.id, latestGeneratedInvite.magicLink)
                                }
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-bold border border-cyan-500/30"
                              >
                                {copiedLinkId === latestGeneratedInvite.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>Copiar Enlace</span>
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* Active Roster with Full DT Role/Jersey/Position Control */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                        Miembros Activos ({members.length})
                      </h4>
                      {isOwner && (
                        <span className="text-[11px] text-slate-500">
                          Como DT Principal puedes cambiar rol, camiseta y posición en cualquier momento
                        </span>
                      )}
                    </div>

                    {members.map((m) => {
                      const isEditing = editingMemberUid === m.uid;
                      const mislabeledStaff = m.role === 'player' && m.position === 'STAFF';
                      return (
                        <div
                          key={m.uid}
                          className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2.5"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-9 h-9 rounded-lg border flex items-center justify-center font-mono text-xs font-black shrink-0 ${
                                  m.role === 'owner' || m.role === 'coach'
                                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                                    : 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                                }`}
                              >
                                {m.role === 'owner' || m.role === 'coach' ? 'DT' : `#${m.jerseyNumber}`}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white flex items-center gap-2 flex-wrap">
                                  <span className="truncate">{m.displayName}</span>
                                  <span
                                    className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${
                                      m.role === 'owner'
                                        ? 'bg-emerald-500/15 text-emerald-300'
                                        : m.role === 'coach'
                                        ? 'bg-amber-500/15 text-amber-300'
                                        : 'bg-cyan-500/15 text-cyan-300'
                                    }`}
                                  >
                                    {m.role === 'owner'
                                      ? 'DT Principal'
                                      : m.role === 'coach'
                                      ? 'Cuerpo Técnico'
                                      : 'Jugador'}
                                  </span>
                                  {mislabeledStaff && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold">
                                      Posición marcada Staff
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {POSITION_LABELS[m.position] || m.position}
                                  {m.jerseyNumber > 0 ? ` · Camiseta #${m.jerseyNumber}` : ''}
                                </div>
                              </div>
                            </div>

                            {isOwner && m.role !== 'owner' && (
                              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                                <button
                                  onClick={() =>
                                    handleQuickRoleFix(m, m.role === 'coach' ? 'player' : 'coach')
                                  }
                                  disabled={isBusy}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-amber-300 border border-slate-700"
                                >
                                  {m.role === 'coach' ? 'Pasar a Jugador' : 'Hacer Cuerpo Técnico'}
                                </button>
                                <button
                                  onClick={() => (isEditing ? setEditingMemberUid(null) : startEditingMember(m))}
                                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-cyan-300 border border-slate-700"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>{isEditing ? 'Cancelar' : 'Editar #'}</span>
                                </button>
                                <button
                                  onClick={() => handleRemoveMember(m)}
                                  disabled={isBusy}
                                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-slate-700"
                                  title="Quitar del equipo"
                                >
                                  <UserMinus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Inline DT Editor for Role + Jersey + Position + Name */}
                          {isEditing && isOwner && (
                            <div className="pt-2.5 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                              <div>
                                <label className="text-[10px] font-bold text-slate-400 block mb-1">Nombre</label>
                                <input
                                  type="text"
                                  value={editDisplayName}
                                  onChange={(e) => setEditDisplayName(e.target.value)}
                                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] font-bold text-slate-400 block mb-1">Rol</label>
                                <select
                                  value={editRole}
                                  onChange={(e) => setEditRole(e.target.value as 'player' | 'coach')}
                                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                >
                                  <option value="player">Jugador</option>
                                  <option value="coach">Cuerpo Técnico</option>
                                </select>
                              </div>
                              <div className="grid grid-cols-2 gap-1.5">
                                <div>
                                  <label className="text-[10px] font-bold text-slate-400 block mb-1">Camiseta</label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={99}
                                    value={editJersey}
                                    onChange={(e) => setEditJersey(e.target.value)}
                                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white font-mono"
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] font-bold text-slate-400 block mb-1">Posición</label>
                                  <select
                                    value={editPosition}
                                    onChange={(e) => setEditPosition(e.target.value as MemberPosition)}
                                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-1.5 text-xs text-white"
                                  >
                                    <option value="GK">GK</option>
                                    <option value="DEF">DEF</option>
                                    <option value="MID">MID</option>
                                    <option value="FWD">FWD</option>
                                    <option value="STAFF">STAFF</option>
                                  </select>
                                </div>
                              </div>
                              <button
                                onClick={() => handleSaveMemberEdit(m)}
                                disabled={isBusy}
                                className="flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>Guardar</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Sent Invitations Tracker (DT) */}
                  {isCoachOrOwner && sentInvites.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-800">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                        Invitaciones Enviadas ({sentInvites.length})
                      </h4>
                      <div className="space-y-2">
                        {sentInvites.map((inv) => {
                          const matchedMember = members.find(
                            (m) =>
                              (inv.jerseyNumber > 0 && m.jerseyNumber === inv.jerseyNumber && m.role !== 'owner') ||
                              m.displayName.toLowerCase() === inv.playerName.toLowerCase()
                          );
                          const urls = buildInviteShareUrls(inv);
                          return (
                            <div
                              key={inv.id}
                              className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white flex items-center gap-2 flex-wrap">
                                  <span>{inv.playerName}</span>
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">
                                    {inv.intendedRole === 'coach' ? 'Staff' : `#${inv.jerseyNumber}`}
                                  </span>
                                  {matchedMember ? (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold">
                                      ✓ Unido
                                    </span>
                                  ) : (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold">
                                      Pendiente
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">{inv.email}</div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {matchedMember &&
                                  inv.intendedRole === 'coach' &&
                                  matchedMember.role !== 'coach' &&
                                  isOwner && (
                                    <button
                                      onClick={() => handleQuickRoleFix(matchedMember, 'coach')}
                                      className="px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold"
                                    >
                                      Activar Coach
                                    </button>
                                  )}
                                {!matchedMember && (
                                  <>
                                    <a
                                      href={urls.gmailUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-300 text-[11px] font-bold"
                                      title="Reenviar por Gmail"
                                    >
                                      Gmail
                                    </a>
                                    <button
                                      onClick={() => handleCopyText(inv.id, inv.magicLink)}
                                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[11px] font-bold"
                                    >
                                      {copiedLinkId === inv.id ? 'Copiado' : 'Enlace'}
                                    </button>
                                  </>
                                )}
                                <button
                                  onClick={() => handleDeleteSentInvite(inv.id)}
                                  className="p-1 rounded-lg text-slate-500 hover:text-rose-400"
                                  title="Quitar registro"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: Shared Playlists */}
              {activeSubTab === 'playlists' && (
                <div className="space-y-2">
                  {cloudPlaylists.length === 0 ? (
                    <div className="text-center py-8 text-xs text-slate-500 bg-slate-950/50 rounded-xl border border-dashed border-slate-800">
                      Cuando el entrenador sincronice un partido con playlists de charla técnica, aparecerán aquí para todo el equipo.
                    </div>
                  ) : (
                    cloudPlaylists.map((pl) => (
                      <div
                        key={pl.id}
                        className="bg-slate-950/75 border border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-extrabold text-white flex items-center gap-2">
                            <ListVideo className="w-4 h-4 text-cyan-400 shrink-0" />
                            <span className="truncate">{pl.name}</span>
                          </div>
                          {pl.description && (
                            <p className="text-[11px] text-slate-400 mt-0.5 truncate">{pl.description}</p>
                          )}
                        </div>
                        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 shrink-0">
                          {pl.clipIds.length} clips
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
