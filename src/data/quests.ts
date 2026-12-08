import type { QuestDef } from './types';

export const QUESTS: QuestDef[] = [
  // ============================================================ PROLOGO: ALDORIA
  {
    id: 'primera_mision', name: 'El eco en el bosque', giver: 'maestra_elisabeth', type: 'main', level: 1,
    short: 'Investiga el bosque y derrota a los slimes.', desc: 'La capital Aldoria ha perdido sus suministros. Encuentra la causa y vuelve con pruebas de que la ruta está segura.',
    objectives: [
      { type: 'kill', target: 'slime_verde', count: 3, label: 'Derrota slimes verdes' },
      { type: 'collect', target: 'hierba_curativa', count: 2, label: 'Reúne hierbas curativas' },
      { type: 'talk', target: 'maestra_elisabeth', count: 1, label: 'Informa a Elisabeth' },
    ],
    rewards: { gold: 120, xp: 90, items: [{ id: 'pocion_menor', qty: 3 }], rep: [{ faction: 'aventureros', amount: 8 }], skillPoints: 1 },
    next: 'contrato_guild', autoStart: true, region: 'aldoria', dialogueStart: 'guild_first', dialogueEnd: 'guild_first_done', consequence: 'La ruta se abre y los ciudadanos vuelven a confiar en el gremio.',
  },
  {
    id: 'contrato_guild', name: 'Contrato: el eco en la cueva', giver: 'maestra_elisabeth', type: 'guild', level: 2,
    short: 'Registra una mazmorra cerca de Aldoria.', desc: 'La Cueva de los Lobos está infestada. Completa el registro, derrota a dos lobos y vuelve al gremio.',
    objectives: [
      { type: 'reach', x: 230, z: -190, radius: 18, count: 1, label: 'Llega a la Cueva de los Lobos' },
      { type: 'kill', target: 'lobo_salvaje', count: 2, label: 'Derrota lobos salvajes' },
      { type: 'talk', target: 'maestra_elisabeth', count: 1, label: 'Entrega el informe' },
    ],
    rewards: { gold: 180, xp: 180, items: [{ id: 'pocion_menor', qty: 2 }], rep: [{ faction: 'aventureros', amount: 12 }] },
    requires: 'primera_mision', region: 'aldoria', consequence: 'Aldoria recupera su ruta comercial hacia el norte.',
  },
  {
    id: 'mision_herbor', name: 'Hierbas para el santuario', giver: 'sacerdote_orin', type: 'side', level: 1,
    short: 'Reúne hierbas para el templo.', desc: 'El altar del Santuario necesita hojas frescas. Vela puede preparar un elixir con los materiales.',
    objectives: [
      { type: 'collect', target: 'hierba_curativa', count: 5, label: 'Reúne 5 hierbas curativas' },
      { type: 'talk', target: 'sacerdote_orin', count: 1, label: 'Entrega las hierbas' },
    ],
    rewards: { gold: 70, xp: 60, items: [{ id: 'pocion_menor', qty: 2 }], rep: [{ faction: 'guardia', amount: 5 }] },
    region: 'aldoria', consequence: 'El santuario vuelve a encender su llama votiva.',
  },
  {
    id: 'aprendiz_herrero', name: 'Acero para un aprendiz', giver: 'borin_dwarven', type: 'personal', level: 1,
    short: 'Ayuda a Borin con mineral.', desc: 'La forja necesita hierro de calidad para la nueva espada de la guardia.',
    objectives: [
      { type: 'collect', target: 'mineral_hierro', count: 6, label: 'Reúne 6 minerales de hierro' },
      { type: 'talk', target: 'borin_dwarven', count: 1, label: 'Entrega el mineral' },
    ],
    rewards: { gold: 110, xp: 85, items: [{ id: 'daga_aprendiz', qty: 1 }], rep: [{ faction: 'comerciantes', amount: 7 }] },
    region: 'aldoria',
  },
  {
    id: 'mision_alquimia', name: 'La fórmula violeta', giver: 'vela_alquimista', type: 'side', level: 3,
    short: 'Ayuda a Vela a preparar un elixir.', desc: 'La mezcla necesita una esencia de fuego. Búscala y vuelve a la alquimia.',
    objectives: [
      { type: 'collect', target: 'esencia_fuego', count: 1, label: 'Consigue esencia de fuego' },
      { type: 'talk', target: 'vela_alquimista', count: 1, label: 'Entrega la esencia' },
    ],
    rewards: { gold: 150, xp: 140, items: [{ id: 'pocion_vida_mayor', qty: 1 }], rep: [{ faction: 'magos', amount: 10 }] },
    region: 'aldoria', consequence: 'Vela puede investigar la memoria de los monstruos.',
  },
  {
    id: 'mision_caceria', name: 'Caza de bandidos', giver: 'capitan_rowan', type: 'guild', level: 4,
    short: 'Detén la banda de bandidos.', desc: 'Una banda ha cortado la ruta comercial. Rowan quiere a sus líderes fuera de combate.',
    objectives: [
      { type: 'kill', target: 'bandido', count: 4, label: 'Derrota bandidos' },
      { type: 'talk', target: 'capitan_rowan', count: 1, label: 'Informa al capitán' },
    ],
    rewards: { gold: 260, xp: 250, items: [{ id: 'pocion_mana', qty: 2 }], rep: [{ faction: 'guardia', amount: 12 }, { faction: 'aventureros', amount: 8 }] },
    region: 'aldoria',
  },
  {
    id: 'mision_compania', name: 'No es un viaje solitario', giver: 'nara_hunter', type: 'personal', level: 2,
    short: 'Acompaña a Nara en su cacería.', desc: 'Nara necesita a alguien que cubra su retaguardia en la Cueva de los Lobos.',
    objectives: [
      { type: 'reach', x: 230, z: -190, radius: 24, count: 1, label: 'Acompaña a Nara' },
      { type: 'kill', target: 'lobo_salvaje', count: 3, label: 'Derrota lobos salvajes' },
      { type: 'talk', target: 'nara_hunter', count: 1, label: 'Habla con Nara' },
    ],
    rewards: { gold: 190, xp: 220, items: [{ id: 'arco_cazador', qty: 1 }], rep: [{ faction: 'aventureros', amount: 15 }] },
    region: 'aldoria', consequence: 'Nara confía en ti y puede seguirte en expediciones.',
  },
  {
    id: 'mision_ruinas', name: 'El latido de Vael', giver: 'sylara_mage', type: 'side', level: 6,
    short: 'Investiga las Ruinas de Vael.', desc: 'El archivo registra una anomalía en las ruinas. Descubre su origen sin detenerte.',
    objectives: [
      { type: 'reach', x: -320, z: -240, radius: 20, count: 1, label: 'Llega a las Ruinas de Vael' },
      { type: 'explore', target: 'ruinas_antiguas', count: 1, label: 'Explora el centro de las ruinas' },
      { type: 'talk', target: 'sylara_mage', count: 1, label: 'Informa a Sylara' },
    ],
    rewards: { gold: 340, xp: 420, items: [{ id: 'gema_bruta', qty: 2 }], rep: [{ faction: 'magos', amount: 18 }] },
    region: 'aldoria', consequence: 'Sylara encuentra un fragmento de un mapa anterior al sistema de reencarnación.',
  },
  {
    id: 'mision_negocio', name: 'Un favor para Lira', giver: 'lira_mercader', type: 'faction', level: 2,
    short: 'Transporta suministros de Lira.', desc: 'Lira necesita entregar un paquete de telas y hierbas a la plaza. Hazlo y conserva el pago.',
    objectives: [
      { type: 'reach', x: 14, z: 18, radius: 10, count: 1, label: 'Lleva el paquete a la plaza' },
      { type: 'talk', target: 'lira_mercader', count: 1, label: 'Confirma la entrega' },
    ],
    rewards: { gold: 95, xp: 75, rep: [{ faction: 'comerciantes', amount: 9 }] },
    region: 'aldoria',
  },
  {
    id: 'mision_templo', name: 'La pureza del faro', giver: 'hermano_paulo', type: 'side', level: 4,
    short: 'Limpia el faro del santuario.', desc: 'La luz del faro está turbia. Encuentra el cristal perdido y restáurala.',
    objectives: [
      { type: 'collect', target: 'gema_bruta', count: 1, label: 'Encuentra una gema' },
      { type: 'reach', x: 160, z: 240, radius: 16, count: 1, label: 'Lleva la gema al Santuario de la Luz' },
      { type: 'talk', target: 'hermano_paulo', count: 1, label: 'Informa a Paulo' },
    ],
    rewards: { gold: 220, xp: 280, items: [{ id: 'amuleto_lunar', qty: 1 }], rep: [{ faction: 'guardia', amount: 10 }] },
    region: 'aldoria', consequence: 'La baliza vuelve a guiar a los viajeros.',
  },
  {
    id: 'mision_espia', name: 'Sombras bajo el templo', giver: 'dama_iris', type: 'faction', level: 6,
    short: 'Una petición de la Casa Violeta.', desc: 'Iris cree que alguien está robando artefactos del templo. Descubre al responsable.',
    objectives: [
      { type: 'explore', target: 'santuario_luz', count: 1, label: 'Explora el santuario' },
      { type: 'kill', target: 'bandido_alto', count: 1, label: 'Derrota al líder de la banda' },
      { type: 'talk', target: 'dama_iris', count: 1, label: 'Informa a Iris' },
    ],
    rewards: { gold: 400, xp: 470, items: [{ id: 'anillo_aureo', qty: 1 }], rep: [{ faction: 'ladrones', amount: 15 }] },
    region: 'aldoria', consequence: 'La Casa Violeta te considera un aliado útil, aunque no de fiar.',
  },
  {
    id: 'mision_gremio_ranking', name: 'La marca de rango E', giver: 'maestra_elisabeth', type: 'guild', level: 5,
    short: 'Supera la evaluación de E a D.', desc: 'El gremio medirá tu fuerza contra una criatura. Gana para mejorar tu rango.',
    objectives: [
      { type: 'kill', target: 'goblin_scout', count: 3, label: 'Derrota exploradores goblin' },
      { type: 'equip', target: 'espada_oxidada', count: 1, label: 'Equipa una espada' },
      { type: 'talk', target: 'maestra_elisabeth', count: 1, label: 'Recibe tu rango' },
    ],
    rewards: { gold: 280, xp: 350, items: [{ id: 'espada_doble_aprendiz', qty: 1 }], rep: [{ faction: 'aventureros', amount: 18 }], skillPoints: 1 },
    requires: 'contrato_guild', region: 'aldoria',
  },
  {
    id: 'mision_companion_recluta', name: 'Una espada y una promesa', giver: 'kael_guerrero', type: 'personal', level: 8,
    short: 'Ayuda a Kael a encontrar una espada.', desc: 'Kael necesita acero de calidad y un material bestia de la Mina profunda. Reúne ambos y regresa.',
    objectives: [
      { type: 'collect', target: 'lingote_acero', count: 1, label: 'Consigue un lingote de acero' },
      { type: 'collect', target: 'gema_bruta', count: 2, label: 'Consigue 2 gemas brutas' },
      { type: 'talk', target: 'kael_guerrero', count: 1, label: 'Entrega los materiales' },
    ],
    rewards: { gold: 520, xp: 620, items: [{ id: 'espada_magica_inicial', qty: 1 }], rep: [{ faction: 'aventureros', amount: 22 }] },
    region: 'aldoria', consequence: 'Kael acepta ser compañero de misiones.',
  },
  {
    id: 'mision_boss', name: 'El rugido bajo la montaña', giver: 'maestra_elisabeth', type: 'dungeon', level: 12,
    short: 'Derrota al dragón joven.', desc: 'Un dragón ha tomado la Guarida de los Dragones. La capital necesita un héroe, no un mártir.',
    objectives: [
      { type: 'boss', target: 'dragon_joven', count: 1, label: 'Derrota al dragón joven' },
      { type: 'talk', target: 'maestra_elisabeth', count: 1, label: 'Informa a Elisabeth' },
    ],
    rewards: { gold: 1200, xp: 1500, items: [{ id: 'reliquia_alba', qty: 1 }], rep: [{ faction: 'aventureros', amount: 45 }], skillPoints: 2 },
    requires: 'mision_gremio_ranking', region: 'montanas_dragon', consequence: 'El nombre del héroe queda grabado en la historia de Aldoria.',
  },

  // ============================================================ GUERRA: HUMANOS vs BESTIAS vs DEMONIOS
  // Capítulo 1: La Alianza Rota
  {
    id: 'guerra_alianza', name: 'La Alianza Rota', giver: 'rey_aldric', type: 'main', level: 15,
    short: 'El Rey Aldric busca aliados contra la amenaza demoníaca.', desc: 'El Imperio Demoníaco avanza. Aldric necesita que viajes a Fangoria y negocies con el Rey Bestia Fenrir. La desconfianza es mutua.',
    objectives: [
      { type: 'reach', x: -640, z: -760, radius: 30, count: 1, label: 'Llega a Fangoria, capital del Reino Bestia' },
      { type: 'talk', target: 'rey_fenrir', count: 1, label: 'Habla con el Rey Bestia Fenrir' },
      { type: 'kill', target: 'lobo_sombra', count: 3, label: 'Demuestra tu valía: derrota lobos de sombra' },
      { type: 'talk', target: 'rey_fenrir', count: 1, label: 'Sella la alianza preliminar' },
    ],
    rewards: { gold: 800, xp: 1200, items: [{ id: 'colmino_lobo', qty: 5 }, { id: 'pocion_vida_mayor', qty: 3 }], rep: [{ faction: 'aventureros', amount: 30 }, { faction: 'guardia', amount: 20 }], skillPoints: 2 },
    next: 'guerra_elfos', region: 'reino_bestia', dialogueStart: 'fenrir_alliance', dialogueEnd: 'fenrir_alliance_done', consequence: 'Fangoria acepta enviar guerreros a la frontera. La desconfianza persiste.',
  },
  {
    id: 'guerra_elfos', name: 'El Velo de Lythien', giver: 'rey_aldric', type: 'main', level: 18,
    short: 'Consigue el apoyo de los elfos de Lythien.', desc: 'La Reina Elyndra guarda el Velo que protege el bosque ancestral. Su ayuda es vital, pero los elfos no confían en los humanos.',
    objectives: [
      { type: 'reach', x: -900, z: -120, radius: 25, count: 1, label: 'Llega a la Villa Élfica de Lythien' },
      { type: 'talk', target: 'reina_elyndra', count: 1, label: 'Audiencia con la Reina Elyndra' },
      { type: 'collect', target: 'hierba_lunar', count: 10, label: 'Ofrenda: 10 hierbas lunares para el Velo' },
      { type: 'kill', target: 'espectro', count: 2, label: 'Limpia la corrupción espectral en las fronteras' },
      { type: 'talk', target: 'reina_elyndra', count: 1, label: 'Recibe la bendición del Velo' },
    ],
    rewards: { gold: 1200, xp: 1800, items: [{ id: 'esencia_naturaleza', qty: 2 }, { id: 'arco_elfico', qty: 1 }], rep: [{ faction: 'aventureros', amount: 40 }, { faction: 'magos', amount: 25 }], skillPoints: 2 },
    requires: 'guerra_alianza', next: 'guerra_enanos', region: 'bosque_ancestral', dialogueStart: 'elyndra_veil', dialogueEnd: 'elyndra_veil_done', consequence: 'Los elfos envían arqueros y magos. El Velo se fortalece temporalmente.',
  },
  {
    id: 'guerra_enanos', name: 'Hierro de Kharun', giver: 'rey_aldric', type: 'main', level: 22,
    short: 'Asegura el acero enano para la guerra.', desc: 'El Señor Thorgrim controla las minas que alimentarán el esfuerzo bélico. Pero los enanos exigen un precio alto: la cabeza de un jefe orco.',
    objectives: [
      { type: 'reach', x: -1020, z: 620, radius: 25, count: 1, label: 'Llega a Kharun, Reino Enano' },
      { type: 'talk', target: 'senor_thorgrim', count: 1, label: 'Negocia con el Señor Thorgrim' },
      { type: 'boss', target: 'jefe_orco', count: 1, label: 'Derrota al Jefe de Guerra Orco en las Minas Profundas' },
      { type: 'collect', target: 'corona_orca', count: 1, label: 'Entrega la corona del Jefe Orco' },
      { type: 'talk', target: 'senor_thorgrim', count: 1, label: 'Sella el pacto de acero' },
    ],
    rewards: { gold: 2000, xp: 2500, items: [{ id: 'lingote_acero', qty: 10 }, { id: 'mandoble_acero', qty: 1 }], rep: [{ faction: 'aventureros', amount: 50 }, { faction: 'comerciantes', amount: 30 }], skillPoints: 3 },
    requires: 'guerra_elfos', next: 'guerra_porto', region: 'reino_enano', dialogueStart: 'thorgrim_iron', dialogueEnd: 'thorgrim_iron_done', consequence: 'Karhum suministra acero de guerra. Los enanos marchan hacia el sur.',
  },
  {
    id: 'guerra_porto', name: 'Oro y Sombras', giver: 'rey_aldric', type: 'main', level: 25,
    short: 'Consigue financiación y suministros en Porto Oro.', desc: 'El Príncipe Valdos controla el comercio. Su neutralidad es comprada, pero su precio es información sobre ambos bandos.',
    objectives: [
      { type: 'reach', x: 1160, z: 1120, radius: 30, count: 1, label: 'Llega a Porto Oro' },
      { type: 'talk', target: 'principe_mercader_valdos', count: 1, label: 'Negocia con el Príncipe Valdos' },
      { type: 'collect', target: 'moneda_oro', count: 50, label: 'Paga el anticipo: 50 monedas de oro' },
      { type: 'talk', target: 'principe_mercader_valdos', count: 1, label: 'Recibe los contratos de suministro' },
    ],
    rewards: { gold: 0, xp: 1500, items: [{ id: 'moneda_oro', qty: 100 }, { id: 'pocion_vida_mayor', qty: 10 }, { id: 'racion_viajero', qty: 20 }], rep: [{ faction: 'comerciantes', amount: 50 }, { faction: 'aventureros', amount: 20 }] },
    requires: 'guerra_enanos', next: 'guerra_refugio', region: 'ciudades_comerciales', dialogueStart: 'valdos_gold', dialogueEnd: 'valdos_gold_done', consequence: 'Porto Oro financia la campaña. Los suministros fluyen al frente.',
  },
  {
    id: 'guerra_refugio', name: 'El Norte Congelado', giver: 'rey_aldric', type: 'main', level: 28,
    short: 'Une a los supervivientes del norte.', desc: 'La Jefa Helga lidera a los clanes del norte. Su odio a los demonios es personal, pero necesitan equipo para el invierno eterno.',
    objectives: [
      { type: 'reach', x: -300, z: 1360, radius: 30, count: 1, label: 'Llega al Refugio Escarcha' },
      { type: 'talk', target: 'jefa_helga', count: 1, label: 'Habla con la Jefa Helga' },
      { type: 'kill', target: 'demonio_menor', count: 5, label: 'Elimina la avanzada demoníaca en las Tierras Congeladas' },
      { type: 'collect', target: 'esencia_hielo', count: 5, label: 'Recoge esencias de hielo para forjar armadura de invierno' },
      { type: 'talk', target: 'jefa_helga', count: 1, label: 'Une al norte a la causa' },
    ],
    rewards: { gold: 2500, xp: 3000, items: [{ id: 'botas_dragon', qty: 1 }, { id: 'armadura_dragon_menor', qty: 1 }], rep: [{ faction: 'aventureros', amount: 60 }, { faction: 'guardia', amount: 40 }], skillPoints: 3 },
    requires: 'guerra_porto', next: 'guerra_sello', region: 'tierras_congeladas', dialogueStart: 'helga_north', dialogueEnd: 'helga_north_done', consequence: 'Los clanes del norte marchan al sur. La primera línea de defensa está lista.',
  },

  // Capítulo 2: La Ofensiva
  {
    id: 'guerra_sello', name: 'El Primer Sello', giver: 'rey_aldric', type: 'main', level: 32,
    short: 'Rompe el primer sello del Imperio Demoníaco.', desc: 'Los ejércitos unidos marchan hacia la frontera. El primer sello demoníaco debe caer para avanzar.',
    objectives: [
      { type: 'reach', x: 980, z: -880, radius: 40, count: 1, label: 'Llega a la frontera del Imperio Demoníaco' },
      { type: 'kill', target: 'demonio_elite', count: 8, label: 'Rompe la vanguardia demoníaca' },
      { type: 'boss', target: 'general_azrael', count: 1, label: 'Derrota al General Azrael, Mano Derecha del Señor' },
      { type: 'interact', target: 'sello_demoniaco_1', count: 1, label: 'Destruye el Primer Sello con la Reliquia del Alba' },
    ],
    rewards: { gold: 5000, xp: 5000, items: [{ id: 'reliquia_alba', qty: 1 }, { id: 'espada_aurelion', qty: 1 }], rep: [{ faction: 'aventureros', amount: 100 }, { faction: 'guardia', amount: 80 }, { faction: 'magos', amount: 50 }], skillPoints: 4 },
    requires: 'guerra_refugio', next: 'guerra_segundo_sello', region: 'imperio_demoniaco', dialogueStart: 'azrael_fall', dialogueEnd: 'azrael_fall_done', consequence: 'El Primer Sello cae. El camino a la Ciudad de Ceniza se abre. Azrael huye herido.',
  },
  {
    id: 'guerra_segundo_sello', name: 'El Segundo Sello', giver: 'rey_aldric', type: 'main', level: 38,
    short: 'Enfrenta al Visir Malakar en la torre oscura.', desc: 'El Segundo Sello está custodiado por el Archimago Oscuro. Su magia prohibida distorsiona la realidad.',
    objectives: [
      { type: 'reach', x: 1020, z: -920, radius: 30, count: 1, label: 'Llega a la Torre del Visir' },
      { type: 'kill', target: 'demonio_hechicero', count: 10, label: 'Atraviesa la guardia arcana' },
      { type: 'boss', target: 'visir_malakar', count: 1, label: 'Derrota al Visir Malakar' },
      { type: 'interact', target: 'sello_demoniaco_2', count: 1, label: 'Rompe el Segundo Sello' },
    ],
    rewards: { gold: 8000, xp: 7500, items: [{ id: 'cristal_memoria', qty: 1 }, { id: 'guadana_nexo', qty: 1 }], rep: [{ faction: 'aventureros', amount: 150 }, { faction: 'magos', amount: 100 }], skillPoints: 4 },
    requires: 'guerra_sello', next: 'guerra_ciudad_ceniza', region: 'imperio_demoniaco', dialogueStart: 'malakar_fall', dialogueEnd: 'malakar_fall_done', consequence: 'El Segundo Sello cae. La Ciudad de Ceniza queda expuesta. Malakar es destruido.',
  },
  {
    id: 'guerra_ciudad_ceniza', name: 'Asedio a la Ciudad de Ceniza', giver: 'rey_aldric', type: 'main', level: 45,
    short: 'Toma la capital del Imperio Demoníaco.', desc: 'Los ejércitos aliados asedian la Ciudad de Ceniza. Las calles arden. El Señor Demonio observa desde su trono.',
    objectives: [
      { type: 'reach', x: 980, z: -880, radius: 20, count: 1, label: 'Entra en la Ciudad de Ceniza' },
      { type: 'kill', target: 'demonio_elite', count: 15, label: 'Limpia los distritos internos' },
      { type: 'kill', target: 'espectro_alto', count: 5, label: 'Destruye los anclajes espectrales' },
      { type: 'reach', x: 1120, z: -980, radius: 15, count: 1, label: 'Llega al Trono del Señor Demonio' },
    ],
    rewards: { gold: 12000, xp: 12000, items: [{ id: 'moneda_oscura', qty: 50 }, { id: 'nucleo_demonio', qty: 3 }], rep: [{ faction: 'aventureros', amount: 200 }, { faction: 'guardia', amount: 150 }, { faction: 'comerciantes', amount: 100 }], skillPoints: 5 },
    requires: 'guerra_segundo_sello', next: 'guerra_final', region: 'imperio_demoniaco', dialogueStart: 'city_siege', dialogueEnd: 'city_siege_done', consequence: 'La Ciudad de Ceniza cae. El Trono del Señor Demonio está al alcance. Comienza el fin.',
  },

  // Capítulo 3: El Final
  {
    id: 'guerra_final', name: 'El Juicio Final', giver: 'rey_aldric', type: 'main', level: 55,
    short: 'Enfrenta al Señor Demonio y decide el futuro de los reinos.', desc: 'El Señor Demonio te espera en su trono. Tras vencerlo, regresa ante Aldric y elige qué hacer con la victoria.',
    objectives: [
      { type: 'reach', x: 1120, z: -980, radius: 10, count: 1, label: 'Entra en la Sala del Trono' },
      { type: 'boss', target: 'senor_demonio', count: 1, label: 'Derrota al Señor Demonio' },
      { type: 'talk', target: 'rey_aldric', count: 1, label: 'Decide el destino de los reinos ante Aldric' },
    ],
    rewards: { gold: 25000, xp: 25000, items: [{ id: 'espada_destino', qty: 1 }, { id: 'cristal_memoria', qty: 1 }, { id: 'corona_demonio', qty: 1 }], rep: [{ faction: 'aventureros', amount: 500 }, { faction: 'guardia', amount: 400 }, { faction: 'magos', amount: 300 }, { faction: 'comerciantes', amount: 200 }], skillPoints: 10 },
    requires: 'guerra_ciudad_ceniza', region: 'imperio_demoniaco', dialogueStart: 'demon_lord_final', dialogueEnd: 'victory_eternal', consequence: 'El Señor Demonio cae. La guerra de tres razas termina. Comienza la Era de la Paz. El sistema de reencarnación se estabiliza.',
  },

  // ============================================================ MISIONES SECUNDARIAS DE GUERRA
  {
    id: 'guerra_espia_fangoria', name: 'Sombras en la Manada', giver: 'sabia_loba', type: 'side', level: 16,
    short: 'Un traidor entre las bestias.', desc: 'La Sabia Loba detecta magia demoníaca en uno de los alfas. Descubre al traidor antes de que ataque a Fenrir.',
    objectives: [
      { type: 'explore', target: 'fangoria_arena', count: 1, label: 'Investiga la arena de Fangoria' },
      { type: 'kill', target: 'bosque_sombra_alfa', count: 1, label: 'Enfrenta al Alfa corrompido' },
      { type: 'talk', target: 'sabia_loba', count: 1, label: 'Informa a la Sabia' },
    ],
    rewards: { gold: 600, xp: 800, items: [{ id: 'esencia_oscura', qty: 2 }], rep: [{ faction: 'aventureros', amount: 15 }] },
    requires: 'guerra_alianza', region: 'reino_bestia',
  },
  {
    id: 'guerra_sabotaje_enano', name: 'Sabotaje en las Minas', giver: 'maestra_runica', type: 'side', level: 24,
    short: 'Los demonios envenenan el acero.', desc: 'Brynja detecta esencia oscura en los lingotes. Encuentra la fuente en las Minas Profundas.',
    objectives: [
      { type: 'reach', x: -1150, z: 740, radius: 20, count: 1, label: 'Entra en las Minas Profundas' },
      { type: 'kill', target: 'demonio_menor', count: 4, label: 'Elimina a los corruptores' },
      { type: 'collect', target: 'esencia_oscura', count: 3, label: 'Recoge muestras del veneno' },
      { type: 'talk', target: 'maestra_runica', count: 1, label: 'Entrega las pruebas a Brynja' },
    ],
    rewards: { gold: 1000, xp: 1200, items: [{ id: 'anillo_poder', qty: 1 }], rep: [{ faction: 'comerciantes', amount: 20 }, { faction: 'magos', amount: 15 }] },
    requires: 'guerra_enanos', region: 'reino_enano',
  },
  {
    id: 'guerra_contrabando', name: 'Rutas de Contrabando', giver: 'mercader_zorro', type: 'side', level: 20,
    short: 'Armas demoníacas cruzan la frontera.', desc: 'El Zorro Plateado rastrea un cargamento de armas oscuras. Intercepta la caravana antes de que llegue a manos enemigas.',
    objectives: [
      { type: 'reach', x: -640, z: -760, radius: 100, count: 1, label: 'Emboscada en la ruta Fangoria-Aldoria' },
      { type: 'kill', target: 'bandido_lider', count: 1, label: 'Derrota al líder de la caravana' },
      { type: 'collect', target: 'arma_demonio', count: 2, label: 'Incauta las armas demoníacas' },
    ],
    rewards: { gold: 1500, xp: 1500, items: [{ id: 'esencia_oscura', qty: 3 }], rep: [{ faction: 'comerciantes', amount: 25 }, { faction: 'aventureros', amount: 20 }] },
    requires: 'guerra_alianza', region: 'reino_bestia',
  },
  {
    id: 'guerra_refugio_antiguo', name: 'El Refugio Olvidado', giver: 'jefa_helga', type: 'side', level: 30,
    short: 'Un antiguo búnker bajo el hielo.', desc: 'Helga recuerda leyendas de un refugio de la era anterior. Podría contener armamento decisivo.',
    objectives: [
      { type: 'reach', x: -420, z: 1480, radius: 20, count: 1, label: 'Llega a la Caverna de Hielo Eterno' },
      { type: 'explore', target: 'caverna_hielo', count: 1, label: 'Encuentra la entrada al búnker' },
      { type: 'boss', target: 'dragon_mediano', count: 1, label: 'Derrota al guardián draconico' },
      { type: 'talk', target: 'jefa_helga', count: 1, label: 'Reporta el hallazgo' },
    ],
    rewards: { gold: 3000, xp: 3500, items: [{ id: 'arma_dragon', qty: 1 }], rep: [{ faction: 'aventureros', amount: 40 }, { faction: 'guardia', amount: 30 }] },
    requires: 'guerra_refugio', region: 'tierras_congeladas',
  },

  // ============================================================ JEFES OCULTOS DEL BOSQUE
  {
    id: 'caza_sombra_alfa', name: 'La Sombra Alfa', giver: 'nara_hunter', type: 'bounty', level: 14,
    short: 'Caza a la bestia que acecha el Bosque Ancestral.', desc: 'Una presencia antigua despierta en el claro prohibido. Nara pide ayuda para enfrentarla.',
    objectives: [
      { type: 'reach', x: -1080, z: -260, radius: 30, count: 1, label: 'Llega al Templo de las Raíces' },
      { type: 'boss', target: 'bosque_sombra_alfa', count: 1, label: 'Derrota a la Sombra Alfa del Bosque' },
      { type: 'talk', target: 'nara_hunter', count: 1, label: 'Cuéntale a Nara lo que viste' },
    ],
    rewards: { gold: 800, xp: 1000, items: [{ id: 'colmino_alfa', qty: 1 }, { id: 'armadura_sombra', qty: 1 }], rep: [{ faction: 'aventureros', amount: 25 }] },
    region: 'bosque_ancestral', consequence: 'El claro vuelve a la calma. Los lobos dejan de aullar en la noche.',
  },
  {
    id: 'caza_rey_lobo', name: 'El Rey del Claro', giver: 'grim_hunter', type: 'bounty', level: 28,
    short: 'La leyenda del Rey Lobo es real.', desc: 'Grim rastrea una bestia alfa de poder inmenso en los bosques de Aldoria. La recompensa es legendaria.',
    objectives: [
      { type: 'reach', x: 180, z: 120, radius: 40, count: 1, label: 'Encuentra el Claro del Rey Lobo' },
      { type: 'boss', target: 'claro_rey_lobo', count: 1, label: 'Derrota al Rey Lobo del Claro' },
      { type: 'talk', target: 'grim_hunter', count: 1, label: 'Cobra la recompensa de Grim' },
    ],
    rewards: { gold: 2000, xp: 2500, items: [{ id: 'colmino_rey_lobo', qty: 1 }, { id: 'corona_lobo', qty: 1 }], rep: [{ faction: 'aventureros', amount: 50 }] },
    region: 'aldoria', consequence: 'La manada acepta al nuevo alfa. Los lobos de Aldoria dejan de atacar viajeros.',
  },

  // ============================================================ MAZMORRAS DE REINOS
  {
    id: 'fangoria_arena', name: 'Arena de Fangoria', giver: 'rey_fenrir', type: 'dungeon', level: 32,
    short: 'Demuestra tu fuerza en la arena bestial.', desc: 'El Campeón de Fangoria espera retadores. Solo los dignos ganan el respeto de las bestias.',
    objectives: [
      { type: 'reach', x: -640, z: -760, radius: 50, count: 1, label: 'Entra en la Arena de Fangoria' },
      { type: 'boss', target: 'campeon_fangoria', count: 1, label: 'Derrota al Campeón de Fangoria' },
      { type: 'talk', target: 'rey_fenrir', count: 1, label: 'Recibe el título de Campeón' },
    ],
    rewards: { gold: 3000, xp: 4000, items: [{ id: 'arma_campeon', qty: 1 }, { id: 'trofeo_campeon', qty: 1 }], rep: [{ faction: 'aventureros', amount: 60 }] },
    region: 'reino_bestia',
  },
  {
    id: 'abismo_bestia', name: 'Abismo de la Bestia', giver: 'alfa_sombra', type: 'dungeon', level: 38,
    short: 'Desciende al corazón de la oscuridad bestial.', desc: 'Bajo Fangoria yace el Abismo. La Bestia del Abismo despierta cada siglo. Deténla antes de que salga.',
    objectives: [
      { type: 'reach', x: -700, z: -820, radius: 20, count: 1, label: 'Encuentra la entrada al Abismo' },
      { type: 'boss', target: 'bestia_abismo', count: 1, label: 'Derrota a la Bestia del Abismo' },
      { type: 'talk', target: 'rey_fenrir', count: 1, label: 'Reporta la victoria al Rey' },
    ],
    rewards: { gold: 5000, xp: 6000, items: [{ id: 'corazon_abismo', qty: 1 }, { id: 'arma_abismo', qty: 1 }], rep: [{ faction: 'aventureros', amount: 100 }] },
    region: 'reino_bestia',
  },
  {
    id: 'convocatoria_real', name: 'La convocatoria del rey', giver: 'rey_aldric', type: 'main', level: 20,
    short: 'Investiga el primer sello demoníaco.',
    desc: 'El Rey Aldric recibió informes de que el sello de las tierras de ceniza se debilita. Marca su ubicación, derrota a la guardia demoníaca y vuelve con un informe verificable.',
    objectives: [
      { type: 'reach', x: 1000, z: -850, radius: 35, count: 1, label: 'Llega al Primer Sello Demoníaco' },
      { type: 'explore', target: 'sello_demoniaco_1', count: 1, label: 'Examina el sello y registra sus marcas' },
      { type: 'kill', target: 'demonio_menor', count: 3, label: 'Derrota a tres demonios menores' },
      { type: 'talk', target: 'rey_aldric', count: 1, label: 'Entrega el informe al Rey Aldric' },
    ],
    rewards: { gold: 1800, xp: 2400, items: [{ id: 'gema_bruta', qty: 4 }, { id: 'pocion_vida_mayor', qty: 2 }], rep: [{ faction: 'aventureros', amount: 30 }, { faction: 'guardia', amount: 20 }], skillPoints: 2 },
    region: 'imperio_demoniaco', consequence: 'La corona confirma la amenaza y autoriza a los aventureros de rango C a coordinarse con los reinos aliados.',
  },
];

export const QUEST_BY_ID = new Map(QUESTS.map(q => [q.id, q]));
