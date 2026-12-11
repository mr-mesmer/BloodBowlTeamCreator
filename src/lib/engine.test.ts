import { describe, expect, it } from 'vitest';
import { canBeTeamCaptain, catalog, getStar, getTeam, hasTeamCaptain } from './catalog';
import { calculateRoster, isStarEligible, isTeamCaptain, playerAdvancementCost } from './engine';
import { rosterToText } from './export';
import { RULE_PACK, getInducements, starSurcharge } from './rules';
import { createPlayer, createRoster, sanitizeRoster } from './state';
import type { RosterState } from './types';

function withPlayers(teamId: string, positionName: string, count: number): RosterState {
  const roster = createRoster(teamId);
  const team = getTeam(teamId);
  const position = team.positions.find((item) => item.name === positionName)!;
  roster.players = Array.from({ length: count }, () => createPlayer(position.id));
  return roster;
}

function errorIds(roster: RosterState) {
  return calculateRoster(roster).errors.map((error) => error.id);
}

describe('catalogue and tier budgets', () => {
  it('contains all 32 teams and exactly the 64 allowed stars', () => {
    expect(catalog.teams).toHaveLength(32);
    expect(catalog.stars).toHaveLength(64);
    expect(catalog.stars.filter((star) => star.group === 'veteran')).toHaveLength(30);
    expect(catalog.stars.filter((star) => star.group === 'legend')).toHaveLength(10);
    expect(catalog.stars.filter((star) => star.group === 'prospect')).toHaveLength(24);
    expect(getStar('griff-oberwald')?.group).toBe('legend');
  });

  it.each(catalog.teams.map((team) => [team.name, team.id, team.tier] as const))('uses the custom budget for %s', (_name, id, tier) => {
    const calc = calculateRoster(createRoster(id));
    const expected = RULE_PACK.tiers[tier - 1];
    expect(calc.baseTeamBudget).toBe(expected.teamBudget);
    expect(calc.baseSkillBudget).toBe(expected.skillGold);
  });

  it('assigns Amazon the tier 1 budgets', () => {
    expect(getTeam('amazon').tier).toBe(1);
    const calc = calculateRoster(createRoster('amazon'));
    expect(calc.baseTeamBudget).toBe(1080);
    expect(calc.baseSkillBudget).toBe(120);
  });

  it('assigns Old World Alliance the tier 2 budgets', () => {
    expect(getTeam('old-world-alliance').tier).toBe(2);
    const calc = calculateRoster(createRoster('old-world-alliance'));
    expect(calc.baseTeamBudget).toBe(1080);
    expect(calc.baseSkillBudget).toBe(150);
  });

  it('gives Dribl and Drull their distinct profiles', () => {
    const star = getStar('dribl-and-drull')!;
    const [dribl, drull] = star.members;
    expect([dribl.name, drull.name]).toEqual(['Dribl', 'Drull']);
    expect(dribl.skills).toContain('Sneaky Git');
    expect(dribl.skills).not.toContain('Stab');
    expect(drull.skills).toContain('Stab');
    expect(drull.skills).not.toContain('Sneaky Git');
  });

  it('uses the requested star surcharges', () => {
    expect(starSurcharge(1, 'prospect')).toBe(20);
    expect(starSurcharge(5, 'prospect')).toBe(20);
    expect(starSurcharge(6, 'prospect')).toBe(0);
    expect(starSurcharge(7, 'prospect')).toBe(0);
    expect(starSurcharge(1, 'veteran')).toBe(50);
    expect(starSurcharge(5, 'veteran')).toBe(50);
    expect(starSurcharge(6, 'veteran')).toBe(40);
    expect(starSurcharge(7, 'legend')).toBe(80);
    expect(starSurcharge(5, 'legend')).toBe(100);
  });
});

