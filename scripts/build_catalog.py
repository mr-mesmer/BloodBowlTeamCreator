#!/usr/bin/env python3
"""Build the compact factual BB2025 catalogue used by the roster builder.

Source data: protoLabsAI/bloodbowl-plugin (MIT), which transcribes
bloodbowlbase.ru. Slann is supplemented from the public BB2025 roster reference.
The rule pack itself is maintained separately in src/lib/rules.ts.
"""
from __future__ import annotations
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path('/tmp/bbplugin/data')
META = Path('/tmp/bbtc_meta.json')
OUT = ROOT / 'src' / 'data' / 'catalog.json'

rosters = json.loads((SOURCE / 'rosters.json').read_text())
skill_source = json.loads((SOURCE / 'skills.json').read_text())['skills']
meta = json.loads(META.read_text()) if META.exists() else {}

TIER_NAMES = {
    1: ['Amazon', 'Orc', 'Wood Elf'],
    2: ['Old World Alliance', 'Skaven', 'Underworld Denizens'],
    3: ['Dark Elf', 'High Elf', 'Human', 'Lizardmen', 'Shambling Undead', 'Vampire', 'Snotling'],
    4: ['Elven Union', 'Necromantic Horror', 'Night Goblin', 'Norse', 'Nurgle', 'Tomb Kings'],
    5: ['Chaos Chosen', 'Chaos Dwarf', 'Dwarf', 'Imperial Nobility', 'Slann'],
    6: ['Black Orc', 'Bretonnian', 'Chaos Renegades', 'Gnome', 'Goblin', 'Halfling', 'Khorne'],
    7: ['Ogre'],
}
TEAM_TIER = {name: tier for tier, names in TIER_NAMES.items() for name in names}
BIG_GUY_LIMITS = {
    'Chaos Chosen': 1,
    'Chaos Renegades': 3,
    'Night Goblin': 1,
    'Old World Alliance': 1,
    'Underworld Denizens': 1,
}
FAVOURED = {
    'Chaos Chosen': ['Undivided', 'Hashut', 'Khorne', 'Nurgle', 'Slaanesh', 'Tzeentch'],
    'Chaos Renegades': ['Undivided', 'Khorne', 'Nurgle', 'Slaanesh', 'Tzeentch'],
}
TEAM_SLUG_OVERRIDES = {
    'Black Orc': 'black-orc', 'Chaos Chosen': 'chaos-chosen',
    'Chaos Dwarf': 'chaos-dwarf', 'Chaos Renegades': 'chaos-renegade',
    'Dark Elf': 'dark-elf', 'Elven Union': 'elven-union', 'High Elf': 'high-elf',
    'Imperial Nobility': 'imperial-nobility', 'Necromantic Horror': 'necromantic-horror',
    'Old World Alliance': 'old-world-alliance', 'Shambling Undead': 'shambling-undead',
    'Tomb Kings': 'tomb-kings', 'Underworld Denizens': 'underworld-denizens',
    'Wood Elf': 'wood-elf',
}
LEGENDS = ['Bomber Dribblesnot', 'Cindy Piewhistle', "Da Red Gobbo's Squigmobile", 'Estelle la Veneaux', 'Griff Oberwald', 'Hakflem Skuttlespike', "H'thark the Unstoppable", 'Jordell Freshbreeze', 'Skitter Stab-Stab', 'Skrorg Snowpelt']
PROSPECTS = ['Akhorne The Squirrel', 'Barik Farblast', 'Fungus the Loon', 'Gloriel Summerbloom', 'Grashnak Blackhoof', 'Gretchen Wächter', 'Grim Ironjaw', 'Guffle Pusmaw', 'Helmut Wulf', 'Josef Bugman', 'Kiroth Krakeneye', 'Max Spleenripper', 'Puggy Baconbreath', 'Rashnak Backstabber', 'Rodney Roachbait', 'Rowana Forestfoot', 'Rumbelow Sheepskin', 'Scrappa Sorehead', 'Skrull Halfheight', 'Swiftvine Glimmershard', 'The Black Gobbo', 'Willow Rosebark', 'Withergrasp Doubledrool', 'Zzharg Madeye']
VETERANS = ['Anqi Panqi', 'Bilerot Vomitflesh', "Boa Kon'ssstriktr", 'Captain Karina von Riesz', 'Count Luthor von Drakenborg', 'Deeproot Strongbranch', 'Dribl and Drull', 'Eldril Sidewinder', 'Glart Smashrip', 'Glotl Stop', 'Grak and Crumbleberry', 'Grombrindal', "Ivan 'the Animal' Deathshroud", 'Ivar Eriksson', 'Jeremiah Kool', 'Karla von Kill', 'Kreek Rustgouger', 'Lord Borak the Despoiler', 'Maple Highgrove', "Morg 'n' Thorg", 'Nobbla Blackwart', 'Ripper Bolgrot', 'Roxanna Darknail', 'Scyla Anfingrimm', 'The Mighty Zug', 'The Swift Twins', 'Thorsson Stoutmead', 'Varag Ghoul-Chewer', 'Wilhelm Chaney', 'Zolcath the Zoat']
DISPLAY_NAMES = {
    'Akhorne The Squirrel': 'Akhorne the Squirrel',
    'Captain Karina von Riesz': 'Cpt Karina von Riesz',
    'Grak and Crumbleberry': 'Grak & Crumbleberry',
    'The Swift Twins': 'Lucien & Valen Swift',
}
CATEGORY_CODES = {
    'Agility': 'A', 'Devious': 'D', 'General': 'G',
    'Mutation': 'M', 'Passing': 'P', 'Strength': 'S',
}

