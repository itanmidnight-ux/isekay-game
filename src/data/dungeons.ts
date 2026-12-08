export type DungeonTheme = 'cave' | 'ruin' | 'forest' | 'fire' | 'ice' | 'dark' | 'mine';

export interface DungeonDef {
  id: string;
  name: string;
  level: number;
  floors: number;
  theme: DungeonTheme;
  enemies: string[];
  boss: string;
}

/** Guaridas del mundo abierto. Cada una genera varios pisos reales y un jefe. */
export const DUNGEONS: Record<string, DungeonDef> = {
  cueva_lobos: { id: 'cueva_lobos', name: 'Cueva de los Lobos', level: 5, floors: 3, theme: 'cave', enemies: ['lobo_salvaje', 'slime_verde'], boss: 'lobo_alfa' },
  cripta_lino: { id: 'cripta_lino', name: 'Cripta de los Tejedores', level: 7, floors: 2, theme: 'ruin', enemies: ['esqueleto', 'slime_azul'], boss: 'esqueleto_guerrero' },
  galeria_cobre: { id: 'galeria_cobre', name: 'Galería del Cobre', level: 10, floors: 3, theme: 'mine', enemies: ['goblin_guerrero', 'arania_gigante'], boss: 'goblin_chaman' },
  ruinas_vael: { id: 'ruinas_vael', name: 'Ruinas de Vael', level: 9, floors: 3, theme: 'ruin', enemies: ['esqueleto', 'goblin_scout'], boss: 'esqueleto_guerrero' },
  templo_raices: { id: 'templo_raices', name: 'Templo de las Raíces', level: 18, floors: 4, theme: 'forest', enemies: ['arania_gigante', 'goblin_chaman'], boss: 'bosque_sombra_alfa' },
  fangoria_arena: { id: 'fangoria_arena', name: 'Arena de Fangoria', level: 28, floors: 3, theme: 'ruin', enemies: ['oso_caverna', 'lobo_sombra'], boss: 'campeon_fangoria' },
  abismo_bestia: { id: 'abismo_bestia', name: 'Abismo de la Bestia', level: 38, floors: 4, theme: 'dark', enemies: ['lobo_sombra', 'pantera_nocturna'], boss: 'bestia_abismo' },
  guarida_dragon: { id: 'guarida_dragon', name: 'Guarida del Dragón Escarlata', level: 42, floors: 4, theme: 'fire', enemies: ['elemental_fuego', 'orco_guerrero'], boss: 'dragon_joven' },
  tumba_faraon: { id: 'tumba_faraon', name: 'Tumba del Faraón Olvidado', level: 28, floors: 4, theme: 'ruin', enemies: ['esqueleto', 'bandido_alto'], boss: 'no_muerto_rey' },
  torre_visir: { id: 'torre_visir', name: 'Torre del Visir Malakar', level: 55, floors: 4, theme: 'dark', enemies: ['demonio_hechicero', 'espectro_alto'], boss: 'visir_malakar' },
  trono_demonio: { id: 'trono_demonio', name: 'Trono del Señor Demonio', level: 60, floors: 5, theme: 'dark', enemies: ['demonio_menor', 'demonio_elite'], boss: 'senor_demonio' },
  minas_profundas: { id: 'minas_profundas', name: 'Minas Profundas', level: 22, floors: 4, theme: 'mine', enemies: ['golem_piedra', 'orco_guerrero'], boss: 'jefe_orco' },
  torre_aeterna: { id: 'torre_aeterna', name: 'Torre Aeterna', level: 48, floors: 5, theme: 'dark', enemies: ['espectro', 'elemental_agua'], boss: 'demonio_menor' },
  corazon_maldito: { id: 'corazon_maldito', name: 'Corazón del Bosque Maldito', level: 32, floors: 4, theme: 'forest', enemies: ['espectro', 'arania_gigante'], boss: 'espiritu_bosque' },
  caverna_hielo: { id: 'caverna_hielo', name: 'Caverna de Hielo Eterno', level: 40, floors: 4, theme: 'ice', enemies: ['lobo_alfa', 'elemental_agua'], boss: 'dragon_mediano' },
  coliseo: { id: 'coliseo', name: 'Coliseo de las Llanuras', level: 16, floors: 3, theme: 'ruin', enemies: ['goblin_guerrero', 'orco_guerrero'], boss: 'orco_elite' },
  fortaleza_ambar: { id: 'fortaleza_ambar', name: 'Fortaleza del Ámbar', level: 26, floors: 3, theme: 'ruin', enemies: ['bandido_alto', 'golem_piedra'], boss: 'orco_elite' },
  mina_bruma: { id: 'mina_bruma', name: 'Galerías de la Bruma', level: 36, floors: 3, theme: 'mine', enemies: ['oso_caverna', 'pantera_nocturna', 'golem_piedra'], boss: 'bestia_abismo' },
};

export function dungeonById(id?: string) { return id ? DUNGEONS[id] : undefined; }
