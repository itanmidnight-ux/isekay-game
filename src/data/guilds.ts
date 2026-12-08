// ============================================================================
//  ISEKAI — Gremios, rangos y facciones
//  Datos reales usados por el panel de gremio y el de reputación.
// ============================================================================

export interface GuildRank {
  index: number;
  name: string;
  xp: number;
  perks: string[];
}

export interface GuildDef {
  id: string;
  name: string;
  motto: string;
  desc: string;
  icon: string;
  color: string;
  /** Facción asociada (reputación). */
  faction: string;
  base: [number, number];
  ranks: GuildRank[];
  /** Ventajas que se desbloquean al alcanzar un rango. */
  unlocks: { id: string; name: string; desc: string; cost: number; rank: number }[];
}

export interface FactionDef {
  id: string;
  name: string;
  desc: string;
  color: string;
  icon: string;
  /** Reputación mínima para cada rango. */
  ranks: { name: string; rep: number }[];
}

export const GUILDS: GuildDef[] = [
  {
    id: 'aventureros',
    name: 'Gremio de Aventureros',
    motto: 'Quien arriesga, vive.',
    desc: 'La hermandad más antigua del continente. Acepta a cualquiera con un sueño y una espada.',
    icon: '🛡',
    color: '#e8c37a',
    faction: 'aventureros',
    base: [18, 24],
    ranks: [
      { index: 0, name: 'Rango F', xp: 0, perks: ['Acceso a contratos básicos', 'Taberna del gremio'] },
      { index: 1, name: 'Rango E', xp: 120, perks: ['Contratos de recolección avanzada'] },
      { index: 2, name: 'Rango D', xp: 300, perks: ['Misiones de mazmorra', '15% menos en la forja'] },
      { index: 3, name: 'Rango C', xp: 600, perks: ['Contratos de caza mayor', 'Descuento en tiendas'] },
      { index: 4, name: 'Rango B', xp: 1000, perks: ['Acceso a encargos de élite'] },
      { index: 5, name: 'Rango A', xp: 1600, perks: ['Equipo de rareza superior'] },
      { index: 6, name: 'Rango S', xp: 2400, perks: ['Liderazgo de grupo'] },
      { index: 7, name: 'Rango SS', xp: 3500, perks: ['Título de leyenda', 'Habilidad exclusiva'] },
    ],
    unlocks: [
      { id: 'runa_vitalidad', name: 'Runa de Vitalidad', desc: '+10 vida máxima permanente', cost: 250, rank: 1 },
      { id: 'runa_furia', name: 'Runa de Furia', desc: '+5% daño cuerpo a cuerpo', cost: 400, rank: 2 },
      { id: 'runa_sombra', name: 'Runa de Sombra', desc: 'Esquiva con menos recuperación', cost: 700, rank: 3 },
    ],
  },
  {
    id: 'comerciantes',
    name: 'Gremio de Comerciantes',
    motto: 'El oro habla más alto que la espada.',
    desc: 'Controla las rutas de Porto Oro. Su sello abre todas las arcas del continente.',
    icon: '💰',
    color: '#ffb648',
    faction: 'comerciantes',
    base: [14, 18],
    ranks: [
      { index: 0, name: 'Aprendiz', xp: 0, perks: ['Comprar con crédito', 'Caravanas guiadas'] },
      { index: 1, name: 'Mercader', xp: 150, perks: ['20% de margen de reventa', 'Caravana escoltada'] },
      { index: 2, name: 'Magnate', xp: 600, perks: ['Importaciones exclusivas', 'Tienda portable'] },
      { index: 3, name: 'Factor', xp: 1800, perks: ['Banquero del reino', 'Protección de escolta'] },
    ],
    unlocks: [
      { id: 'bolsa_expandida', name: 'Bolsa Expandida', desc: '+20 espacios de inventario', cost: 300, rank: 1 },
      { id: 'contrato_exclusivo', name: 'Contrato Exclusivo', desc: 'Los mercaderes venden equipo raro', cost: 650, rank: 2 },
    ],
  },
  {
    id: 'magos',
    name: 'Círculo de Magos',
    motto: 'El conocimiento es la única reliquia.',
    desc: 'Guardians de los hechizos y de los portales. Exigen prueba antes de enseñar.',
    icon: '🔮',
    color: '#c56bff',
    faction: 'magos',
    base: [12, 34],
    ranks: [
      { index: 0, name: 'Discípulo', xp: 0, perks: ['Biblioteca común', 'Tutorial de hechizos'] },
      { index: 1, name: 'Adepto', xp: 200, perks: ['Hechizos de segundo círculo', 'Maná extra'] },
      { index: 2, name: 'Archimago', xp: 700, perks: ['Hechizos de tercer círculo', 'Portal personal'] },
      { index: 3, name: 'Archimago Mayor', xp: 2200, perks: ['Invocación de elemental', 'runas elementales'] },
    ],
    unlocks: [
      { id: 'tomo_arcano', name: 'Tomo Arcano', desc: 'Aprende un hechizo de primer círculo', cost: 350, rank: 1 },
      { id: 'foco_arcano', name: 'Foco Arcano', desc: '+15 maná máximo', cost: 800, rank: 3 },
    ],
  },
  {
    id: 'guardia',
    name: 'Orden de la Guardia',
    motto: 'Primero la ciudad, luego el mundo.',
    desc: 'Defienden Aldoria y las rutas del reino. Su influencia es una promesa de servicio.',
    icon: '🗡',
    color: '#7fc4ff',
    faction: 'guardia',
    base: [-28, 12],
    ranks: [
      { index: 0, name: 'Recluta', xp: 0, perks: ['Cuartel', 'Entrenamiento de armas'] },
      { index: 1, name: 'Sargento', xp: 180, perks: ['Armas de la guardia', 'Puesto de guardia de Aldoria'] },
      { index: 2, name: 'Capitán', xp: 650, perks: ['Monta propia', 'Cuadrilla de escolta'] },
      { index: 3, name: 'Comendador', xp: 1900, perks: ['Banner de la orden', 'Fortaleza propia'] },
    ],
    unlocks: [
      { id: 'yunque_guardia', name: 'Yunque de la Orden', desc: 'Reparación gratuita de equipo', cost: 280, rank: 1 },
      { id: 'estandarte', name: 'Estandarte', desc: '+10% de vida en combate', cost: 720, rank: 2 },
    ],
  },
  {
    id: 'cazadores',
    name: 'Gremio de Cazadores',
    motto: 'Lo que la ciudad teme, nosotros lo cazamos.',
    desc: 'Expertos en monstruos y bestias. Pagan bien, pero piden sangre.',
    icon: '🏹',
    color: '#5ddc7a',
    faction: 'cazadores',
    base: [6, 16],
    ranks: [
      { index: 0, name: 'Cazador', xp: 0, perks: ['Contratos de bestias', 'Trampas de captura'] },
      { index: 1, name: 'Cazador Real', xp: 160, perks: ['Pieles de contrabando', 'Arco de largo alcance'] },
      { index: 2, name: 'Maestro Cazador', xp: 620, perks: ['Caza de jefes', 'Marca de presa'] },
    ],
    unlocks: [
      { id: 'senal_caza', name: 'Señal de Caza', desc: 'Los enemigos aparecen marcados', cost: 320, rank: 1 },
      { id: 'arco_silvestre', name: 'Arco Silvestre', desc: 'Disparos más rápidos y certeros', cost: 600, rank: 2 },
    ],
  },
];