def slug(value: str) -> str:
    value = value.replace('ä', 'a').replace('ö', 'o').replace('ü', 'u')
    return re.sub(r'[^a-z0-9]+', '-', value.lower()).strip('-')

def cost(value: str | int | None) -> int:
    if value is None:
        return 0
    return int(re.sub(r'\D', '', str(value)))

def title(value: str) -> str:
    small = {'and', 'of', 'the', 'on', 'in', 'a', 'to'}
    words = value.lower().split(' ')
    return ' '.join(w if i and w in small else w[:1].upper() + w[1:] for i, w in enumerate(words))

skills = {}
for raw in skill_source.values():
    if raw.get('kind') != 'Skill' or raw.get('category') not in CATEGORY_CODES:
        continue
    name = title(raw['name'])
    skills[slug(name)] = {
        'id': slug(name), 'name': name,
        'category': CATEGORY_CODES[raw['category']],
        'elite': bool(raw.get('elite')),
    }

teams = []
for raw in rosters['teams']:
    name = raw['name']
    team_slug = slug(name)
    positions = []
    for index, p in enumerate(raw['positionals']):
        positions.append({
            'id': f'{team_slug}-{index}',
            'name': p['position'].rstrip('*'),
            'role': p.get('role', ''),
            'max': int(p['qty'].split('-')[-1]),
            'cost': cost(p['cost']),
            'stats': {k: p[k] for k in ['MA', 'ST', 'AG', 'PA', 'AV']},
            'skills': p.get('skills', []),
            'primary': [c for c in p.get('primary', []) if c != '-'],
            'secondary': [c for c in p.get('secondary', []) if c != '-'],
            'bigGuy': p['position'].endswith('*'),
        })
    bbtc = meta.get(TEAM_SLUG_OVERRIDES.get(name, team_slug), {})
    leagues = bbtc.get('leagues') or raw.get('league') or []
    leagues = ['Elven Kingdoms League' if x == 'Elven Kingdom League' else x for x in leagues]
    special = list(raw.get('special_rules') or [])
    if name in FAVOURED:
        special = [x for x in special if not x.startswith('Favoured of')]
    special = [x.split(' (Chaos Clash)')[0] if x.startswith('Favoured of') else x for x in special]
    teams.append({
        'id': team_slug, 'name': name, 'tier': TEAM_TIER[name],
        'positions': positions, 'rerollCost': cost(raw['reroll_cost']),
        'apothecary': 'Apothecary' in raw.get('staff', {}),
        'leagues': leagues, 'specialRules': special,
        'favouredOptions': FAVOURED.get(name, []),
        'maxBigGuys': BIG_GUY_LIMITS.get(name),
        'source': raw.get('source'),
    })

