import { useState } from 'react';
import { AlertCircle, Check, ChevronDown } from 'lucide-react';
import { hasTeamCaptain } from '../lib/catalog';
import { isTeamCaptain } from '../lib/engine';
import type { RosterCalculations, RosterState } from '../lib/types';
import { Progress } from './UI';

export function BudgetCards({ calc }: { calc: RosterCalculations }) {
  const cards = [
    { label: 'Team Budget', value: calc.teamCost, max: calc.teamBudget, remaining: calc.teamRemaining, tone: 'green' as const },
    { label: 'Skill Gold', value: calc.skillCost, max: calc.skillBudget, remaining: calc.skillRemaining, tone: 'orange' as const },
  ];
  return (
    <div className="budget-grid" aria-label="Team budgets">
      {cards.map((card) => (
        <section className={`budget-card ${card.value > card.max ? 'over' : ''}`} key={card.label}>
          <div className="budget-card-top">
            <span className="budget-label">{card.label}</span>
            <strong>{card.value}<small>k / {card.max}k</small></strong>
          </div>
          <Progress value={card.value} max={card.max} tone={card.tone} />
          <div className="budget-notes">{card.value > card.max ? `Over by ${card.value - card.max}k` : `${card.remaining}k remaining`}</div>
        </section>
      ))}
    </div>
  );
}

export function ValidationBar({ calc, roster }: { calc: RosterCalculations; roster: RosterState }) {
  const [open, setOpen] = useState(false);
  if (calc.valid) {
    const showCaptain = hasTeamCaptain(calc.team);
    const captainIndex = showCaptain ? roster.players.findIndex((player) => isTeamCaptain(roster, calc.team, player)) : -1;
    const captainSummary = showCaptain
      ? ` · ${captainIndex >= 0 ? `Captain #${String(captainIndex + 1).padStart(2, '0')}` : 'No captain'}`
      : '';
    return <div className="validation-bar valid"><Check size={15} /><strong>Roster ready</strong><span>{calc.playerCount} players{captainSummary} · Secondary {calc.secondaryCount}/3 · stacks {calc.stackCount}/3</span></div>;
  }
  return (
    <div className={`validation-bar invalid ${open ? 'open' : ''}`}>
      <button onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <AlertCircle size={15} /><strong>Review roster</strong><span>{calc.errors[0]?.text}</span><ChevronDown size={14} />
      </button>
      {open && <ul>{calc.errors.map((error) => <li key={error.id}>{error.text}</li>)}</ul>}
    </div>
  );
}
