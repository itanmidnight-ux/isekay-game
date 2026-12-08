import type { Appearance, ElementKey, PlayerSave, SkillDef, StatKey } from '../data/types';
import { SKILLS, SCHOOLS } from '../data/skills';
import { defaultAppearance, defaultStats } from '../core/Save';

export interface CreatorState {
  name: string;
  appearance: Appearance;
  affinity: ElementKey;
  difficulty: PlayerSave['difficulty'];
  skills: string[];
  talents: string[];
  passives: string[];
  blessings: string[];
  sealedGift?: boolean;
}

export interface CreatorTalent {
  id: string;
  name: string;
  desc: string;
  stat: StatKey;
  value: number;
}

export const TALENTS: CreatorTalent[] = [
  { id: 'talento_vitalidad', name: 'Corazón de Hierro', desc: '+10 Vitalidad', stat: 'vit', value: 10 },
  { id: 'talento_fuerza', name: 'Músculo de Piedra', desc: '+8 Fuerza', stat: 'str', value: 8 },
  { id: 'talento_destreza', name: 'Reflejos Relámpago', desc: '+8 Destreza', stat: 'dex', value: 8 },
  { id: 'talento_inteligencia', name: 'Mente Lúcida', desc: '+8 Inteligencia', stat: 'int', value: 8 },
  { id: 'talento_sabiduria', name: 'Sabio del Alba', desc: '+8 Sabiduría', stat: 'wis', value: 8 },
  { id: 'talento_agilidad', name: 'Paso del Viento', desc: '+8 Agilidad', stat: 'agi', value: 8 },
];

export const PASSIVES = [
  { id: 'pasiva_agilidad', name: 'Agilidad Natural', desc: 'Aumenta la evasión y velocidad de ataque.' },
  { id: 'pasiva_resistencia', name: 'Resistencia Elemental', desc: 'Reduce el daño elemental recibido.' },
  { id: 'pasiva_inteligencia', name: 'Conocimiento Arcano', desc: 'Mejora el maná y la eficiencia de hechizos.' },
  { id: 'pasiva_voluntad', name: 'Voluntad Férrea', desc: 'Resiste el control mental.' },
  { id: 'pasiva_destreza', name: 'Dardos Precisos', desc: 'Mejora el daño a distancia.' },
  { id: 'pasiva_fuerza_bruta', name: 'Músculo Pétreo', desc: 'Aumenta vitalidad y carga.' },
];

export const BLESSINGS = [
  { id: 'bendicion_fuego', name: 'Aliento del Alba', desc: 'Los ataques de fuego hacen un 15% más de daño.', element: 'fire' },
  { id: 'bendicion_hielo', name: 'Calma Invernal', desc: 'Los ataques de hielo ralentizan un 10% más.', element: 'ice' },
  { id: 'bendicion_rayo', name: 'Destello Violeta', desc: 'Los hechizos de rayo consumen 10% menos maná.', element: 'lightning' },
  { id: 'bendicion_sombra', name: 'Sombra Amiga', desc: 'Las habilidades oscuras afinan su daño.', element: 'dark' },
  { id: 'bendicion_naturaleza', name: 'Danza de las Hojas', desc: 'La naturaleza cura 10% más.', element: 'nature' },
  { id: 'bendicion_espacio', name: 'Paso Dimensional', desc: 'Reduce el coste de maná de los hechizos.', element: 'space' },
];

/** Puntos disponibles durante la creación del personaje. */
export const BASIC_SKILL_POINTS = 2;
export const ADVANCED_SKILL_POINTS = 0;

const ADVANCED_TAGS = new Set(['advanced', 'powerful', 'ultimate']);

/** Habilidades de nivel inicial: cada una cuesta un punto del bloque básico. */
export const BASIC_SKILL_POOL: SkillDef[] = SKILLS.filter(skill => skill.tags?.includes('basic'));

/** Pasivas de nivel inicial, disponibles como habilidades opcionales del bloque básico. */
export const PASSIVE_SKILL_POOL: SkillDef[] = SKILLS.filter(skill => skill.tags?.includes('passive'));

/** Especializaciones de alto nivel; cada una cuesta un punto avanzado. */
export const ADVANCED_SKILL_POOL: SkillDef[] = SKILLS.filter(skill =>
  skill.reqLevel >= 10 || skill.tags?.some(tag => ADVANCED_TAGS.has(tag)),
);

/**
 * Clasifica una habilidad sin mutar estado. Las pasivas y utilitarias de nivel
 * inicial se consideran parte del bloque básico cuando se eligen.
 */