describe('contracts', () => {
  it.each([['diomed', 40, 20], ['neproxy', 50, 30]] as const)(
    'charges the updated hiring cost for %s', (coach, cost, skillGold) => {
      const roster = createRoster('human');
      const before = calculateRoster(roster);
      roster.coaches = [coach];
      const after = calculateRoster(roster);
      expect(after.teamBudget).toBe(before.teamBudget - cost);
      expect(after.skillBudget).toBe(before.skillBudget + skillGold);
      expect(after.freeAssistants).toBe(0);
    },
  );

  it('calculates the Necromantic Horror example with updated coach costs', () => {
    const roster = withPlayers('necromantic-horror', 'Zombie Lineman', 11);
    roster.sponsors = ['bugmans'];
    roster.coaches = ['br1ght', 'diomed'];
    const calc = calculateRoster(roster);
    expect(calc.teamBudget).toBe(1080);
    expect(calc.skillBudget).toBe(220);
    expect(calc.freeCheerleaders).toBe(0);
    expect(calc.freeAssistants).toBe(0);
  });

  it('does not add staff or charge extra Team Budget for contracts', () => {
    const roster = withPlayers('human', 'Human Lineman', 11);
    const before = calculateRoster(roster).teamCost;
    roster.sponsors = ['bugmans'];
    roster.coaches = ['br1ght'];
    expect(calculateRoster(roster).teamCost).toBe(before);
    expect(calculateRoster(roster).freeAssistants).toBe(0);
    expect(calculateRoster(roster).freeCheerleaders).toBe(0);
  });

  it('charges Prayers to Nuffle at the November 2026 cost of 25k', () => {
    const roster = withPlayers('human', 'Human Lineman', 11);
    const prayers = getInducements(getTeam('human')).find((item) => item.id === 'prayers');
    expect(prayers).toMatchObject({ cost: 25, max: 3 });
    const before = calculateRoster(roster).teamCost;
    roster.inducements = { ...roster.inducements, prayers: 2 };
    const after = calculateRoster(roster);
    expect(after.teamCost).toBe(before + 50);
    expect(after.errors).toEqual([]);
  });
});

describe('player advancement', () => {
  it('charges Primary, Secondary, Elite and stack surcharges correctly', () => {
    const blitzer = createPlayer(getTeam('human').positions.find((p) => p.name === 'Human Blitzer')!.id);
    blitzer.skills = [
      { skillId: 'guard', type: 'primary' },
      { skillId: 'mighty-blow', type: 'primary' },
    ];
    expect(playerAdvancementCost(blitzer)).toBe(70);

    const lineman = createPlayer(getTeam('human').positions.find((p) => p.name === 'Human Lineman')!.id);
    lineman.skills = [{ skillId: 'guard', type: 'secondary' }];
    expect(playerAdvancementCost(lineman)).toBe(50);
  });

  it('allows no more than three players with Secondary skills', () => {
    const roster = withPlayers('human', 'Human Lineman', 11);
    roster.players.slice(0, 4).forEach((player) => { player.skills = [{ skillId: 'guard', type: 'secondary' }]; });
    expect(errorIds(roster)).toContain('secondary-limit');
  });

  it('allows no more than three Primary stacks', () => {
    const roster = withPlayers('human', 'Human Lineman', 11);
    roster.players.slice(0, 4).forEach((player) => {
      player.skills = [{ skillId: 'block', type: 'primary' }, { skillId: 'sure-hands', type: 'primary' }];
    });
    expect(errorIds(roster)).toContain('stack-limit');
  });

  it('rejects a Secondary + Primary stack', () => {
    const roster = withPlayers('human', 'Human Lineman', 11);
    roster.players[0].skills = [{ skillId: 'guard', type: 'secondary' }, { skillId: 'block', type: 'primary' }];
    expect(errorIds(roster).some((id) => id.startsWith('stack-type-'))).toBe(true);
  });

  it('rejects a skill already present with a parameter in base skills', () => {
    const roster = withPlayers('goblin', "'Ooligan", 1);
    roster.players.push(...withPlayers('goblin', 'Goblin Lineman', 10).players);
    roster.players[0].skills = [{ skillId: 'dirty-player', type: 'primary' }];
    expect(errorIds(roster).some((id) => id.startsWith('skill-duplicate-'))).toBe(true);
  });

  it('requires the Throw Team-mate or Kick Team-mate Trait for Bullseye and Strong Arm', () => {
    const roster = withPlayers('orc', 'Orc Thrower', 11);
    roster.players[0].skills = [{ skillId: 'strong-arm', type: 'secondary' }];
    roster.players[1].skills = [{ skillId: 'bullseye', type: 'secondary' }];
    expect(errorIds(roster).filter((id) => id.startsWith('skill-prerequisite-'))).toHaveLength(2);
  });

  it('allows Bullseye on a position that has the Kick Team-mate Trait', () => {
    const roster = withPlayers('ogre', 'Ogre Blocker', 10);
    roster.players.push(...withPlayers('ogre', 'Ogre Runt Punter', 1).players);
    const punter = roster.players[10];
    punter.skills = [{ skillId: 'bullseye', type: 'primary' }];
    expect(errorIds(roster).some((id) => id.startsWith('skill-prerequisite-'))).toBe(false);
  });
});

