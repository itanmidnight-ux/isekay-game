import { REGIONS, POIS } from '../data/regions';
import type { GuildContractSave, GuildContractType } from '../data/types';

export type ContractType = GuildContractType;
export type GuildContract = GuildContractSave;
interface Hooks { gold(amount: number): void; xp(amount: number): void; guildXp(amount: number): void; completed(contract: GuildContract): void; }

const REGION_ENEMIES: Record<string, string[]> = {
  slime_verde: ['hierba_curativa', 'gelatina_slime'], slime_azul: ['esencia_agua', 'gelatina_slime'],
  lobo_cachorro: ['colmino_lobo', 'piel_bestia'], lobo_salvaje: ['colmino_lobo', 'piel_bestia', 'carne_lobo'],
  lobo_alfa_joven: ['colmino_alfa', 'esencia_naturaleza'], lobo_alfa: ['colmino_alfa', 'armadura_alfalpha'],
  goblin_pelele: ['chatarra', 'hueso'], goblin_scout: ['mineral_hierro', 'pluma'], goblin_guerrero: ['mineral_hierro', 'cuero', 'diente_goblin'],
  goblin_chaman: ['hierba_lunar', 'esencia_naturaleza', 'totem_goblin'], bandido: ['tela', 'hierba_curativa', 'moneda_cobre'],
  bandido_alto: ['tela', 'cuero', 'moneda_plata'], bandido_lider: ['lingote_acero', 'moneda_plata', 'espada_bandido'],
  esqueleto: ['hueso', 'polvo_hueso'], esqueleto_guerrero: ['hueso', 'espada_oxida_esqueleto', 'esencia_oscura'],
  esqueleto_arquero: ['hueso', 'flecha_hueso'], no_muerto_rey: ['hueso', 'cristal_oscuro', 'corona_no_muerto', 'espada_lich'],
  arania_pequena: ['seda_arana', 'veneno_arana'], arania_gigante: ['seda_arana', 'veneno_arana', 'colmino_arana'],
  reina_arana: ['seda_arana', 'veneno_arana', 'huevo_reina', 'armadura_aracnida'],
  orco_guerrero: ['mineral_hierro', 'cuero', 'colmino_orco', 'hacha_orca'], orco_chaman: ['esencia_fuego', 'totem_orco'],
  orco_elite: ['lingote_acero', 'cuero', 'arma_orca_elite'], jefe_orco: ['lingote_acero', 'corona_orca', 'mandoble_orca'],
  elemental_fuego_menor: ['esencia_fuego', 'ceniza_elemental'], elemental_fuego: ['esencia_fuego', 'nucleo_fuego'],
  elemental_agua: ['esencia_agua', 'perla_agua'], elemental_tierra: ['esencia_tierra', 'cristal_tierra'],
  elemental_viento: ['esencia_viento', 'pluma_viento'], elemental_rayo: ['esencia_rayo', 'nucleo_rayo'],
  espectro: ['esencia_espiritu', 'cristal_oscuro'], espectro_alto: ['esencia_espiritu', 'cristal_oscuro', 'fragmento_alma'],
  jabali_salvaje: ['colmino_jabali', 'piel_bestia', 'carne_jabali'], oso_caverna: ['garra_oso', 'piel_bestia', 'miel_salvaje'],
  lobo_sombra: ['colmino_sombra', 'esencia_oscura', 'piel_bestia'], pantera_nocturna: ['garra_pantera', 'piel_sombra', 'esencia_oscura'],
  aguila_tormenta: ['pluma_tormenta', 'esencia_rayo'], cervatillo_sagrado: ['cuerno_sagrado', 'hierba_lunar'],
  guardian_bosque: ['corazon_bosque', 'esencia_naturaleza', 'rama_antigua'],
  dragon_joven: ['escama_dragon', 'esencia_fuego', 'gema_bruta', 'corazon_dragon'],
  dragon_mediano: ['escama_dragon', 'esencia_fuego', 'gema_bruta', 'diente_dragon', 'arma_dragon'],
  dragon_anciano: ['escama_dragon_anciano', 'corazon_dragon_anciano', 'gema_bruta', 'arma_dragon_legendaria'],
  demonio_menor: ['cuerno_demonio', 'esencia_oscura', 'moneda_oscura'],
  demonio_hechicero: ['esencia_oscura', 'pergamino_prohibido', 'nucleo_demonio'],
  demonio_elite: ['cuerno_demonio', 'esencia_oscura', 'arma_demonio'],
  senor_demonio: ['corona_demonio', 'esencia_oscura', 'nucleo_demonio_supremo', 'espada_demonio_legendaria', 'cristal_memoria'],
  lobo_grande: ['colmino_alfa', 'piel_bestia', 'esencia_naturaleza'],
  golem_piedra: ['nucleo_golem', 'mineral_hierro', 'gema_bruta'],
  espiritu_bosque: ['esencia_naturaleza', 'cristal_oscuro', 'semilla_mundial'],
  arcangel_caido: ['ala_arcangel', 'esencia_luz', 'espada_luz'],
  bosque_sombra_alfa: ['esencia_oscura', 'cristal_oscuro', 'colmino_alfa', 'armadura_sombra'],
  claro_rey_lobo: ['colmino_rey_lobo', 'corona_lobo', 'armadura_alfalpha', 'esencia_naturaleza'],
  campeon_fangoria: ['trofeo_campeon', 'arma_campeon', 'esencia_bestia'],
  bestia_abismo: ['corazon_abismo', 'esencia_oscura', 'arma_abismo'],
};

