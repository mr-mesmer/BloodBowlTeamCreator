import { useMemo, useState } from 'react';
import { Check, Crown, Search, Sparkles, X } from 'lucide-react';
import { catalog, normalizeBaseSkill, normalizeName } from '../lib/catalog';
import { addedSkillCost, isTeamCaptain, playerAdvancementCost } from '../lib/engine';
import { CATEGORY_NAMES, RULE_PACK } from '../lib/rules';
import type { AddedSkill, Position, RosterCalculations, RosterPlayer, RosterState } from '../lib/types';
import { Modal } from './UI';

export function SkillModal({ player, position, roster, calc, onSave, onClose }: {
  player: RosterPlayer;
  position: Position;
  roster: RosterState;
  calc: RosterCalculations;
  onSave: (playerId: string, skills: AddedSkill[]) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<AddedSkill[]>(player.skills);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'primary' | 'secondary'>('primary');
  const captain = isTeamCaptain(roster, calc.team, player);
  const positionBaseSkills = useMemo(() => new Set(position.skills.map(normalizeBaseSkill)), [position]);
  const baseSkills = useMemo(() => {
    const skills = new Set(positionBaseSkills);
    if (captain) skills.add('pro');
    return skills;
  }, [positionBaseSkills, captain]);
  const selectedIds = new Set(selected.map((item) => item.skillId));
  const restrictedByStars = roster.stars.length > 0 && calc.team.tier <= 4;
  const otherSecondaryCount = calc.secondaryCount - (player.skills.some((item) => item.type === 'secondary') ? 1 : 0);
  const otherStackCount = calc.stackCount - (player.skills.length > 1 ? 1 : 0);
  const prospectiveCost = playerAdvancementCost({ ...player, skills: selected });

  const canAdd = (skillId: string, type: 'primary' | 'secondary') => {
    const skill = catalog.skills.find((item) => item.id === skillId);
    if (!skill || baseSkills.has(normalizeName(skill.name)) || selectedIds.has(skillId)) return false;
    // Designer’s Commentary, November 2026: Bullseye and Strong Arm require
    // the Throw Team-mate or Kick Team-mate Trait.
    const normalized = normalizeName(skill.name);
    if ((normalized === 'bullseye' || normalized === 'strongarm') &&
      !baseSkills.has('throwteammate') && !baseSkills.has('kickteammate')) return false;
    if (selected.length >= 2) return false;
    if (selected.length > 0 && type === 'secondary') return false;
    if (selected.some((item) => item.type === 'secondary')) return false;
    if (type === 'secondary' && restrictedByStars) return false;
    if (type === 'secondary' && otherSecondaryCount >= RULE_PACK.maxSecondary) return false;
    if (selected.length === 1 && restrictedByStars) return false;
    if (selected.length === 1 && otherStackCount >= RULE_PACK.maxStacks) return false;
    return true;
  };

  const toggle = (skillId: string, type: 'primary' | 'secondary') => {
    if (selectedIds.has(skillId)) {
      setSelected((items) => items.filter((item) => item.skillId !== skillId));
    } else if (canAdd(skillId, type)) {
      setSelected((items) => [...items, { skillId, type }]);
    }
  };

  const renderSkills = (type: 'primary' | 'secondary') => {
    const access = type === 'primary' ? position.primary : position.secondary;
    const normalizedQuery = normalizeName(query);
    const skills = catalog.skills.filter((skill) => access.includes(skill.category) &&
      (!normalizedQuery || normalizeName(skill.name).includes(normalizedQuery)));
    if (!skills.length) return <div className="skill-empty">No skills found. Try a different query.</div>;
    return skills.map((skill) => {
      const isSelected = selectedIds.has(skill.id);
      const normalized = normalizeName(skill.name);
      const isCaptainPro = captain && normalized === 'pro' && !positionBaseSkills.has('pro');
      const isBase = positionBaseSkills.has(normalized);
      const needsTeamMate = (normalized === 'bullseye' || normalized === 'strongarm') &&
        !baseSkills.has('throwteammate') && !baseSkills.has('kickteammate');
      const enabled = isSelected || canAdd(skill.id, type);
      const cost = addedSkillCost({ skillId: skill.id, type });
      return (
        <button key={`${type}-${skill.id}`} className={`skill-option ${isSelected ? 'selected' : ''}`} disabled={!enabled} onClick={() => toggle(skill.id, type)}>
          <span className={`category-dot category-${skill.category.toLowerCase()}`}>{skill.category}</span>
          <span className="skill-option-copy"><strong>{skill.name}{skill.elite && <em title="Elite: +10k">ELITE</em>}</strong><small>{CATEGORY_NAMES[skill.category]} · {type === 'primary' ? 'Primary' : 'Secondary'}{isCaptainPro ? ' · free via Team Captain' : isBase ? ' · already known' : needsTeamMate ? ' · requires Throw/Kick Team-mate' : ''}</small></span>
          <span className="skill-option-cost">{isSelected ? <Check size={17} /> : isCaptainPro ? 'Free' : `${cost}k`}</span>
        </button>
      );
    });
  };

  return (
    <Modal title={position.name} onClose={onClose} wide>
      <div className="skill-modal-summary">
        <div><span>Primary</span><strong>{position.primary.join(' · ') || '—'}</strong></div>
        <div><span>Secondary</span><strong>{position.secondary.join(' · ') || '—'}</strong></div>
        <div><span>Cost</span><strong>{prospectiveCost}k</strong></div>
      </div>

      <div className={`selected-skills ${selected.length === 0 ? 'empty' : ''}`}>
        {selected.length === 0 ? <span>Select one skill or a stack of two Primary skills.</span> : selected.map((added, index) => {
          const skill = catalog.skills.find((item) => item.id === added.skillId)!;
          return <button key={added.skillId} onClick={() => toggle(added.skillId, added.type)} title="Remove skill"><span>{index + 1}</span>{skill.name}<small>{added.type === 'primary' ? 'P' : 'S'}{skill.elite ? ' · Elite' : ''}</small><X size={14} /></button>;
        })}
        {selected.length === 2 && <span className="stack-note"><Sparkles size={14} /> Stack: +{RULE_PACK.stackSurcharge}k</span>}
      </div>

      {captain && <div className="inline-alert warning captain-alert"><Crown size={14} /><span>Team Captain grants <strong>Pro</strong> for free (+0k, does not count as a stack or Secondary).</span></div>}
      {restrictedByStars && <div className="inline-alert warning">Tier 1–4 teams with stars may not take Secondary skills or stacks.</div>}

      <div className="skill-toolbar">
        <div className="segmented-control">
          <button className={tab === 'primary' ? 'active' : ''} onClick={() => setTab('primary')}>Primary <span>{position.primary.join('')}</span></button>
          <button className={tab === 'secondary' ? 'active' : ''} onClick={() => setTab('secondary')}>Secondary <span>{position.secondary.join('')}</span></button>
        </div>
        <label className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search skills" /></label>
      </div>
      <div className="skill-options-grid">{renderSkills(tab)}</div>
      <div className="skill-modal-footer">
        <div className="skill-limits"><span>Secondary: <b>{calc.secondaryCount}/{RULE_PACK.maxSecondary}</b></span><span>Stacks: <b>{calc.stackCount}/{RULE_PACK.maxStacks}</b></span><span>Elite: <b>+10k</b></span></div>
        <div className="modal-actions"><button className="button button-ghost" onClick={onClose}>Cancel</button><button className="button button-primary" onClick={() => { onSave(player.id, selected); onClose(); }}>Save · {prospectiveCost}k</button></div>
      </div>
    </Modal>
  );
}
