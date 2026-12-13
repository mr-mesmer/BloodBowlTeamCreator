import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { sanitizeRoster } from './state';
import type { RosterState } from './types';

// Version 2 stores only user-controlled data. IDs/timestamps and verbose JSON keys
// are reconstructed on load, then the compact tuple is LZ-compressed for the URL.
const COMPACT_PREFIX = '~';

type CompactPlayer = [positionId: string, name: string, skills: Array<[skillId: string, type: 0 | 1]>];
type CompactRoster = [
  2,
  teamId: string,
  name: string,
  coach: string,
  league: string,
  favoured: string,
  captainIndex: number,
  players: CompactPlayer[],
  stars: string[],
  staff: [number, number, number, number, number],
  inducements: Array<[string, number]>,
  sponsors: string[],
  coaches: string[],
];

function compactRoster(roster: RosterState): CompactRoster {
  return [
    2,
    roster.teamId,
    roster.name,
    roster.coach,
    roster.league,
    roster.favoured,
    roster.players.findIndex((player) => player.id === roster.captainId),
    roster.players.map((player) => [
      player.positionId,
      player.name,
      player.skills.map((skill) => [skill.skillId, skill.type === 'secondary' ? 1 : 0]),
    ]),
    roster.stars.map((hire) => hire.starId),
    [roster.staff.rerolls, roster.staff.apothecary, roster.staff.assistants, roster.staff.cheerleaders, roster.staff.fans],
    Object.entries(roster.inducements).filter(([, count]) => count > 0),
    roster.sponsors,
    roster.coaches,
  ];
}

function expandCompactRoster(data: unknown): RosterState {
  if (!Array.isArray(data) || data[0] !== 2) throw new Error('Unsupported compact roster.');
  const compact = data as CompactRoster;
  const players = Array.isArray(compact[7]) ? compact[7] : [];
  const captainIndex = Number.isInteger(compact[6]) ? compact[6] : -1;
  return sanitizeRoster({
    version: 1,
    teamId: compact[1],
    name: compact[2],
    coach: compact[3],
    league: compact[4],
    favoured: compact[5],
    captainId: captainIndex >= 0 && captainIndex < players.length ? `share-player-${captainIndex}` : null,
    players: players.map((player, index) => ({
      id: `share-player-${index}`,
      positionId: player[0],
      name: player[1],
      skills: player[2].map(([skillId, type]) => ({ skillId, type: type === 1 ? 'secondary' : 'primary' })),
    })),
    stars: (compact[8] ?? []).map((starId, index) => ({ id: `share-star-${index}`, starId })),
    staff: {
      rerolls: compact[9]?.[0],
      apothecary: compact[9]?.[1],
      assistants: compact[9]?.[2],
      cheerleaders: compact[9]?.[3],
      fans: compact[9]?.[4],
    },
    inducements: Object.fromEntries(compact[10] ?? []),
    sponsors: compact[11] ?? [],
    coaches: compact[12] ?? [],
  });
}

/** Compact, compressed, URL-safe payload. The '~' marks the new format. */
export function encodeRoster(roster: RosterState): string {
  return `${COMPACT_PREFIX}${compressToEncodedURIComponent(JSON.stringify(compactRoster(roster)))}`;
}

/** Decode new compact links and retain compatibility with older Base64 links. */
export function decodeRoster(payload: string): RosterState | null {
  if (!payload) return null;
  try {
    if (payload.startsWith(COMPACT_PREFIX)) {
      const json = decompressFromEncodedURIComponent(payload.slice(COMPACT_PREFIX.length));
      if (!json) return null;
      return expandCompactRoster(JSON.parse(json));
    }

    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - base64.length % 4) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return sanitizeRoster(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

export function getSharedRosterFromLocation(): RosterState | null {
  if (typeof window === 'undefined') return null;
  return decodeRoster(window.location.hash.slice(1));
}

export function getRosterShareUrl(roster: RosterState): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.href.split('#')[0]}#${encodeRoster(roster)}`;
}
