import { describe, expect, it } from 'vitest';
import { createRoster } from './state';
import { decodeRoster, encodeRoster } from './share';

function legacyBase64(roster: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(roster));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('roster share links', () => {
  it('round-trips roster configuration, including Unicode text', () => {
    const roster = createRoster('human');
    roster.name = 'Vienna – Rookies';
    roster.coach = 'Jürgen';
    roster.players = [{
      id: 'player-1',
      positionId: 'human-lineman',
      name: 'Müller',
      skills: [{ skillId: 'block', type: 'primary' }],
    }];
    roster.staff.fans = 4;
    roster.inducements = { keg: 1 };
    roster.sponsors = ['sponsor-one'];

    const encoded = encodeRoster(roster);
    const decoded = decodeRoster(encoded);

    expect(encoded).toMatch(/^~[A-Za-z0-9$+-]+$/);
    expect(decoded?.name).toBe(roster.name);
    expect(decoded?.coach).toBe(roster.coach);
    expect(decoded?.teamId).toBe(roster.teamId);
    expect(decoded?.players[0]).toMatchObject({
      positionId: 'human-lineman', name: 'Müller', skills: [{ skillId: 'block', type: 'primary' }],
    });
    expect(decoded?.staff.fans).toBe(4);
    expect(decoded?.inducements).toEqual({ keg: 1 });
    expect(decoded?.sponsors).toEqual(['sponsor-one']);
  });

  it('produces a substantially shorter link than the previous JSON Base64 format', () => {
    const roster = createRoster('human');
    roster.players = Array.from({ length: 16 }, (_, index) => ({
      id: `player-12345678-1234-1234-1234-${String(index).padStart(12, '0')}`,
      positionId: 'human-lineman',
      name: index % 2 ? `Player ${index}` : '',
      skills: index % 3 ? [{ skillId: 'block', type: 'primary' as const }] : [],
    }));

    expect(encodeRoster(roster).length).toBeLessThan(legacyBase64(roster).length * 0.6);
  });

  it('can still open links created with the previous Base64 format', () => {
    const roster = createRoster('human');
    roster.name = 'Older shared roster';
    expect(decodeRoster(legacyBase64(roster))?.name).toBe(roster.name);
  });

  it('rejects malformed payloads without throwing', () => {
    expect(decodeRoster('not-a-valid-roster!')).toBeNull();
    expect(decodeRoster('~broken-payload')).toBeNull();
  });
});