# Slann is a NAF legacy roster and is not part of the 30-team source catalogue.
if not any(t['name'] == 'Slann' for t in teams):
    slann_positions = [
        ('Slann Lineman', 'Lineman, Lizardman', 16, 60, ['6','3','3+','4+','9+'], ['Pogo'], ['G'], ['A','S']),
        ('Slann Catcher', 'Catcher, Lizardman', 2, 80, ['7','2','2+','3+','8+'], ['Diving Catch','On the Ball','Pogo','Very Long Legs'], ['A','G'], ['P','S']),
        ('Slann Blitzer', 'Blitzer, Lizardman', 2, 100, ['7','3','3+','4+','9+'], ['Diving Tackle','Hit and Run','Jump Up','Pogo'], ['A','G','S'], ['P']),
        ('Kroxigor', 'Big Guy, Lizardman', 1, 140, ['6','5','5+','6+','10+'], ['Bone Head','Loner (4+)','Mighty Blow','Prehensile Tail','Thick Skull'], ['S'], ['A','G']),
    ]
    positions = []
    for index, (name, role, maximum, price, stats, base, primary, secondary) in enumerate(slann_positions):
        positions.append({
            'id': f'slann-{index}', 'name': name, 'role': role, 'max': maximum,
            'cost': price, 'stats': dict(zip(['MA','ST','AG','PA','AV'], stats)),
            'skills': base, 'primary': primary, 'secondary': secondary, 'bigGuy': 'Big Guy' in role,
        })
    teams.append({
        'id': 'slann', 'name': 'Slann', 'tier': 5, 'positions': positions,
        'rerollCost': 50, 'apothecary': True, 'leagues': ['Lustrian Superleague'],
        'specialRules': [], 'favouredOptions': [], 'maxBigGuys': None,
        'source': 'https://www.thenaf.net/wp-content/uploads/2026/01/NAF-Regulations-for-Tournaments-2026.pdf',
    })

# Night Goblin is supplemented manually so regeneration keeps it even if the
# source catalogue does not carry this roster.
if not any(t['name'] == 'Night Goblin' for t in teams):
    night_goblin_positions = [
        ('Night Goblin Lineman', 'Goblin, Lineman', 16, 45, ['6','2','3+','4+','8+'], ['Dodge','Right Stuff','Shadowing','Stunty','Taunt'], ['A','D'], ['G','P','S']),
        ('Squig Herder', 'Goblin, Special', 2, 55, ['6','2','3+','5+','8+'], ['Dodge','Disturbing Presence','Fend','Squig Restraint','Stunty'], ['A','D'], ['G','P','S']),
        ('Squig Hopper', 'Goblin, Special, Squig', 2, 80, ['7','3','3+','4+','8+'], ['Dodge','Jump Up','Monstrous Mouth','Pogo','Squig Rage'], ['A','D'], ['G','P','S']),
        ('Squig Wrangler', 'Goblin, Special, Squig', 2, 70, ['3','7','3+','-','8+'], ['Ball & Chain','No Ball','Squig Rage','Stunty'], ['D','S'], ['A','G']),
        ('Cave Squig', 'Special, Squig', 2, 85, ['6','4','3+','-','9+'], ['Frenzy','Jump Up','Monstrous Mouth','No Ball','Pogo','Squig Rage'], [], ['A','D','G','S']),
        ('Trained Troll', 'Big Guy, Troll', 1, 115, ['4','5','5+','5+','10+'], ['Always Hungry','Mighty Blow','Projectile Vomit','Really Stupid','Regeneration','Throw Team-mate'], ['S'], ['A','G','P']),
    ]
    positions = []
    for index, (name, role, maximum, price, stats, base, primary, secondary) in enumerate(night_goblin_positions):
        positions.append({
            'id': f'night-goblin-{index}', 'name': name, 'role': role, 'max': maximum,
            'cost': price, 'stats': dict(zip(['MA','ST','AG','PA','AV'], stats)),
            'skills': base, 'primary': primary, 'secondary': secondary, 'bigGuy': 'Big Guy' in role,
        })
    teams.append({
        'id': 'night-goblin', 'name': 'Night Goblin', 'tier': 4, 'positions': positions,
        'rerollCost': 70, 'apothecary': True, 'leagues': ['Underworld Challenge'],
        'specialRules': ['Bribery and Corruption'], 'favouredOptions': [], 'maxBigGuys': 1,
        'source': 'https://bloodbowlbase.ru/bb2025/teams/Night_Goblin/',
    })