const TARGET_NAMES: Record<string, string> = {
  slime_verde: 'slimes verdes', slime_azul: 'slimes azules', lobo_cachorro: 'lobos cachorros', lobo_salvaje: 'lobos salvajes', lobo_alfa_joven: 'lobos alfa jóvenes', lobo_alfa: 'lobos alfa',
  goblin_pelele: 'goblins peleles', goblin_scout: 'exploradores goblin', goblin_guerrero: 'guerreros goblin', goblin_chaman: 'chamanes goblin',
  bandido: 'bandidos', bandido_alto: 'bandidos veteranos', bandido_lider: 'líderes bandidos',
  esqueleto: 'esqueletos', esqueleto_guerrero: 'esqueletos guerreros', esqueleto_arquero: 'arqueros esqueléticos', no_muerto_rey: 'rey no-muerto',
  arania_pequena: 'arañas de cueva', arania_gigante: 'arañas gigantes', reina_arana: 'reina araña',
  orco_guerrero: 'orcos guerreros', orco_chaman: 'chamanes orcos', orco_elite: 'orcos élite', jefe_orco: 'jefe de guerra orco',
  elemental_fuego_menor: 'elementales de fuego menores', elemental_fuego: 'elementales de fuego', elemental_agua: 'elementales de agua',
  elemental_tierra: 'elementales de tierra', elemental_viento: 'elementales de viento', elemental_rayo: 'elementales de rayo',
  espectro: 'espectros', espectro_alto: 'espectros superiores',
  jabali_salvaje: 'jabalíes salvajes', oso_caverna: 'osos de caverna', lobo_sombra: 'lobos de sombra',
  pantera_nocturna: 'panteras nocturnas', aguila_tormenta: 'águilas de tormenta', cervatillo_sagrado: 'cervatillos sagrados',
  guardian_bosque: 'guardián del bosque', dragon_joven: 'dragón joven', dragon_mediano: 'dragón adulto', dragon_anciano: 'dragón anciano',
  demonio_menor: 'demonios menores', demonio_hechicero: 'hechiceros demonios', demonio_elite: 'élites demonios', senor_demonio: 'señor demonio',
  lobo_grande: 'lobos grandes', golem_piedra: 'golems de piedra', espiritu_bosque: 'espíritu del bosque',
  arcangel_caido: 'arcángel caído', bosque_sombra_alfa: 'sombra alfa del bosque', claro_rey_lobo: 'rey lobo del claro',
  campeon_fangoria: 'campeón de Fangoria', bestia_abismo: 'bestia del abismo',
};

const COLLECT_MATERIALS = ['hierba_curativa', 'hierba_lunar', 'flor_sangre', 'mineral_hierro', 'mena_plata', 'mena_oro', 'cuero', 'hueso', 'colmillo', 'tela', 'pluma', 'madera', 'gema_bruta', 'esencia_magica', 'esencia_fuego', 'esencia_hielo', 'esencia_viento', 'esencia_rayo', 'linaza', 'sal', 'pescado', 'trigo', 'gelatina_slime', 'esencia_agua', 'esencia_naturaleza', 'colmino_lobo', 'piel_bestia', 'diente_goblin', 'totem_goblin', 'polvo_hueso', 'seda_arana', 'veneno_arana', 'colmino_arana', 'colmino_orco', 'hacha_orca', 'totem_orco', 'ceniza_elemental', 'nucleo_fuego', 'perla_agua', 'esencia_tierra', 'cristal_tierra', 'pluma_viento', 'nucleo_rayo', 'esencia_espiritu', 'fragmento_alma', 'esencia_oscura', 'colmino_jabali', 'garra_oso', 'miel_salvaje', 'colmino_sombra', 'garra_pantera', 'piel_sombra', 'pluma_tormenta', 'cuerno_sagrado', 'corazon_bosque', 'rama_antigua', 'escama_dragon', 'corazon_dragon', 'diente_dragon', 'cuerno_demonio', 'pergamino_prohibido', 'nucleo_demonio', 'moneda_oscura', 'nucleo_golem'];