describe('stars and combined roster limits', () => {
  it('counts both members of Grak & Crumbleberry toward the minimum', () => {
    const roster = withPlayers('human', 'Human Lineman', 9);
    roster.stars = [{ id: 'hire-1', starId: getStar('grak-and-crumbleberry')!.id }];
    const calc = calculateRoster(roster);
    expect(calc.starMemberCount).toBe(2);
    expect(calc.playerCount).toBe(11);
    expect(calc.valid).toBe(true);
  });

  it('prohibits Secondary and stacks for tiers 1–4 with stars', () => {
    const roster = withPlayers('human', 'Human Lineman', 11);
    roster.stars = [{ id: 'hire-1', starId: getStar('akhorne-the-squirrel')!.id }];
    roster.players[0].skills = [{ skillId: 'guard', type: 'secondary' }];
    expect(errorIds(roster)).toContain('star-skills');
  });

  it('allows them for tier 5 with stars', () => {
    const roster = withPlayers('chaos-chosen', 'Beastman Lineman', 11);
    roster.stars = [{ id: 'hire-1', starId: getStar('akhorne-the-squirrel')!.id }];
    roster.players[0].skills = [{ skillId: 'guard', type: 'secondary' }];
    const calc = calculateRoster(roster);
    expect(calc.errors).toEqual([]);
    expect(calc.valid).toBe(true);
  });

  it('prevents mixing a Legend with Veterans', () => {
    const roster = withPlayers('human', 'Human Lineman', 11);
    roster.stars = [
      { id: 'hire-1', starId: getStar('akhorne-the-squirrel')!.id },
      { id: 'hire-2', starId: getStar('griff-oberwald')!.id },
    ];
    expect(errorIds(roster)).toContain('star-mix');
  });

  it('allows mixed non-legends but limits their combined count', () => {
    const roster = createRoster('human');
    roster.stars = [
      { id: '1', starId: 'akhorne-the-squirrel' },
      { id: '2', starId: 'grombrindal' },
    ];
    expect(errorIds(roster)).not.toContain('star-mix');
    expect(calculateRoster(roster).starSurcharge).toBe(70);
    roster.stars.push({ id: '3', starId: 'helmut-wulf' });
    expect(errorIds(roster)).toContain('star-veterans');
    roster.stars = [{ id: '1', starId: 'griff-oberwald' }, { id: '2', starId: 'grombrindal' }];
    expect(errorIds(roster)).toContain('star-mix');
    roster.stars = [{ id: '1', starId: 'griff-oberwald' }, { id: '2', starId: 'jordell-freshbreeze' }];
    expect(errorIds(roster)).toContain('star-legend');
  });

  it('excludes only Dwarf teams from Squigmobile eligibility', () => {
    const star = getStar('da-red-gobbo-s-squigmobile')!;
    expect(isStarEligible(star, getTeam('dwarf'), createRoster('dwarf'))).toBe(false);
    expect(isStarEligible(star, getTeam('chaos-dwarf'), createRoster('chaos-dwarf'))).toBe(true);
  });

  it('respects league-based star access', () => {
    const roster = withPlayers('goblin', 'Goblin Lineman', 11);
    const kreek = getStar('kreek-rustgouger')!;
    expect(isStarEligible(kreek, getTeam('goblin'), roster)).toBe(false);
    roster.league = 'Underworld Challenge';
    expect(isStarEligible(kreek, getTeam('goblin'), roster)).toBe(true);
  });
});