source_stars = {s['name']: s for s in rosters['stars']}
source_stars["Da Red Gobbo's Squigmobile"] = {
    'name': "Da Red Gobbo's Squigmobile", 'cost': '200K',
    'plays_for': ['Any team except a Dwarf team'],
    'members': [{'name': "Da Red Gobbo's Squigmobile", 'role': 'Big Guy, Goblin, Special',
        'stats': {'MA': '5', 'ST': '6', 'AG': '5+', 'PA': '-', 'AV': '10+'},
        'skills': ['Bombardier', 'Break Tackle', 'Dirty Player', 'Hail Mary Pass', 'Hatred (Dwarf)', 'Juggernaut', 'Loner (4+)', 'Mighty Blow', 'No Ball', 'Secret Weapon', 'Stand Firm'],
        'special_rules': ['Have a Present, Ya Git']}],
    'source': 'https://bloodbowlbase.ru/bb2025/starplayers/Da_Red_Gobbos_Squigmobile/',
}
missing = [n for n in VETERANS + LEGENDS + PROSPECTS if n not in source_stars]
assert not missing, f'Missing star players: {missing}'
stars = []
for group, names in [('veteran', VETERANS), ('legend', LEGENDS), ('prospect', PROSPECTS)]:
    for name in names:
        raw = source_stars[name]
        stars.append({
            'id': slug(name), 'name': DISPLAY_NAMES.get(name, name), 'group': group,
            'cost': cost(raw['cost']), 'playsFor': raw.get('plays_for', []),
            'members': [{
                'name': m['name'], 'role': m.get('role', ''),
                'stats': m['stats'], 'skills': m.get('skills', []),
                'specialRules': m.get('special_rules', []),
            } for m in raw['members']],
            'source': raw.get('source'),
        })

# Designer’s Commentary, November 2026 errata (applied on top of the source
# catalogue so regeneration keeps them; most entries are idempotent because
# the source already carries some of them).
# https://assets.warhammer-community.com/eng_09-12_blood_bowl_faq_errata_designers_commentary_nov26-98nwzpmdtj-rdvqbkuvbg.pdf
def _position(team_id: str, name: str) -> dict:
    return next(p for t in teams if t['id'] == team_id for p in t['positions'] if p['name'] == name)


def _add_skill(position: dict, skill: str) -> None:
    if skill not in position['skills']:
        position['skills'].append(skill)
        position['skills'].sort()


def _add_category(position: dict, key: str, category: str) -> None:
    if category not in position[key]:
        position[key].append(category)
        position[key].sort()


def _remove_category(position: dict, key: str, category: str) -> None:
    if category in position[key]:
        position[key].remove(category)


catcher = _position('bretonnian', 'Bretonnian Knight Catcher')
catcher['cost'] = 90
_add_skill(catcher, 'Hit and Run')

grail = _position('bretonnian', 'Grail Knight')
grail['cost'] = 100
grail['stats']['ST'] = '4'

deathroller = _position('dwarf', 'Deathroller')
deathroller['cost'] = 120
_add_category(deathroller, 'secondary', 'A')

_add_category(_position('dwarf', 'Dwarf Runner'), 'secondary', 'A')

big_un = _position('orc', 'Big Un Blocker')
_remove_category(big_un, 'primary', 'G')
_add_category(big_un, 'secondary', 'G')

renegade_ogre = _position('chaos-renegades', 'Ogre')
renegade_ogre['skills'] = ['Loner (3+)' if s == 'Loner (4+)' else s for s in renegade_ogre['skills']]
_add_skill(renegade_ogre, 'Mighty Blow')

for team_id in ('human', 'imperial-nobility', 'old-world-alliance'):
    _remove_category(_position(team_id, 'Ogre'), 'secondary', 'M')

_position('old-world-alliance', 'Halfling Hopeful')['max'] = 3
_add_skill(_position('old-world-alliance', 'Altern Forest Treeman'), 'Loner (4+)')
_position('orc', 'Goblin Lineman')['stats']['PA'] = '4+'

# The source catalogue duplicates Dribl’s profile for both members; the two
# Skinks are distinct players (Drull is the Stab specialist).
dribl_and_drull = next(s for s in stars if s['id'] == 'dribl-and-drull')
dribl_and_drull['members'][0]['name'] = 'Dribl'
dribl_and_drull['members'][1]['name'] = 'Drull'
dribl_and_drull['members'][1]['skills'] = ['Dodge', 'Loner (4+)', 'Sidestep', 'Stab', 'Stunty']

catalog = {
    'edition': 'BB2025',
    'teams': sorted(teams, key=lambda t: (t['tier'], t['name'])),
    'skills': sorted(skills.values(), key=lambda s: (s['category'], s['name'])),
    'stars': stars,
}
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')
print(f'Wrote {OUT}: {len(teams)} teams, {len(skills)} skills, {len(stars)} allowed stars')
assert len(teams) == 32
assert len(stars) == 64