const hash = (text: string) => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return h >>> 0; };
const rng = (seed: number) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** Tablón del gremio: contratos escritos por día, región y rango. */
export class GuildContracts {
  private contracts = new Map<string, GuildContract>();
  constructor(private hooks: Hooks) {}

  /** Devuelve ofertas diarias (3-5) según día, región y rango de gremio. */
  offers(day: number, regionId: string, rank = 0): GuildContract[] {
    const region = REGIONS.find(r => r.id === regionId) ?? REGIONS[0];
    const random = rng(hash(`${day}:${region.id}:contracts`));
    const offers: GuildContract[] = [];
    const numOffers = 3 + Math.min(2, rank); // Rango alto = más ofertas

    for (let i = 0; i < numOffers; i++) {
      // Distribución por tipo según rango y región
      const weights: Array<{ type: ContractType; weight: number }> = [
        { type: 'kill', weight: 35 },
        { type: 'collect', weight: 25 },
        { type: 'explore', weight: 15 },
        { type: 'patrol', weight: 10 },
        { type: 'bounty', weight: rank >= 2 ? 10 : 0 },
        { type: 'dungeon', weight: rank >= 3 ? 5 : 0 },
      ];
      if (region.enemies.length === 0) {
        weights.find(w => w.type === 'kill')!.weight = 0;
        weights.find(w => w.type === 'bounty')!.weight = 0;
      }

      let type = this.pickWeighted(weights, random());
      if (type === 'patrol' && region.town) type = 'escort'; // Patrol en zonas con ciudad = escolta

      const level = Math.max(1, region.level[0] + Math.floor(random() * 6) + rank * 2);
      let target = '';
      let count = 1;

      if (type === 'explore') {
        const places = POIS.filter(p => p.region === region.id && p.kind !== 'town');
        target = places.length ? places[Math.floor(random() * places.length)].id : region.id;
        count = 1;
      } else if (type === 'collect') {
        target = this.pickCollectTarget(region, random);
        count = 5 + Math.floor(random() * 8) + Math.min(5, rank);
      } else if (type === 'escort') {
        const townPois = POIS.filter(p => p.region === region.id && p.kind === 'town');
        target = townPois.length ? townPois[0].id : region.id;
        count = 1;
      } else if (type === 'bounty' || type === 'dungeon') {
        // Jefe o mazmorra específica
        const bossPois = POIS.filter(p => p.region === region.id && (p.kind === 'boss' || p.kind === 'dungeon'));
        target = bossPois.length ? bossPois[Math.floor(random() * bossPois.length)].id : region.enemies[Math.floor(random() * region.enemies.length)];
        count = 1;
      } else {
        // kill
        target = region.enemies[Math.floor(random() * region.enemies.length)] ?? 'slime_verde';
        count = 3 + Math.floor(random() * 5) + Math.min(4, rank);
      }

      const id = `contract-${day}-${region.id}-${i}`;
      offers.push(this.make(id, type, target, count, level, day, region.id, rank, random));
    }
    return offers;
  }

  private pickWeighted<T>(items: Array<{ type: T; weight: number }>, r: number): T {
    const total = items.reduce((s, i) => s + i.weight, 0);
    let acc = 0, pick = r * total;
    for (const item of items) { acc += item.weight; if (pick <= acc) return item.type; }
    return items[items.length - 1].type;
  }

  private pickCollectTarget(region: typeof REGIONS[0], random: () => number): string {
    // Preferir materiales de enemigos de la región
    const mats: string[] = [];
    for (const enemyId of region.enemies) {
      mats.push(...(REGION_ENEMIES[enemyId] ?? []));
    }
    if (mats.length) return mats[Math.floor(random() * mats.length)];
    return COLLECT_MATERIALS[Math.floor(random() * COLLECT_MATERIALS.length)];
  }

