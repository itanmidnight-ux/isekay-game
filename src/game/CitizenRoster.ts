import type { NpcDef } from '../data/types';

const FIRST_NAMES = ['Mara', 'Tovin', 'Sera', 'Bren', 'Lysa', 'Daren', 'Nima', 'Orin', 'Kaia', 'Rufus', 'Elin', 'Tarek', 'Yuna', 'Fenn', 'Iria', 'Milo'];
const FAMILY_NAMES = ['Valebrook', 'Piedralba', 'de la Bruma', 'Robleclaro', 'Vientoazul', 'Herrerío', 'Solaz', 'Rocafirme', 'Hojaluna', 'del Río'];
const AGES = [52, 12, 22, 16, 35] as const;
const ROLES: NpcDef['role'][] = ['guard', 'villager', 'adventurer', 'villager', 'guard'];
const TITLES = ['Guardia de la puerta', 'Vecina del barrio', 'Aventurero local', 'Artesana del pueblo', 'Guardia de patrulla'];

function townHash(value: string) {
  let hash = 7;
  for (const char of value) hash = Math.imul(hash, 31) + char.charCodeAt(0) | 0;
  return hash >>> 0;
}

function raceForTown(townId: string): NpcDef['race'] {
  if (townId === 'kharun') return 'enano';
  if (townId === 'villa_elfica' || townId === 'pueblo_rio') return 'elfo';
  if (townId === 'ciudad_ceniza' || townId === 'bastion_vacio') return 'demonio';
  if (townId === 'fangoria') return 'semihumano';
  return 'humano';
}

/** Stable local resident profile; generated residents remain talkable and saveable. */
export function createAmbientCitizen(townId: string, index: number, position: [number, number]): NpcDef {
  const salt = townHash(townId);
  const slot = ((Math.floor(index) % ROLES.length) + ROLES.length) % ROLES.length;
  const role = ROLES[slot];
  const age = AGES[slot];
  const race = raceForTown(townId);
  const skin = race === 'demonio' ? '#a86c75' : race === 'enano' ? '#c99172' : race === 'elfo' ? '#efd0b5' : race === 'semihumano' ? '#bd8e71' : '#e8c19a';
  const hairColor = age >= 50 ? '#a7a4a0' : slot % 2 ? '#4a2f22' : '#2b2230';
  const outfitColor = role === 'guard' ? '#536981' : role === 'adventurer' ? '#5a4a6b' : race === 'demonio' ? '#593247' : '#4a5a67';
  return {
    id: `${townId}_aldeano_${index}`,
    name: `${FIRST_NAMES[(salt + index * 7) % FIRST_NAMES.length]} ${FAMILY_NAMES[(salt * 3 + index * 11) % FAMILY_NAMES.length]}`,
    title: TITLES[slot], age, race, role,
    personality: role === 'guard' ? 'Atento a la seguridad de los viajeros y vecinos.'
      : role === 'adventurer' ? 'Prudente, trabajador y siempre dispuesto a preparar el siguiente contrato.'
        : 'Conoce a sus vecinos y participa en la vida cotidiana del asentamiento.',
    story: `Nació en ${townId} y cumple su rutina diaria entre el hogar, el trabajo y las calles del asentamiento.`,
    town: townId, home: [...position], work: [...position], schedule: [],
    appearance: {
      sex: index % 2 ? 'female' : 'male', age, height: age < 14 ? 0.78 : age < 18 ? 0.9 : 1,
      build: 1, skin, hairStyle: index % 3, hairColor,
      eyeColor: race === 'demonio' ? '#e65677' : race === 'elfo' ? '#9fe8ff' : '#4aa8ff',
      face: 0, outfit: index % 2 ? 1 : 0, outfitColor, voice: 0,
    },
    services: [], dialogue: 'ambient_citizen', relationStart: 0,
  };
}