describe('budgets and positional validation', () => {
  it('reports a Skill Gold overage independently of Team Budget', () => {
    const roster = withPlayers('human', 'Human Lineman', 11);
    roster.players.slice(0, 3).forEach((player) => {
      player.skills = [{ skillId: 'block', type: 'primary' }, { skillId: 'sure-hands', type: 'primary' }];
    });
    const calc = calculateRoster(roster);
    expect(calc.advancementCost).toBe(180);
    expect(calc.skillRemaining).toBe(-10);
    expect(errorIds(roster)).toContain('skill-budget');
    expect(errorIds(roster)).not.toContain('team-budget');
    expect(calc.valid).toBe(false);
  });

  it('reports a Team Budget overage independently of Skill Gold', () => {
    const roster = withPlayers('human', 'Human Lineman', 11);
    roster.staff.rerolls = 8;
    roster.inducements.chef = 1;
    const calc = calculateRoster(roster);
    expect(calc.teamCost).toBe(1250);
    expect(calc.teamRemaining).toBe(-150);
    expect(errorIds(roster)).toContain('team-budget');
    expect(errorIds(roster)).not.toContain('skill-budget');
  });

  it('enforces positional maxima', () => {
    const roster = withPlayers('human', 'Human Lineman', 8);
    const position = getTeam('human').positions.find((item) => item.name === 'Human Blitzer')!;
    roster.players.push(...Array.from({ length: 3 }, () => createPlayer(position.id)));
    expect(errorIds(roster)).toContain(`limit-${position.id}`);
  });

  it('enforces shared Big Guy limits', () => {
    const roster = withPlayers('chaos-chosen', 'Beastman Lineman', 11);
    const team = getTeam('chaos-chosen');
    for (const name of ['Troll', 'Ogre']) {
      roster.players.push(createPlayer(team.positions.find((position) => position.name === name)!.id));
    }
    expect(errorIds(roster)).toContain('big-guys');
  });
});