export function skillPool(id: string): 'basic' | 'advanced' | 'passive' {
  const skill = SKILLS.find(candidate => candidate.id === id);
  if (!skill) return 'passive';
  if (skill.reqLevel >= 10 || skill.tags?.some(tag => ADVANCED_TAGS.has(tag))) return 'advanced';
  if (skill.tags?.includes('passive')) return 'passive';
  if (skill.tags?.includes('basic')) return 'basic';
  return 'passive';
}

/** Devuelve los puntos restantes de ambos bloques de creación. */
export function creatorPointsLeft(creator: { skills: string[] }): { basic: number; advanced: number } {
  let basicUsed = 0;
  let advancedUsed = 0;

  for (const id of creator.skills) {
    if (!SKILLS.some(skill => skill.id === id)) continue;
    const pool = skillPool(id);
    if (pool === 'advanced') advancedUsed += 1;
    else basicUsed += 1;
  }

  return {
    basic: Math.max(0, BASIC_SKILL_POINTS - basicUsed),
    advanced: Math.max(0, ADVANCED_SKILL_POINTS - advancedUsed),
  };
}

export function createCreatorState(): CreatorState {
  return {
    name: 'Astra', appearance: defaultAppearance(), affinity: 'fire', difficulty: 'normal',
    skills: [], talents: [], passives: [], blessings: [],
  };
}

export function creatorToPlayer(state: CreatorState): PlayerSave {
  const stats = defaultStats();
  for (const talent of TALENTS) if (state.talents.includes(talent.id)) stats[talent.stat] += talent.value;

  const skills = state.skills
    .filter(id => SKILLS.some(skill => skill.id === id))
    .map(id => ({ id, rank: 1, xp: 0 }));

  return {
    name: state.name.trim() || 'Astra', appearance: state.appearance, affinity: state.affinity,
    difficulty: state.difficulty, level: 1, xp: 0, stats, freePoints: 5 + state.talents.length * 2,
    skillPoints: 0, skills,
    equipped: { weapon: { id: 'espada_oxidada', qty: 1 } },
    inventory: [
      { id: 'pocion_menor', qty: 3 }, { id: 'pan_duro', qty: 2 }, { id: 'racion_viajero', qty: 1 },
      { id: 'hierba_curativa', qty: 3 }, { id: 'mineral_hierro', qty: 2 }, { id: 'mapa_aldoria', qty: 1 },
    ],
    gold: 120, hp: 120, mp: 60, position: [0, 2, 14], rotation: 0,
    guildRank: 0, guildXp: 0, guildId: '',
    factions: [
      { id: 'aventureros', rep: 0, rank: 0, joined: false },
      { id: 'magos', rep: 0, rank: 0, joined: false },
      { id: 'comerciantes', rep: 0, rank: 0, joined: false },
      { id: 'cazadores', rep: 0, rank: 0, joined: false },
      { id: 'guardia', rep: 0, rank: 0, joined: false },
      { id: 'ladrones', rep: 0, rank: 0, joined: false },
      { id: 'demonios', rep: 0, rank: 0, joined: false },
    ],
    quests: { active: [], completed: [], failed: [] }, relations: [], companions: [],
    discovered: ['aldoria'], codex: [], playTime: 0, day: 1, hour: 8,
    blessings: [...state.blessings], talents: [...state.talents], passives: [...state.passives],
    deaths: 0, kills: 0, unlockedRecipes: ['r_pocion_menor', 'r_pan_duro', 'r_espada_oxidada'],
    ownedHomes: [], story: 'prologue', flags: state.sealedGift ? ['sealed_gift'] : [],
  };
}

export function starterSkills() {
  return BASIC_SKILL_POOL;
}

export function schoolSkills(school: string) {
  return SKILLS.filter(skill => skill.school === school);
}

export { SCHOOLS };

/** The chosen affinity determines a private ability without advertising it to NPCs. */
export function awakenSealedGift(player: Pick<PlayerSave, 'level' | 'affinity' | 'skills' | 'flags'>) {
  if (player.level < 12 || !player.flags.includes('sealed_gift') || player.flags.includes('sealed_gift_awakened')) return;
  const choices: Partial<Record<ElementKey, string>> = {
    fire: 'ataque_fuego_intenso', ice: 'toque_helado', water: 'corriente_agua', earth: 'onda_impacto',
    wind: 'rafaga_viento', light: 'sanacion_mayor', dark: 'cortada_sombra',
  };
  const id = choices[player.affinity] ?? 'escudo_arcano';
  const skill = SKILLS.find(candidate => candidate.id === id)!;
  const known = player.skills.find(candidate => candidate.id === id);
  if (known) known.rank = Math.min(skill.maxRank, known.rank + 1);
  else player.skills.push({ id, rank: 2, xp: 0 });
  player.flags.push('sealed_gift_awakened');
  return skill;
}
