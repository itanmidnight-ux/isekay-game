import type { RegionDef } from './types';
import { ALDORIA_SETTLEMENTS } from './aldoriaSettlements';

export interface PoiDef {
  id: string; name: string; kind: 'town' | 'dungeon' | 'camp' | 'shrine' | 'boss' | 'portal' | 'chest' | 'ruin';
  region: string; pos: [number, number]; level: number;
  dungeon?: string; desc: string;
}

export const REGIONS: RegionDef[] = [
  {
    id: 'aldoria', name: 'Reino de Aldoria', subtitle: 'El corazón de los hombres',
    center: [0, 0], radius: 535, biome: 'temperate', color: 0x6fa84a, accent: 0xd8b46a,
    danger: 1, level: [1, 12], music: 'town', weather: ['clear', 'rain', 'fog', 'storm'],
    enemies: ['slime_verde', 'slime_azul', 'lobo_cachorro', 'goblin_pelele', 'lobo_salvaje', 'goblin_scout'],
    town: 'aldoria', desc: 'Llanuras fértiles, caminos de piedra y la gran capital amurallada. El lugar donde comienza toda leyenda.',
  },
  {
    id: 'bosque_ancestral', name: 'Bosque Ancestral', subtitle: 'Donde los árboles recuerdan',
    center: [-900, -120], radius: 420, biome: 'forest', color: 0x2d5f3a, accent: 0x9fe8c0,
    danger: 3, level: [10, 26], music: 'forest', weather: ['clear', 'fog', 'rain'],
    enemies: ['lobo_salvaje', 'arania_gigante', 'jabali_salvaje', 'goblin_chaman', 'goblin_scout'],
    town: 'villa_elfica', desc: 'Un océano de copas milenarias. Los elfos vigilan cada sendero y la magia empapa el aire.',
  },
  {
    id: 'montanas_dragon', name: 'Montañas del Dragón', subtitle: 'Los picos que tocan el cielo',
    center: [60, -1080], radius: 430, biome: 'mountain', color: 0x6b6f7a, accent: 0xffb46a,
    danger: 7, level: [30, 50], music: 'mountain', weather: ['clear', 'snow', 'storm'],
    enemies: ['orco_guerrero', 'golem_piedra', 'elemental_fuego', 'dragon_joven'],
    desc: 'Cumbres nevadas, corrientes termales y guaridas de dragones. Solo los fuertes regresan.',
  },
  {
    id: 'desierto_ruinas', name: 'Desierto de las Ruinas', subtitle: 'Ecos de una era olvidada',
    center: [1020, 280], radius: 420, biome: 'desert', color: 0xd9b26a, accent: 0xffe0a0,
    danger: 5, level: [20, 38], music: 'desert', weather: ['clear', 'storm', 'fog'],
    enemies: ['esqueleto', 'arania_gigante', 'bandido', 'golem_piedra'],
    town: 'puesto_sol', desc: 'Dunas infinitas cubren templos sepultados. El viento susurra nombres que nadie recuerda.',
  },
  {
    id: 'imperio_demoniaco', name: 'Imperio Demoníaco', subtitle: 'Bajo un cielo de ceniza',
    center: [980, -880], radius: 430, biome: 'volcanic', color: 0x4a2a34, accent: 0xff4a2a,
    danger: 9, level: [45, 65], music: 'dark', weather: ['clear', 'storm', 'magic_storm'],
    enemies: ['senor_demonio', 'espectro', 'elemental_fuego', 'orco_guerrero'],
    town: 'ciudad_ceniza', desc: 'Ríos de magma, torres de obsidiana y una corte que lleva milenios tramando su venganza.',
  },
  {
    id: 'reino_enano', name: 'Reino de los Enanos', subtitle: 'Forjado bajo la piedra',
    center: [-1020, 620], radius: 400, biome: 'mountain', color: 0x7a6b5a, accent: 0xffa53a,
    danger: 4, level: [15, 32], music: 'mountain', weather: ['clear', 'snow', 'fog'],
    enemies: ['golem_piedra', 'orco_guerrero', 'arania_gigante', 'bandido'],
    town: 'kharun', desc: 'Ciudades talladas en la roca, hornos que nunca se apagan y secretos de acero antiguo.',
  },
  {
    id: 'islas_flotantes', name: 'Archipiélago de las Islas Flotantes', subtitle: 'Fragmentos de un mundo roto',
    center: [1420, -560], radius: 380, biome: 'sky', color: 0x8fd8ff, accent: 0xffffff,
    danger: 8, level: [38, 58], music: 'field', weather: ['clear', 'magic_storm', 'storm'],
    enemies: ['espectro', 'elemental_fuego', 'espiritu_bosque', 'golem_piedra'],
    desc: 'Islas suspendidas por magia antigua, unidas por puentes de luz. Dicen que aquí cayó una diosa.',
  },
  {
    id: 'bosque_maldito', name: 'Bosque Maldito', subtitle: 'La noche que nunca termina',
    center: [-580, 900], radius: 400, biome: 'swamp', color: 0x2a3b2e, accent: 0x8a4dff,
    danger: 6, level: [25, 45], music: 'dark', weather: ['fog', 'rain', 'magic_storm'],
    enemies: ['espectro', 'esqueleto', 'arania_gigante', 'espiritu_bosque'],
    desc: 'Árboles retorcidos, niebla que susurra y almas atrapadas entre raíces. Ningún camino dura.',
  },
  {
    id: 'tierras_congeladas', name: 'Tierras Congeladas', subtitle: 'El silencio blanco',
    center: [-300, 1360], radius: 420, biome: 'snow', color: 0xcfd8e6, accent: 0x9fe8ff,
    danger: 7, level: [35, 55], music: 'snow', weather: ['snow', 'storm', 'fog'],
    enemies: ['lobo_alfa', 'golem_piedra', 'elemental_fuego', 'espectro'],
    town: 'refugio_escarcha', desc: 'Tundras sin fin, auroras de hielo y criaturas que cazan en la ventisca.',
  },
  {
    id: 'llanuras_aventureros', name: 'Llanuras de los Aventureros', subtitle: 'Donde se forjan las leyendas',
    center: [620, 780], radius: 400, biome: 'plains', color: 0x8ab84a, accent: 0xfff4b8,
    danger: 3, level: [8, 22], music: 'field', weather: ['clear', 'rain', 'storm'],
    enemies: ['slime_verde', 'lobo_salvaje', 'goblin_scout', 'bandido'],
    town: 'campamento', desc: 'Tiendas de campaña, campos de entrenamiento y aventureros comparando cicatrices.',
  },
  {
    id: 'ciudades_comerciales', name: 'Ciudades Comerciales', subtitle: 'Oro, seda y secretos',
    center: [1160, 1120], radius: 420, biome: 'temperate', color: 0xc8a860, accent: 0xfff0b0,
    danger: 2, level: [5, 18], music: 'town', weather: ['clear', 'rain'],
    enemies: ['bandido', 'slime_verde', 'lobo_salvaje'],
    town: 'porto_oro', desc: 'Caravanas, mercados flotantes y gremios que compran cualquier cosa… o a cualquiera.',
  },
  {
    id: 'reino_bestia', name: 'Reino de las Bestias', subtitle: 'Garras bajo los robles',
    center: [-640, -760], radius: 420, biome: 'forest', color: 0x3b6e3c, accent: 0xe8b46a,
    danger: 4, level: [14, 34], music: 'forest', weather: ['clear', 'rain', 'fog'],
    enemies: ['lobo_salvaje', 'jabali_salvaje', 'oso_caverna', 'lobo_sombra', 'pantera_nocturna'],
    town: 'fangoria', desc: 'Bosques indómitos donde las tribus bestia forjan su honor y temen el avance demoníaco.',
  },
  {
    id: 'territorio_desconocido', name: 'Territorios Desconocidos', subtitle: 'El borde del mapa',
    center: [-1400, -1180], radius: 460, biome: 'unknown', color: 0x5a4a6b, accent: 0x7dffe6,
    danger: 10, level: [55, 70], music: 'dark', weather: ['magic_storm', 'fog', 'storm'],
    enemies: ['senor_demonio', 'dragon_joven', 'no_muerto_rey', 'espectro'],
    desc: 'La realidad se deshilacha. Ruinas imposibles, geometría que respira y algo que observa.',
  },
  {
    id: 'frontera_ambar', name: 'Frontera del Ámbar', subtitle: 'Puertos de montaña y polvo dorado',
    center: [2320, 890], radius: 620, biome: 'desert', color: 0xad8b56, accent: 0xd9b278,
    danger: 5, level: [19, 35], music: 'desert', weather: ['clear', 'storm'],
    enemies: ['bandido', 'bandido_alto', 'golem_piedra', 'oso_caverna'],
    desc: 'La última ruta de caravanas termina ante una fortaleza excavada en la meseta.',
  },
  {
    id: 'cordillera_bruma', name: 'Cordillera de la Bruma', subtitle: 'Al norte de las rutas conocidas',
    center: [-410, -2280], radius: 600, biome: 'mountain', color: 0x657174, accent: 0xbebbbb,
    danger: 7, level: [31, 46], music: 'mountain', weather: ['clear', 'snow', 'fog'],
    enemies: ['oso_caverna', 'pantera_nocturna', 'golem_piedra', 'lobo_sombra'],
    desc: 'El viejo camino de la cantera cruza laderas frías hasta una galería abandonada.',
  },
];

