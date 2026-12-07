import { starGroupLabel } from './rules';
import { getPosition, getSkill, getStar, hasTeamCaptain } from './catalog';
import { calculateRoster, isTeamCaptain } from './engine';
import { COACHES, SPONSORS, getInducements, starSurcharge } from './rules';
import type { RosterState } from './types';

export const k = (value: number) => `${value}k`;

export function rosterToText(roster: RosterState) {
  const calc = calculateRoster(roster);
  const captainIndex = hasTeamCaptain(calc.team)
    ? roster.players.findIndex((player) => isTeamCaptain(roster, calc.team, player))
    : -1;
  const captainPlayer = captainIndex >= 0 ? roster.players[captainIndex] : undefined;
  const captainPosition = captainPlayer ? getPosition(calc.team, captainPlayer.positionId) : undefined;
  const captainLine = captainPlayer && captainPosition
    ? `Team Captain: #${captainIndex + 1} ${captainPlayer.name ? `${captainPlayer.name} · ` : ''}${captainPosition.name} (Pro, free)`
    : '';
  const lines: string[] = [
    (roster.name || 'Untitled').toUpperCase(),
    `${calc.team.name} · Tier ${calc.team.tier} · ${roster.league}`,
    roster.coach ? `Coach: ${roster.coach}` : '',
    `Players: ${calc.playerCount} · Team Budget: ${calc.teamCost}/${calc.teamBudget}k · Skill Gold: ${calc.skillCost}/${calc.skillBudget}k`,
    captainLine,
    '',
    'PLAYERS',
  ];
  roster.players.forEach((player, index) => {
    const position = getPosition(calc.team, player.positionId);
    if (!position) return;
    const captain = isTeamCaptain(roster, calc.team, player);
    const baseSkills = captain ? [...position.skills, 'Pro (Team Captain, free)'] : position.skills;
    const added = player.skills.map((item) => {
      const skill = getSkill(item.skillId);
      return skill ? `${skill.name} (${item.type === 'primary' ? 'P' : 'S'}${skill.elite ? ', Elite' : ''})` : '';
    }).filter(Boolean).join(', ');
    lines.push(`${index + 1}. ${player.name || '—'} · ${position.name}${captain ? ' [Team Captain]' : ''} · ${position.cost}k`);
    lines.push(`   ${baseSkills.join(', ') || 'No base skills'}${added ? ` + ${added}` : ''}`);
  });
  if (roster.stars.length) {
    lines.push('', 'STAR PLAYERS');
    roster.stars.forEach((hire) => {
      const star = getStar(hire.starId);
      if (star) lines.push(`★ ${star.name} · ${starGroupLabel(star.group)} · ${star.cost}k + ${starSurcharge(calc.team.tier, star.group)}k SG`);
    });
  }
  lines.push('', 'SIDELINE');
  lines.push(`Re-rolls: ${roster.staff.rerolls}; Apothecary: ${roster.staff.apothecary}; Assistant coaches: ${roster.staff.assistants}+${calc.freeAssistants}; Cheerleaders: ${roster.staff.cheerleaders}+${calc.freeCheerleaders}; Dedicated fans: ${roster.staff.fans}`);
  const selectedInducements = getInducements(calc.team).filter((item) => (roster.inducements[item.id] ?? 0) > 0);
  if (selectedInducements.length) {
    lines.push('', 'INDUCEMENTS');
    selectedInducements.forEach((item) => lines.push(`${item.name} ×${roster.inducements[item.id]}`));
  }
  const sponsors = SPONSORS.filter((item) => roster.sponsors.includes(item.id));
  const coaches = COACHES.filter((item) => roster.coaches.includes(item.id));
  if (sponsors.length) lines.push('', `Sponsors: ${sponsors.map((item) => item.name).join(', ')}`);
  if (coaches.length) lines.push(`Star Coaches: ${coaches.map((item) => item.name).join(', ')}`);
  lines.push('', calc.valid ? '✓ Roster is legal' : `Errors: ${calc.errors.map((error) => error.text).join(' | ')}`);
  return lines.filter((line, index) => line !== '' || lines[index - 1] !== '').join('\n');
}

export function downloadJson(roster: RosterState) {
  const blob = new Blob([JSON.stringify(roster, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `${safeFilename(roster.name)}.json`);
}

export function downloadText(roster: RosterState) {
  const blob = new Blob([rosterToText(roster)], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, `${safeFilename(roster.name)}.txt`);
}

function safeFilename(value: string) {
  return (value || 'blood-bowl-roster').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