describe('team captain', () => {
  it('is enabled only for Human and Orc teams and excludes Big Guys', () => {
    const captainTeams = catalog.teams.filter((team) => hasTeamCaptain(team)).map((team) => team.id).sort();
    expect(captainTeams).toEqual(['human', 'orc']);

    const human = getTeam('human');
    expect(canBeTeamCaptain(human, human.positions.find((p) => p.name === 'Human Blitzer')!)).toBe(true);
    expect(canBeTeamCaptain(human, human.positions.find((p) => p.name === 'Halfling Hopeful')!)).toBe(true);
    expect(canBeTeamCaptain(human, human.positions.find((p) => p.name === 'Ogre')!)).toBe(false);

    const orc = getTeam('orc');
    expect(canBeTeamCaptain(orc, orc.positions.find((p) => p.name === 'Big Un Blocker')!)).toBe(true);
    expect(canBeTeamCaptain(orc, orc.positions.find((p) => p.name === 'Goblin Lineman')!)).toBe(true);
    expect(canBeTeamCaptain(orc, orc.positions.find((p) => p.name === 'Troll')!)).toBe(false);
  });

  it.each([
    ['human', 'Human Blitzer', 'Human Lineman', 'mighty-blow'],
    ['orc', 'Big Un Blocker', 'Orc Lineman', 'juggernaut'],
  ] as const)('grants free Pro for %s without costing budgets, Secondary, or stack slots', (teamId, captainPos, fillerPos, secondSkill) => {
    const roster = withPlayers(teamId, fillerPos, 10);
    const team = getTeam(teamId);
    const captain = createPlayer(team.positions.find((p) => p.name === captainPos)!.id);
    captain.skills = [{ skillId: 'guard', type: 'primary' }, { skillId: secondSkill, type: 'primary' }];
    roster.players.unshift(captain);
    const before = calculateRoster(roster);

    roster.captainId = captain.id;
    const after = calculateRoster(roster);

    expect(isTeamCaptain(roster, team, captain)).toBe(true);
    expect(after.valid).toBe(true);
    expect(after.teamCost).toBe(before.teamCost);
    expect(after.skillCost).toBe(before.skillCost);
    expect(after.advancementCost).toBe(before.advancementCost);
    expect(after.secondaryCount).toBe(0);
    expect(after.stackCount).toBe(1);
  });

  it('does not trigger the Tier 1-4 star player stack restriction via free Pro', () => {
    const roster = withPlayers('human', 'Human Lineman', 10);
    roster.captainId = roster.players[0].id;
    roster.players[0].skills = [{ skillId: 'block', type: 'primary' }];
    roster.stars = [{ id: 'hire-1', starId: getStar('akhorne-the-squirrel')!.id }];
    const calc = calculateRoster(roster);
    expect(calc.stackCount).toBe(0);
    expect(calc.errors).toEqual([]);
    expect(calc.valid).toBe(true);
  });

  it('rejects buying duplicate Pro on the Team Captain', () => {
    const roster = withPlayers('orc', 'Orc Lineman', 11);
    const captain = roster.players[0];
    roster.captainId = captain.id;
    captain.skills = [{ skillId: 'pro', type: 'primary' }];
    const calc = calculateRoster(roster);
    expect(calc.errors.map((e) => e.id)).toContain(`skill-duplicate-${captain.id}-pro`);
    expect(calc.errors.find((e) => e.id === `skill-duplicate-${captain.id}-pro`)?.text).toContain('Team Captain');
  });

  it.each([
    ['human', 'Ogre', 'Human Lineman'],
    ['orc', 'Troll', 'Orc Lineman'],
  ] as const)('rejects nominating %s %s (Big Guy) as Team Captain', (teamId, bigGuyName, fillerPos) => {
    const roster = withPlayers(teamId, fillerPos, 10);
    const bigGuy = createPlayer(getTeam(teamId).positions.find((p) => p.name === bigGuyName)!.id);
    roster.players.push(bigGuy);
    roster.captainId = bigGuy.id;
    expect(errorIds(roster)).toContain('captain-big-guy');
    expect(isTeamCaptain(roster, getTeam(teamId), bigGuy)).toBe(false);
  });

  it('rejects missing player or Star Player as Team Captain and non-captain teams', () => {
    const human = withPlayers('human', 'Human Lineman', 10);
    human.stars = [{ id: 'hire-star', starId: 'akhorne-the-squirrel' }];
    human.captainId = 'hire-star';
    expect(errorIds(human)).toContain('captain-missing');

    human.captainId = 'non-existent';
    expect(errorIds(human)).toContain('captain-missing');

    const amazon = withPlayers('amazon', getTeam('amazon').positions[0].name, 11);
    amazon.captainId = amazon.players[0].id;
    expect(errorIds(amazon)).toContain('captain-access');
  });

  it('sanitizes captainId safely on load and exports captain to text', () => {
    const human = withPlayers('human', 'Human Lineman', 10);
    const ogre = createPlayer(getTeam('human').positions.find((p) => p.name === 'Ogre')!.id);
    human.players.push(ogre);

    const legacy = { ...human } as Record<string, unknown>;
    delete legacy.captainId;
    expect(sanitizeRoster(legacy).captainId).toBeNull();

    human.captainId = ogre.id;
    expect(sanitizeRoster(human).captainId).toBeNull();

    human.captainId = human.players[0].id;
    human.players[0].name = 'Griff Jr';
    expect(sanitizeRoster(human).captainId).toBe(human.players[0].id);

    const text = rosterToText(human);
    expect(text).toContain('Team Captain: #1 Griff Jr · Human Lineman (Pro, free)');
    expect(text).toContain('1. Griff Jr · Human Lineman [Team Captain] · 50k');
    expect(text).toContain('Pro (Team Captain, free)');

    const amazon = withPlayers('amazon', getTeam('amazon').positions[0].name, 11);
    amazon.captainId = amazon.players[0].id;
    expect(sanitizeRoster(amazon).captainId).toBeNull();
  });
});