export const POIS: PoiDef[] = [
  ...ALDORIA_SETTLEMENTS.map((place): PoiDef => ({
    id: place.id, name: place.name, kind: 'town', region: 'aldoria', pos: place.pos,
    level: place.city ? 5 : 2, desc: `Asentamiento de Aldoria dedicado a ${place.trade}.`,
  })),
  { id: 'aldoria_capital', name: 'Capital de Aldoria', kind: 'town', region: 'aldoria', pos: [0, 0], level: 1, desc: 'La ciudad amurallada más grande del continente.' },
  { id: 'molinos_vega', name: 'Molinos de la Vega', kind: 'town', region: 'aldoria', pos: [205, 315], level: 2, desc: 'Caserío de agricultores y molineros al sur de Aldoria.' },
  { id: 'valle_lino', name: 'Valle del Lino', kind: 'town', region: 'aldoria', pos: [-130, -295], level: 3, desc: 'Aldea de tejedores en la ruta septentrional del reino.' },
  { id: 'puente_cobre', name: 'Puente de Cobre', kind: 'town', region: 'aldoria', pos: [360, -75], level: 6, desc: 'Ciudad comercial amurallada de la corona de Aldoria.' },
  { id: 'cripta_lino', name: 'Cripta de los Tejedores', kind: 'dungeon', region: 'aldoria', pos: [-55, -412], level: 7, dungeon: 'cripta_lino', desc: 'Una familia de artesanos escondió sus telas rituales bajo esta colina.' },
  { id: 'galeria_cobre', name: 'Galería del Cobre', kind: 'dungeon', region: 'aldoria', pos: [402, -232], level: 10, dungeon: 'galeria_cobre', desc: 'Un ramal abandonado de la ciudad minera desemboca en un santuario.' },
  { id: 'pueblo_roble', name: 'Pueblo Roble', kind: 'town', region: 'aldoria', pos: [-210, 180], level: 2, desc: 'Un tranquilo pueblo de granjeros al oeste.' },
  { id: 'cueva_lobos', name: 'Cueva de los Lobos', kind: 'dungeon', region: 'aldoria', pos: [230, -190], level: 5, dungeon: 'cueva_lobos', desc: 'Aullidos en la oscuridad.' },
  { id: 'ruinas_antiguas', name: 'Ruinas de Vael', kind: 'dungeon', region: 'aldoria', pos: [-320, -240], level: 9, dungeon: 'ruinas_vael', desc: 'Piedras que no deberían existir.' },
  { id: 'santuario_luz', name: 'Santuario de la Luz', kind: 'shrine', region: 'aldoria', pos: [160, 240], level: 3, desc: 'Una bendición para los viajeros.' },
  { id: 'claro_rey_lobo', name: 'Claro del Rey Lobo', kind: 'boss', region: 'aldoria', pos: [180, 120], level: 12, desc: 'Un claro oculto en el bosque donde un lobo alfa manda sobre la manada.' },

  { id: 'fangoria', name: 'Fangoria, Capital Bestia', kind: 'town', region: 'reino_bestia', pos: [-640, -760], level: 16, desc: 'Capital amurallada de madera y piedra del Rey Bestia Fenrir.' },
  { id: 'fangoria_arena', name: 'Arena de Fangoria', kind: 'dungeon', region: 'reino_bestia', pos: [-560, -680], level: 28, dungeon: 'fangoria_arena', desc: 'Coliseo donde solo los campeones bestia sobreviven.' },
  { id: 'abismo_bestia', name: 'Abismo de la Bestia', kind: 'dungeon', region: 'reino_bestia', pos: [-700, -820], level: 38, dungeon: 'abismo_bestia', desc: 'Grieta profunda corrompida por magia antigua.' },

  { id: 'villa_elfica', name: 'Villa Elfica de Lythien', kind: 'town', region: 'bosque_ancestral', pos: [-900, -120], level: 12, desc: 'Casas entre las ramas y fuentes de luz lunar.' },
  { id: 'bosque_sombra_alfa', name: 'Santuario de la Sombra Alfa', kind: 'boss', region: 'bosque_ancestral', pos: [-1040, -220], level: 22, desc: 'El corazón oculto donde acecha el Alfa de las Sombras.' },
  { id: 'dungeon_raices', name: 'Templo de las Raíces', kind: 'dungeon', region: 'bosque_ancestral', pos: [-1080, -260], level: 18, dungeon: 'templo_raices', desc: 'El corazón podrido del bosque.' },
  { id: 'campamento_cazadores', name: 'Campamento de Cazadores', kind: 'camp', region: 'bosque_ancestral', pos: [-760, 40], level: 10, desc: 'Elfos que comercian con pieles y flechas.' },

  { id: 'guarida_dragon', name: 'Guarida del Dragón Escarlata', kind: 'dungeon', region: 'montanas_dragon', pos: [60, -1080], level: 42, dungeon: 'guarida_dragon', desc: 'Oro fundido y huesos de héroes.' },
  { id: 'santuario_cumbre', name: 'Santuario de la Cumbre', kind: 'shrine', region: 'montanas_dragon', pos: [180, -980], level: 35, desc: 'El viento esculpe oraciones en la piedra.' },

  { id: 'puesto_sol', name: 'Puesto del Sol', kind: 'town', region: 'desierto_ruinas', pos: [1020, 280], level: 20, desc: 'Último bastión antes de las dunas.' },
  { id: 'tumba_faraon', name: 'Tumba del Faraón Olvidado', kind: 'dungeon', region: 'desierto_ruinas', pos: [1180, 420], level: 28, dungeon: 'tumba_faraon', desc: 'Maldiciones escritas con arena.' },

  { id: 'ciudad_ceniza', name: 'Ciudad de Ceniza', kind: 'town', region: 'imperio_demoniaco', pos: [980, -880], level: 45, desc: 'La capital del imperio que arde.' },
  { id: 'sello_demoniaco_1', name: 'Primer Sello Demoníaco', kind: 'ruin', region: 'imperio_demoniaco', pos: [1000, -850], level: 32, desc: 'Un monolito rúnico bloquea el avance de los ejércitos aliados.' },
  { id: 'torre_visir', name: 'Torre del Visir Malakar', kind: 'dungeon', region: 'imperio_demoniaco', pos: [1020, -920], level: 55, dungeon: 'torre_visir', desc: 'Bastión arcano donde se rompieron los sellos antiguos.' },
  { id: 'sello_demoniaco_2', name: 'Segundo Sello Demoníaco', kind: 'ruin', region: 'imperio_demoniaco', pos: [1050, -940], level: 38, desc: 'El sello custodiado por Malakar mantiene cerrada la ruta a la capital.' },
  { id: 'trono_demonio', name: 'Trono del Señor Demonio', kind: 'dungeon', region: 'imperio_demoniaco', pos: [1120, -980], level: 60, dungeon: 'trono_demonio', desc: 'El final de una era comienza aquí.' },

  { id: 'kharun', name: 'Fortaleza de Kharun', kind: 'town', region: 'reino_enano', pos: [-1020, 620], level: 15, desc: 'Una ciudad de piedra y fuego.' },
  { id: 'minas_profundas', name: 'Minas Profundas', kind: 'dungeon', region: 'reino_enano', pos: [-1150, 740], level: 22, dungeon: 'minas_profundas', desc: 'Algo golpea bajo la roca.' },

  { id: 'portal_cielo', name: 'Portal del Cielo', kind: 'portal', region: 'islas_flotantes', pos: [1420, -560], level: 38, desc: 'Un puente de luz hacia las islas.' },
  { id: 'torre_aeterna', name: 'Torre Aeterna', kind: 'dungeon', region: 'islas_flotantes', pos: [1520, -640], level: 48, dungeon: 'torre_aeterna', desc: 'Una torre que existe en dos planos.' },

  { id: 'corazon_maldito', name: 'Corazón del Bosque Maldito', kind: 'dungeon', region: 'bosque_maldito', pos: [-580, 960], level: 32, dungeon: 'corazon_maldito', desc: 'El árbol que sueña con mundos muertos.' },

  { id: 'refugio_escarcha', name: 'Refugio Escarcha', kind: 'town', region: 'tierras_congeladas', pos: [-300, 1360], level: 35, desc: 'Calor, sopa y refugio en el fin del mundo.' },
  { id: 'caverna_hielo', name: 'Caverna de Hielo Eterno', kind: 'dungeon', region: 'tierras_congeladas', pos: [-420, 1480], level: 40, dungeon: 'caverna_hielo', desc: 'Un palacio de hielo que no se derrite.' },

  { id: 'campamento', name: 'Campamento de Aventureros', kind: 'town', region: 'llanuras_aventureros', pos: [620, 780], level: 8, desc: 'El mejor lugar para empezar una carrera.' },
  { id: 'aldea_mistral', name: 'Aldea Mistral', kind: 'town', region: 'llanuras_aventureros', pos: [480, 620], level: 8, desc: 'Molinos, huertos y una pequeña delegación del gremio.' },
  { id: 'pueblo_rio', name: 'Pueblo Río', kind: 'town', region: 'bosque_ancestral', pos: [-700, -320], level: 12, desc: 'Pescadores, herboristas y el santuario de la curandera.' },
  { id: 'bastion_vacio', name: 'Bastión del Vacío', kind: 'town', region: 'imperio_demoniaco', pos: [760, -720], level: 46, desc: 'Una fortaleza de la Orden de la Llama Negra.' },
  { id: 'puerto_neblina', name: 'Puerto Neblina', kind: 'town', region: 'ciudades_comerciales', pos: [1040, 980], level: 12, desc: 'Marineros, cartógrafos y una lonja junto a la marea.' },
  { id: 'coliseo', name: 'Coliseo de las Llanuras', kind: 'dungeon', region: 'llanuras_aventureros', pos: [760, 880], level: 16, dungeon: 'coliseo', desc: 'Combates que la multitud no olvida.' },

  { id: 'porto_oro', name: 'Porto Oro', kind: 'town', region: 'ciudades_comerciales', pos: [1160, 1120], level: 10, desc: 'El puerto donde todo tiene un precio.' },
  { id: 'bazar_negro', name: 'Bazar Negro', kind: 'ruin', region: 'ciudades_comerciales', pos: [1280, 1220], level: 14, desc: 'Mercancía que no aparece en los registros.' },

  { id: 'abismo', name: 'El Abismo Durmiente', kind: 'boss', region: 'territorio_desconocido', pos: [-1400, -1180], level: 68, desc: 'El lugar donde la reencarnación comenzó.' },
  { id: 'fortaleza_ambar', name: 'Fortaleza del Ámbar', kind: 'dungeon', region: 'frontera_ambar', pos: [2380, 960], level: 26, dungeon: 'fortaleza_ambar', desc: 'Contrabandistas y guardianes de piedra ocupan la fortaleza de la meseta.' },
  { id: 'mina_bruma', name: 'Galerías de la Bruma', kind: 'dungeon', region: 'cordillera_bruma', pos: [-430, -2370], level: 36, dungeon: 'mina_bruma', desc: 'Una cantera cubierta de niebla guarda excavaciones que aún respiran.' },
];

export function regionAt(x: number, z: number): RegionDef {
  let best = REGIONS[0], bd = Infinity;
  for (const r of REGIONS) {
    const dx = x - r.center[0], dz = z - r.center[1];
    const d = Math.sqrt(dx * dx + dz * dz) - r.radius * 0.35;
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}

export function regionById(id: string) { return REGIONS.find(r => r.id === id) || REGIONS[0]; }
export function poiById(id: string) { return POIS.find(p => p.id === id); }