export const FACTIONS: FactionDef[] = [
  {
    id: 'aventureros', name: 'Aventureros', color: '#e8c37a', icon: '🛡',
    desc: 'La hermandad libre de quienes buscan fortuna, fama o simplemente un nuevo hogar.',
    ranks: [
      { name: 'Desconocido', rep: -40 }, { name: 'Aceptado', rep: -10 }, { name: 'Miembro', rep: 20 },
      { name: 'Respetado', rep: 50 }, { name: 'Héroe', rep: 80 }, { name: 'Leyenda', rep: 100 },
    ],
  },
  {
    id: 'comerciantes', name: 'Mercaderes de Porto Oro', color: '#ffb648', icon: '💰',
    desc: 'Controlan el comercio marítimo. Valoran la bolsa por encima del heroísmo.',
    ranks: [
      { name: 'Ladrón', rep: -40 }, { name: 'Sospechoso', rep: -10 }, { name: 'Cliente', rep: 20 },
      { name: 'Socio', rep: 50 }, { name: 'Magnate', rep: 80 }, { name: 'Patrono', rep: 100 },
    ],
  },
  {
    id: 'magos', name: 'Círculo de Magos', color: '#c56bff', icon: '🔮',
    desc: 'Custodian el conocimiento arcano y enseñan a cada aventurero a dominar su afinidad.',
    ranks: [
      { name: 'Hereje', rep: -40 }, { name: 'Dudoso', rep: -10 }, { name: 'Aprendiz', rep: 20 },
      { name: 'Colega', rep: 50 }, { name: 'Sabio', rep: 80 }, { name: 'Arconte', rep: 100 },
    ],
  },
  {
    id: 'guardia', name: 'Orden de la Guardia', color: '#7fc4ff', icon: '🗡',
    desc: 'Protectores de las ciudades del reino. Respetan a quien cumple su deber.',
    ranks: [
      { name: 'Delincuente', rep: -40 }, { name: 'Buscado', rep: -10 }, { name: 'Civil', rep: 20 },
      { name: 'Confiado', rep: 50 }, { name: 'Héroe local', rep: 80 }, { name: 'Guardián', rep: 100 },
    ],
  },
  {
    id: 'cazadores', name: 'Gremio de Cazadores', color: '#5ddc7a', icon: '🏹',
    desc: 'Cazadores de monstruos y mercenarios del reino. Piden pruebas, no palabras.',
    ranks: [
      { name: 'Presa', rep: -40 }, { name: 'Intruso', rep: -10 }, { name: 'Cazador', rep: 20 },
      { name: 'Camarada', rep: 50 }, { name: 'Jinete', rep: 80 }, { name: 'Cazador Real', rep: 100 },
    ],
  },
  {
    id: 'demonios', name: 'Imperio Demoníaco', color: '#ff4d6d', icon: '😈',
    desc: 'Los señores de la Ciudad de Ceniza. Odian a los vivos, pero respetan a los fuertes.',
    ranks: [
      { name: 'Alma marcada', rep: -40 }, { name: 'Servo', rep: -10 }, { name: 'Ojo', rep: 20 },
      { name: 'Cuervo', rep: 50 }, { name: 'General', rep: 80 }, { name: 'Avatar', rep: 100 },
    ],
  },
  {
    id: 'ladrones', name: 'Red de Ladrones', color: '#b9c2cf', icon: '🗝',
    desc: 'Informan de todo lo que ocurre en las ciudades, incluidos tus secretos.',
    ranks: [
      { name: 'Madriguera', rep: -40 }, { name: 'Sospechoso', rep: -10 }, { name: 'Informante', rep: 20 },
      { name: 'Confidente', rep: 50 }, { name: 'Brazo derecho', rep: 80 }, { name: 'Jefe', rep: 100 },
    ],
  },
];

export function guildById(id: string): GuildDef | undefined {
  return GUILDS.find(g => g.id === id);
}

export function factionById(id: string): FactionDef | undefined {
  return FACTIONS.find(f => f.id === id);
}

/** Rango de facción según la reputación. */
export function factionRank(faction: FactionDef | undefined, rep: number): string {
  if (!faction) return 'Desconocido';
  let name = faction.ranks[0]?.name ?? 'Desconocido';
  for (const r of faction.ranks) if (rep >= r.rep) name = r.name;
  return name;
}

/** Rango de gremio según la experiencia de gremio. */
export function guildRank(guild: GuildDef | undefined, xp: number): GuildRank | undefined {
  if (!guild) return undefined;
  let rank = guild.ranks[0];
  for (const r of guild.ranks) if (xp >= r.xp) rank = r;
  return rank;
}

/** Experiencia necesaria para el siguiente rango. */
export function guildXpNext(guild: GuildDef | undefined, xp: number): number {
  if (!guild) return 100;
  const next = guild.ranks.find(r => r.xp > xp);
  return next ? next.xp : Math.max(100, guild.ranks[guild.ranks.length - 1].xp);
}