  private make(id: string, type: ContractType, target: string, count: number, level: number, day: number, region: string, rank: number, random: () => number): GuildContract {
    const place = POIS.find(p => p.id === target);
    const enemyName = TARGET_NAMES[target] ?? target;
    const matName = target.replaceAll('_', ' ');

    let title = '', body = '';
    const baseGold = 20 + level * 10 + count * 5;
    const baseXp = 15 + level * 8 + count * 3;
    const baseGuildXp = 12 + level * 4 + count * 2;

    switch (type) {
      case 'kill':
        title = `Caza: ${enemyName}`;
        body = `El gremio solicita ${count} bajas de ${enemyName}. Protege los caminos y regresa con la prueba de la caza.`;
        break;
      case 'collect':
        title = `Suministros: ${matName}`;
        body = `Los artesanos necesitan ${count} unidades de ${matName}. Se aceptan materiales recogidos de monstruos o del entorno.`;
        break;
      case 'explore':
        title = `Reconocimiento: ${place?.name ?? target}`;
        body = `Una patrulla desapareció cerca de ${place?.name ?? target}. Investiga el lugar y envía tu informe al tablón.`;
        break;
      case 'escort':
        title = `Escolta a ${place?.name ?? target}`;
        body = `Un mercader necesita escolta segura hasta ${place?.name ?? target}. Acompaña el carruaje y evita emboscadas.`;
        break;
      case 'bounty':
        title = `Contrato de Caza: ${place?.name ?? enemyName}`;
        body = `Se ofrece recompensa por eliminar a ${enemyName} en ${place?.name ?? target}. Solo para cazadores experimentados.`;
        break;
      case 'dungeon':
        title = `Informe de Mazmorra: ${place?.name ?? target}`;
        body = `El gremio requiere un informe completo de ${place?.name ?? target}. Entra, sobrevive y trae pruebas.`;
        break;
      case 'patrol':
        title = `Patrulla: ${place?.name ?? target}`;
        body = `Realiza una patrulla de rutina por ${place?.name ?? target}. Reporta cualquier actividad sospechosa.`;
        break;
    }

    // Recompensas escaladas por tipo y rango
    const gold = Math.round(baseGold * (type === 'bounty' ? 1.8 : type === 'dungeon' ? 1.5 : type === 'escort' ? 1.3 : 1));
    const xp = Math.round(baseXp * (type === 'bounty' ? 1.6 : type === 'dungeon' ? 1.4 : 1));
    const guildXp = Math.round(baseGuildXp * (type === 'bounty' ? 1.5 : type === 'dungeon' ? 1.3 : 1));

    // Ítems de recompensa ocasionales
    const items: Array<{ id: string; qty: number }> = [];
    if (random() < 0.25 + rank * 0.05) {
      const rewardItems = ['pocion_menor', 'pocion_mana', 'pocion_vida_mayor', 'pocion_resistencia', 'racion_viajero', 'pan_duro'];
      items.push({ id: rewardItems[Math.floor(random() * rewardItems.length)], qty: 1 + Math.floor(random() * 2) });
    }

    // Reputación
    const reputation = [{ faction: 'aventureros', amount: 5 + Math.floor(random() * 8) + rank * 2 }];

    // Tiempo límite (días)
    const timeLimit = type === 'escort' || type === 'bounty' ? 3 + Math.floor(random() * 3) : 0;

    return { id, title, body, type, target, count, progress: 0, level, gold, xp, guildXp, day, region, accepted: false, completed: false, timeLimit, items, reputation };
  }

  /** Acepta una oferta si hay hueco (máx 3 activos). */
  accept(offer: GuildContract): boolean {
    if (!offer || this.contracts.has(offer.id)) return false;
    const activeCount = [...this.contracts.values()].filter(c => c.accepted && !c.completed).length;
    if (activeCount >= 3) return false;
    const copy = { ...offer, accepted: true };
    this.contracts.set(copy.id, copy);
    return true;
  }

  active(): GuildContract[] { return [...this.contracts.values()].filter(c => c.accepted && !c.completed); }
  all(): GuildContract[] { return [...this.contracts.values()]; }

  /** Notifica progreso (kill, collect, explore, escort, bounty, dungeon). */
  report(type: ContractType, target: string, amount = 1): void {
    const inc = Math.max(0, Math.floor(amount));
    if (!inc) return;
    for (const contract of this.active()) {
      if (contract.type !== type || contract.target !== target) continue;
      contract.progress = Math.min(contract.count, contract.progress + inc);
      if (contract.progress >= contract.count) this.complete(contract);
    }
  }

  /** Actualiza contratos con límite de tiempo (llamar cada día). */
  tickDay(): void {
    for (const contract of this.active()) {
      if (contract.timeLimit && contract.timeLimit > 0) {
        contract.timeLimit--;
        if (contract.timeLimit === 0) this.fail(contract);
      }
    }
  }

  private complete(contract: GuildContract) {
    if (contract.completed) return;
    contract.completed = true;
    this.hooks.gold(contract.gold);
    this.hooks.xp(contract.xp);
    this.hooks.guildXp(contract.guildXp);
    for (const item of contract.items ?? []) this.hooks.completed({ ...contract, items: contract.items });
    this.hooks.completed(contract);
  }

  private fail(contract: GuildContract) {
    contract.accepted = false;
    contract.completed = true; // Marcar como terminado (fallado)
    this.hooks.completed({ ...contract, gold: 0, xp: 0, guildXp: 0, failed: true });
  }

  serialize(): GuildContract[] { return [...this.contracts.values()].map(c => ({ ...c })); }
  load(data?: GuildContract[] | null) {
    this.contracts.clear();
    for (const c of data ?? []) if (c?.id) this.contracts.set(c.id, { ...c });
  }
}
