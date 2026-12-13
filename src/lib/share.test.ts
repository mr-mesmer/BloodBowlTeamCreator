import { describe, expect, it } from 'vitest';
import { createRoster } from './state';
import { decodeRoster, encodeRoster } from './share';

describe('roster share links', () => {
  it('round-trips the complete roster, including Unicode text', () => {
    const roster = createRoster('human');
    roster.name = 'Vienna – Rookies';
    roster.coach = 'Jürgen';
    roster.players = [{
      id: 'player-1',
      positionId: 'human-lineman',
      name: 'Müller',
      skills: [{ skillId: 'block', type: 'primary' }],
    }];

    const encoded = encodeRoster(roster);
    const decoded = decodeRoster(encoded);

    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decoded?.name).toBe(roster.name);
    expect(decoded?.coach).toBe(roster.coach);
    expect(decoded?.players).toEqual(roster.players);
  });

  it('rejects malformed payloads without throwing', () => {
    expect(decodeRoster('not-a-valid-roster!')).toBeNull();
  });
});
