import type { NpcDef } from './types';
import { ALDORIA_SETTLEMENTS } from './aldoriaSettlements';
import { createAmbientCitizen } from '../game/CitizenRoster';

const LOCAL_GOODS: Record<string, string[]> = {
  hierbas: ['hierba_curativa', 'pocion_menor'],
  hortalizas: ['manzana', 'sopa_caliente'],
  cantería: ['mineral_hierro', 'gema_bruta'],
  madera: ['madera', 'flecha_cazador'],
  cereales: ['trigo', 'pan_duro'],
  pieles: ['cuero', 'carne_asada'],
  pesca: ['pescado', 'sal'],
  telas: ['tela', 'racion_viajero'],
};

const aldoriaWorkers = ALDORIA_SETTLEMENTS.flatMap(place => {
  const goods = [...LOCAL_GOODS[place.trade], 'racion_viajero'].filter((id, index, all) => all.indexOf(id) === index);
  const base = createAmbientCitizen(place.id, 4, [0, 8]);
  const smith = createAmbientCitizen(place.id, 0, [9, -12]);
  const schedule: NpcDef['schedule'] = [
    { h0: 7, h1: 12, place: 'work' },
    { h0: 12, h1: 13, place: 'home' },
    { h0: 13, h1: 19, place: 'work' },
    { h0: 19, h1: 7, place: 'home' },
  ];
  const smithGoods = ['mineral_hierro', 'daga_aprendiz'];
  return [
    {
      ...base, id: place.id + '_comerciante', title: 'Comerciante de ' + place.name, role: 'merchant',
      home: [-9, -12], schedule: schedule.map(entry => entry.place === 'work' ? { ...entry, place: 'market' } : entry), services: ['shop'], profession: 'merchant',
      shop: goods, professionStock: Object.fromEntries(goods.map(id => [id, 8])), restockRate: 1,
      dialogue: 'aldoria_local_merchant',
    },
    {
      ...smith, id: place.id + '_herrero', title: 'Herrero de ' + place.name, role: 'blacksmith',
      home: [9, 12], schedule, services: ['forge', 'shop'], profession: 'blacksmith',
      shop: smithGoods, professionStock: Object.fromEntries(smithGoods.map(id => [id, 5])), restockRate: 1,
      dialogue: 'aldoria_local_smith',
    },
  ] satisfies NpcDef[];
});

const appearance = (sex: 'male' | 'female' | 'neutral', skin = '#f2c9a6', hair = '#332a3a', eye = '#4aa8ff', outfit = '#3b4a6b') => ({
  sex, age: 20, height: 1, build: 1, skin, hairStyle: 0, hairColor: hair,
  eyeColor: eye, face: 0, outfit: 0, outfitColor: outfit, voice: 0,
});

export const NPCS: NpcDef[] = [
  ...aldoriaWorkers,
  // ============================================================ ALDORIA (Humanos)
  {
    id: 'rey_aldric', name: 'Rey Aldric I', title: 'Rey de Aldoria', age: 52,
    race: 'humano', role: 'king', personality: 'Sabio, justo y cargado con el peso de la corona.', story: 'Último descendiente de la línea fundadora. Busca unir a las razas contra la amenaza demoníaca.', town: 'aldoria', home: [0, 52], work: [0, 52],
    schedule: [
      { h0: 8, h1: 14, place: 'work', pos: [0, 52] },
      { h0: 14, h1: 18, place: 'guild', pos: [18, 24] },
      { h0: 18, h1: 22, place: 'work', pos: [0, 52] },
      { h0: 22, h1: 8, place: 'home', pos: [0, 52] },
    ], appearance: appearance('male', '#e0b18b', '#c8a878', '#4aa8ff', '#8a6a3a'),
    services: ['guild', 'train'], dialogue: 'aldric_king', relationStart: 10, faction: 'guardia',
  },
  {
    id: 'maestra_elisabeth', name: 'Elisabeth von Aldoria', title: 'Maestra del gremio', age: 41,
    race: 'humano', role: 'guildmaster', personality: 'Práctica, justa y ordenada.', story: 'Fundó el registro de Aldoria y conoce el secreto del primer Contrato de reencarnación.', town: 'aldoria', home: [18, 24], work: [18, 24],
    schedule: [
      { h0: 7, h1: 18, place: 'guild', pos: [18, 24] },
      { h0: 18, h1: 23, place: 'tavern', pos: [8, 26] },
      { h0: 23, h1: 7, place: 'home', pos: [22, 30] },
    ], appearance: appearance('female', '#edc3a0', '#9a7048', '#4aa8ff', '#4a3a6b'),
    services: ['guild', 'train'], dialogue: 'elisabeth_intro', relationStart: 5, faction: 'aventureros', romanceable: true,
  },
  {
    id: 'capitan_rowan', name: 'Capitán Rowan', title: 'Capitán de la guardia', age: 38,
    race: 'humano', role: 'guard', personality: 'Serio, protector y leal.',
    story: 'Protege las puertas de Aldoria y conoce el túnel bajo la muralla.', town: 'aldoria', home: [-28, 12], work: [0, 62],
    schedule: [
      { h0: 6, h1: 14, place: 'patrol', pos: [0, 40] },
      { h0: 14, h1: 22, place: 'guild', pos: [18, 24] },
      { h0: 22, h1: 6, place: 'home', pos: [-28, 12] },
    ], appearance: appearance('male', '#c98f70', '#312a2a', '#6f8fbf', '#32456a'),
    services: ['guild'], dialogue: 'rowan_guard', relationStart: 0, faction: 'guardia',
  },
  {
    id: 'borin_dwarven', name: 'Borin Herracero', title: 'Herrero maestro', age: 47,
    race: 'enano', role: 'blacksmith', personality: 'Gruñón, perfeccionista y generoso con los aprendices.', story: 'Forjó la primera espada capaz de contener una esencia.', town: 'aldoria', home: [28, 28], work: [26, 30],
    schedule: [
      { h0: 6, h1: 19, place: 'work', pos: [26, 30] },
      { h0: 19, h1: 22, place: 'tavern', pos: [8, 26] },
      { h0: 22, h1: 6, place: 'home', pos: [28, 28] },
    ], appearance: appearance('male', '#c99172', '#5a352c', '#d8a54a', '#6a4038'),
    services: ['forge', 'shop'], shop: ['espada_oxidada', 'daga_aprendiz', 'espada_doble_aprendiz', 'arco_cazador', 'ballesta_simple', 'baston_aprendiz', 'hacha_lenador', 'lanza_milicia', 'mandoble_pesado', 'guadana_ritual', 'mazo_guerra', 'escudo_madera', 'espada_magica_inicial', 'coraza_aldoria', 'casco_vanguardia', 'guantes_artesano', 'botas_viaje'],
    dialogue: 'borin_forge', relationStart: 2, faction: 'comerciantes',
    profession: 'blacksmith', professionTier: 2, professionStock: { 'espada_oxidada': 3, 'daga_aprendiz': 5, 'espada_doble_aprendiz': 2, 'arco_cazador': 4, 'escudo_madera': 6, 'hacha_lenador': 3, 'lanza_milicia': 4 }, restockRate: 8,
  },
  {
    id: 'lira_mercader', name: 'Lira de los Mares', title: 'Mercadera errante', age: 29,
    race: 'humano', role: 'merchant', personality: 'Carismática, curiosa y siempre calculando una ventaja.', story: 'Comercia entre Porto Oro y Aldoria; conoce los caminos de la costa y los atajos entre ambas ciudades.', town: 'aldoria', home: [-18, 26], work: [14, 18],
    schedule: [
      { h0: 8, h1: 20, place: 'market', pos: [14, 18] },
      { h0: 20, h1: 23, place: 'tavern', pos: [8, 26] },
      { h0: 23, h1: 8, place: 'home', pos: [-18, 26] },
    ], appearance: appearance('female', '#e7bb98', '#6a3c2a', '#7fc4ff', '#7a3a4a'),
    services: ['shop'], shop: ['pocion_menor', 'pocion_mana', 'pocion_vida_mayor', 'pocion_resistencia', 'pan_duro', 'racion_viajero', 'manzana', 'carne_asada', 'sopa_caliente', 'hierba_curativa', 'hierba_lunar', 'flor_sangre', 'mineral_hierro', 'cuero', 'tela', 'madera', 'flecha_cazador', 'perno_ballesta', 'mapa_aldoria', 'libro_espadas', 'libro_magia'],
    dialogue: 'lira_market', relationStart: 4, faction: 'comerciantes', romanceable: true,
    profession: 'merchant', professionTier: 2, professionStock: { 'pocion_menor': 12, 'pocion_mana': 8, 'pocion_vida_mayor': 4, 'pocion_resistencia': 6, 'pan_duro': 15, 'racion_viajero': 10, 'manzana': 20, 'carne_asada': 8, 'sopa_caliente': 5, 'hierba_curativa': 15, 'hierba_lunar': 6, 'flor_sangre': 8, 'mineral_hierro': 10, 'cuero': 12, 'tela': 15, 'madera': 20, 'flecha_cazador': 40, 'perno_ballesta': 30 }, restockRate: 12,
  },
  {
    id: 'ines_panadera', name: 'Inés Molinera', title: 'Panadera de Aldoria', age: 36,
    race: 'humano', role: 'merchant', town: 'aldoria', home: [-12, 20], work: [-9, 14],
    personality: 'Madrugadora y atenta con los viajeros.',
    story: 'Amasa antes del alba y lleva su primera hornada a la plaza.',
    schedule: [
      { h0: 5, h1: 8, place: 'work' },
      { h0: 8, h1: 17, place: 'market', pos: [-9, 12] },
      { h0: 17, h1: 20, place: 'tavern', pos: [-10, 18] },
      { h0: 20, h1: 5, place: 'home' },
    ],
    appearance: appearance('female', '#bc8a69', '#483126', '#745442', '#90815a'),
    shop: ['pan_duro', 'racion_viajero'], services: ['shop'], dialogue: 'ines_bakery',
    relationStart: 3, faction: 'comerciantes', profession: 'cook', professionTier: 1,
    professionStock: { pan_duro: 18, racion_viajero: 6 }, restockRate: 6,
  },
  {
    id: 'vela_alquimista', name: 'Vela Moonbloom', title: 'Alquimista itinerante', age: 34,
    race: 'elfo', role: 'alchemist', personality: 'Curiosa, efímera y siempre calculando el precio de sus mezclas.', story: 'Estudia cómo la memoria se conserva en las flores lunares.', town: 'aldoria', home: [-22, 18], work: [-30, 42],
    schedule: [
      { h0: 9, h1: 20, place: 'work', pos: [-30, 42] },
      { h0: 20, h1: 23, place: 'tavern', pos: [8, 26] },
      { h0: 23, h1: 9, place: 'home', pos: [-22, 18] },
    ], appearance: appearance('female', '#efd0b5', '#c4d8e8', '#9fe8ff', '#315a6a'),
    services: ['alchemy', 'shop'], shop: ['pocion_menor', 'pocion_mana', 'pocion_vida_mayor', 'pocion_resistencia', 'pocion_antidoto', 'hierba_curativa', 'hierba_lunar', 'flor_sangre', 'esencia_magica', 'esencia_fuego', 'esencia_hielo', 'esencia_viento', 'esencia_rayo', 'gema_bruta'],
    dialogue: 'vela_alchemy', relationStart: 3, faction: 'magos', romanceable: true,
    profession: 'alchemist', professionTier: 2, professionStock: { 'pocion_menor': 10, 'pocion_mana': 6, 'pocion_vida_mayor': 3, 'pocion_resistencia': 5, 'pocion_antidoto': 4 }, restockRate: 10,
  },
  {
    id: 'sacerdote_orin', name: 'Orin del Alba', title: 'Sacerdote de la Luz', age: 52,
    race: 'humano', role: 'priest', personality: 'Sereno, sabio, suavemente incorregible.', story: 'Custodia el santuario donde se escuchan las voces del sistema de reencarnación.', town: 'aldoria', home: [4, 42], work: [0, 56],
    schedule: [
      { h0: 5, h1: 21, place: 'temple', pos: [0, 56] },
      { h0: 21, h1: 23, place: 'temple', pos: [0, 50] },
      { h0: 23, h1: 5, place: 'home', pos: [4, 42] },
    ], appearance: appearance('male', '#e2b997', '#e8e0d0', '#ffe98a', '#e5dfc8'),
    services: ['heal', 'train'], dialogue: 'orin_light', relationStart: 6, faction: 'guardia',
  },
  {
    id: 'inara_academica', name: 'Inara Valeris', title: 'Magus de la Academia', age: 31,
    race: 'elfo', role: 'mage', personality: 'Intensa, elegante y celosa de su propio método.', story: 'Investiga las afinidades elementales y sus combinaciones.', town: 'aldoria', home: [-12, 38], work: [12, 34],
    schedule: [
      { h0: 8, h1: 19, place: 'work', pos: [12, 34] },
      { h0: 19, h1: 22, place: 'temple', pos: [0, 54] },
      { h0: 22, h1: 23, place: 'tavern', pos: [8, 26] },
      { h0: 23, h1: 8, place: 'home', pos: [-12, 38] },
    ], appearance: appearance('female', '#e5bea0', '#7560a8', '#c56bff', '#3f315e'),
    services: ['train', 'shop'], shop: ['libro_magia', 'baston_aprendiz', 'espada_magica_inicial', 'manto_hechicero', 'esencia_magica'],
    dialogue: 'inara_magic', relationStart: 2, faction: 'magos', romanceable: true,
  },
  {
    id: 'tabernero_omar', name: 'Omar del Yunque', title: 'Tabernero', age: 43,
    race: 'humano', role: 'innkeeper', personality: 'Rumoreador, cordial y siempre tiene una habitación libre.', story: 'Escucha rumores de todo el reino y cobra por los mensajes.', town: 'aldoria', home: [10, 30], work: [8, 26],
    schedule: [
      { h0: 8, h1: 22, place: 'work', pos: [8, 26] },
      { h0: 22, h1: 8, place: 'home', pos: [10, 30] },
    ], appearance: appearance('male', '#c99070', '#4a3028', '#9a6a3a', '#7a4a34'),
    services: ['inn', 'shop'], shop: ['pan_duro', 'racion_viajero', 'carne_asada', 'sopa_caliente', 'pocion_menor'],
    dialogue: 'omar_tavern', relationStart: 1, faction: 'comerciantes',
    profession: 'cook', professionTier: 2, professionStock: { 'pan_duro': 20, 'racion_viajero': 10, 'carne_asada': 8, 'sopa_caliente': 5, 'pocion_menor': 6 }, restockRate: 10,
  },
  {
    id: 'nara_hunter', name: 'Nara Cuervo', title: 'Cazadora de la Erika', age: 25,
    race: 'humano', role: 'adventurer', personality: 'Directa, curiosidad salvaje y leal a sus amigos.', story: 'Busca una prueba en la Cueva de los Lobos.', town: 'aldoria', home: [-10, 20], work: [0, 70],
    schedule: [
      { h0: 7, h1: 13, place: 'patrol', pos: [0, 74] },
      { h0: 13, h1: 18, place: 'market', pos: [14, 18] },
      { h0: 18, h1: 23, place: 'tavern', pos: [8, 26] },
      { h0: 23, h1: 7, place: 'home', pos: [-10, 20] },
    ], appearance: appearance('female', '#d9a27d', '#5a3a2a', '#7fd8a2', '#3d634c'),
    services: ['guild'], dialogue: 'nara_hunt', relationStart: 8, companion: true, romanceable: true, class: 'archer', level: 4, faction: 'aventureros',
  },
  {
    id: 'kael_guerrero', name: 'Kael de la Espada Rota', title: 'Espadachín errante', age: 36,
    race: 'humano', role: 'adventurer', personality: 'Callado, honorable y obstinadamente leal.', story: 'Busca al dragón que le rompió su espada.', town: 'aldoria', home: [24, 20], work: [-4, 44],
    schedule: [
      { h0: 6, h1: 12, place: 'market', pos: [14, 18] },
      { h0: 12, h1: 18, place: 'guild', pos: [18, 24] },
      { h0: 18, h1: 23, place: 'tavern', pos: [8, 26] },
      { h0: 23, h1: 6, place: 'home', pos: [24, 20] },
    ], appearance: appearance('male', '#d49a78', '#28222d', '#d8b46a', '#6a2838'),
    services: ['guild'], dialogue: 'kael_sword', relationStart: 7, companion: true, romanceable: true, class: 'swordsman', level: 7, faction: 'aventureros',
  },
  {
    id: 'mira_hechicera', name: 'Mira Brasaluna', title: 'Aprendiz hechicera', age: 19,
    race: 'humano', role: 'adventurer', personality: 'Alegre, torpe y peligrosa en experimentos.', story: 'Aprendió a lanzar fuego antes que a hornear pan.', town: 'aldoria', home: [-26, 30], work: [12, 34],
    schedule: [
      { h0: 8, h1: 18, place: 'work', pos: [12, 34] },
      { h0: 18, h1: 23, place: 'tavern', pos: [8, 26] },
      { h0: 23, h1: 8, place: 'home', pos: [-26, 30] },
    ], appearance: appearance('female', '#edc09d', '#7a4b8a', '#c56bff', '#4d3565'),
    services: ['guild'], dialogue: 'mira_spark', relationStart: 9, companion: true, romanceable: true, class: 'mage', level: 3, faction: 'magos',
  },
  {
    id: 'torin_vagabundo', name: 'Torin', title: 'Mensajero de la Cúpula', age: 27,
    race: 'semihumano', role: 'villager', personality: 'Inquieto, discreto y adicto a los secretos.', story: 'Transporta mensajes entre facciones sin preguntar demasiado.', town: 'aldoria', home: [-16, 14], work: [6, 16],
    schedule: [
      { h0: 6, h1: 16, place: 'market', pos: [14, 18] },
      { h0: 16, h1: 23, place: 'tavern', pos: [8, 26] },
      { h0: 23, h1: 6, place: 'home', pos: [-16, 14] },
    ], appearance: appearance('male', '#b98968', '#34303d', '#9fe8ff', '#26384a'),
    services: [], dialogue: 'torin_rumor', relationStart: 0, faction: 'ladrones',
  },
  {
    id: 'sylara_mage', name: 'Sylara', title: 'Archivista de la torre', age: 44,
    race: 'elfo', role: 'mage', personality: 'Distraída, formidable y amante de los libros.', story: 'Puede decirte el destino de cualquier documento de Aldoria.', town: 'aldoria', home: [16, 36], work: [20, 44],
    schedule: [
      { h0: 8, h1: 20, place: 'work', pos: [20, 44] },
      { h0: 20, h1: 23, place: 'home', pos: [16, 36] },
      { h0: 23, h1: 8, place: 'home', pos: [16, 36] },
    ], appearance: appearance('female', '#e4c1a2', '#d8d0e8', '#a8ffe0', '#343552'),
    services: ['train'], dialogue: 'sylara_archive', relationStart: 1, faction: 'magos',
  },
  {
    id: 'hermano_paulo', name: 'Paulo de la Luz', title: 'Hermano novicio', age: 23,
    race: 'humano', role: 'priest', personality: 'Inocente, devoto y valiente a su manera.', story: 'Sueña con explorar las ruinas del viejo mundo.', town: 'aldoria', home: [2, 46], work: [0, 58],
    schedule: [
      { h0: 5, h1: 22, place: 'temple', pos: [0, 58] },
      { h0: 22, h1: 5, place: 'home', pos: [2, 46] },
    ], appearance: appearance('male', '#d8a886', '#6b4b38', '#fff4b8', '#e8ddc0'),
    services: ['heal'], dialogue: 'paulo_faith', relationStart: 5, faction: 'guardia',
  },
  {
    id: 'dama_iris', name: 'Iris de la Casa Violeta', title: 'Patrona de la Casa Violeta', age: 35,
    race: 'humano', role: 'noble', personality: 'Elegante, ambiciosa y estratégica.', story: 'Financia aventureros y también compra sus lealtades.', town: 'aldoria', home: [-8, 50], work: [-20, 34],
    schedule: [
      { h0: 9, h1: 17, place: 'work', pos: [-20, 34] },
      { h0: 17, h1: 22, place: 'market', pos: [14, 18] },
      { h0: 22, h1: 9, place: 'home', pos: [-8, 50] },
    ], appearance: appearance('female', '#edc2a0', '#4b274f', '#d9a2ff', '#6b285b'),
    services: ['shop'], shop: ['libro_magia', 'espada_magica_inicial', 'pocion_vida_mayor', 'reliquia_alba'],
    dialogue: 'iris_noble', relationStart: 0, faction: 'ladrones',
  },
  {
    id: 'anclote_market', name: 'Anclote', title: 'Mercader de mariscos', age: 50,
    race: 'semihumano', role: 'merchant', personality: 'Gruñón, puntual y obsesionado con la pesca.', story: 'Vende pescado fresco y rumores de los puertos.', town: 'aldoria', home: [20, 18], work: [18, 14],
    schedule: [
      { h0: 5, h1: 18, place: 'market', pos: [18, 14] },
      { h0: 18, h1: 22, place: 'tavern', pos: [8, 26] },
      { h0: 22, h1: 5, place: 'home', pos: [20, 18] },
    ], appearance: appearance('male', '#8f7a68', '#4d5c6a', '#7fc4ff', '#35566b'),
    services: ['shop'], shop: ['pescado', 'sal', 'racion_viajero', 'carne_asada', 'manzana'],
    dialogue: 'anclote_fish', relationStart: 0, faction: 'comerciantes',
  },
  {
    id: 'ayla_guardia', name: 'Ayla', title: 'Guardia Urbana', age: 24,
    race: 'humano', role: 'guard', personality: 'Responsable, cordial y sonriente.', story: 'Protege a los niños del barrio alto.', town: 'aldoria', home: [-20, 16], work: [6, 20],
    schedule: [
      { h0: 6, h1: 14, place: 'patrol', pos: [6, 20] },
      { h0: 14, h1: 22, place: 'market', pos: [14, 18] },
      { h0: 22, h1: 6, place: 'home', pos: [-20, 16] },
    ], appearance: appearance('female', '#d39a78', '#6a4230', '#6f9fdf', '#354b6b'),
    services: ['guild'], dialogue: 'ayla_patrol', relationStart: 2, faction: 'guardia',
  },
  {
    id: 'grim_hunter', name: 'Grim', title: 'Cazador de recompensas', age: 39,
    race: 'semihumano', role: 'adventurer', personality: 'Cínico, leal a su código y de los malos.', story: 'Caza goblins desde que el viejo mundo colapsó.', town: 'aldoria', home: [6, 18], work: [-22, 58],
    schedule: [
      { h0: 7, h1: 17, place: 'guild', pos: [18, 24] },
      { h0: 17, h1: 23, place: 'tavern', pos: [8, 26] },
      { h0: 23, h1: 7, place: 'home', pos: [6, 18] },
    ], appearance: appearance('male', '#92745f', '#2d2830', '#c56bff', '#3b3140'),
    services: ['guild'], dialogue: 'grim_bounty', relationStart: -2, companion: true, class: 'assassin', level: 10, faction: 'aventureros',
  },
  {
    id: 'heidi_farmer', name: 'Heidi Greenhill', title: 'Agricultora', age: 33,
    race: 'humano', role: 'villager', personality: 'Práctica, cálida y muy organizada.', story: 'Alimenta a Aldoria con su granja al oeste.', town: 'aldoria', home: [-30, 8], work: [-34, 2],
    schedule: [
      { h0: 6, h1: 18, place: 'work', pos: [-34, 2] },
      { h0: 18, h1: 22, place: 'market', pos: [14, 18] },
      { h0: 22, h1: 6, place: 'home', pos: [-30, 8] },
    ], appearance: appearance('female', '#dba47e', '#7a4f2f', '#9ad66b', '#597a3f'),
    services: ['shop'], shop: ['manzana', 'trigo', 'pan_duro', 'racion_viajero'],
    dialogue: 'heidi_farm', relationStart: 3, faction: 'comerciantes',
  },
  {
    id: 'sir_aldric', name: 'Sir Aldric', title: 'Caballero retirado', age: 58,
    race: 'humano', role: 'trainer', personality: 'Disciplinado, heroico e incapaz de rehusar un duelo.', story: 'Combatió en las puertas de las Ruinas de Vael.', town: 'aldoria', home: [12, 50], work: [-12, 32],
    schedule: [
      { h0: 6, h1: 12, place: 'market', pos: [14, 18] },
      { h0: 12, h1: 19, place: 'work', pos: [-12, 32] },
      { h0: 19, h1: 23, place: 'tavern', pos: [8, 26] },
      { h0: 23, h1: 6, place: 'home', pos: [12, 50] },
    ], appearance: appearance('male', '#e0b18b', '#d7d7df', '#6f8fbf', '#9a9aab'),
    services: ['train', 'guild'], dialogue: 'aldric_train', relationStart: 4, faction: 'guardia',
  },

  // ============================================================ FANGORIA (Reino Bestia)
  {
    id: 'rey_fenrir', name: 'Rey Bestia Fenrir', title: 'Señor de las Bestias', age: 120,
    race: 'semihumano', role: 'king', personality: 'Fiero, pragmático y protector de su manada.', story: 'Une a las tribus bestiales bajo una sola bandera. Respetado y temido por igual.', town: 'fangoria', home: [0, 0], work: [0, 0],
    schedule: [
      { h0: 9, h1: 15, place: 'work', pos: [0, 0] },
      { h0: 15, h1: 19, place: 'guild', pos: [0, -20] },
      { h0: 19, h1: 22, place: 'market', pos: [20, 10] },
      { h0: 22, h1: 9, place: 'home', pos: [0, 0] },
    ], appearance: appearance('male', '#8a6a4a', '#2a2a2a', '#ff8a2a', '#5a3a2a'),
    services: ['guild', 'train', 'shop'], shop: ['arma_campeon', 'armadura_alfalpha', 'colmino_rey_lobo', 'esencia_bestia'],
    dialogue: 'fenrir_king', relationStart: 5, faction: 'aventureros',
  },
  {
    id: 'sabia_loba', name: 'Sabia Loba', title: 'Chamana de la Manada', age: 85,
    race: 'semihumano', role: 'priest', personality: 'Ancestral, paciente y guardiana de los ritos.', story: 'Conoce la profecía del Alfa Supremo que unirá o destruirá a las bestias.', town: 'fangoria', home: [-30, -20], work: [-30, -40],
    schedule: [
      { h0: 6, h1: 18, place: 'temple', pos: [-30, -40] },
      { h0: 18, h1: 22, place: 'tavern', pos: [10, -10] },
      { h0: 22, h1: 6, place: 'home', pos: [-30, -20] },
    ], appearance: appearance('female', '#7a5a3a', '#1a1a1a', '#6fd85a', '#4a3a2a'),
    services: ['heal', 'alchemy'], dialogue: 'sabia_loba', relationStart: 3, faction: 'aventureros',
  },
  {
    id: 'herrero_garra', name: 'Garra de Hierro', title: 'Herrero Bestial', age: 65,
    race: 'enano', role: 'blacksmith', personality: 'Rudo, eficiente y orgulloso de su oficio.', story: 'Forja armas con huesos y colmillos de las bestias caídas.', town: 'fangoria', home: [40, 30], work: [35, 35],
    schedule: [
      { h0: 7, h1: 18, place: 'work', pos: [35, 35] },
      { h0: 18, h1: 22, place: 'tavern', pos: [10, -10] },
      { h0: 22, h1: 7, place: 'home', pos: [40, 30] },
    ], appearance: appearance('male', '#9a7a5a', '#3a2a1a', '#d8a54a', '#6a4038'),
    services: ['forge', 'shop'], shop: ['hacha_berserker', 'mandoble_acero', 'garra_oso', 'piel_bestia', 'colmino_lobo'],
    dialogue: 'garra_forge', relationStart: 2, faction: 'comerciantes',
    profession: 'blacksmith', professionTier: 3, professionStock: { 'hacha_berserker': 2, 'mandoble_acero': 3, 'garra_oso': 5, 'piel_bestia': 10, 'colmino_lobo': 8 }, restockRate: 6,
  },
  {
    id: 'mercader_zorro', name: 'Zorro Plateado', title: 'Mercader Astuto', age: 40,
    race: 'semihumano', role: 'merchant', personality: 'Astuto, elocuente y siempre gana.', story: 'Comercia entre Fangoria y las ciudades humanas. Conoce secretos de ambos mundos.', town: 'fangoria', home: [-20, 40], work: [10, 20],
    schedule: [
      { h0: 8, h1: 20, place: 'market', pos: [10, 20] },
      { h0: 20, h1: 23, place: 'tavern', pos: [10, -10] },
      { h0: 23, h1: 8, place: 'home', pos: [-20, 40] },
    ], appearance: appearance('male', '#8a7a5a', '#4a3a2a', '#ffe14a', '#5a4a3a'),
    services: ['shop'], shop: ['pocion_menor', 'pocion_vida_mayor', 'carne_jabali', 'miel_salvaje', 'hierba_lunar', 'esencia_naturaleza', 'seda_arana'],
    dialogue: 'zorro_market', relationStart: 4, faction: 'comerciantes',
    profession: 'merchant', professionTier: 2, professionStock: { 'pocion_menor': 15, 'pocion_vida_mayor': 5, 'carne_jabali': 20, 'miel_salvaje': 12, 'hierba_lunar': 8, 'esencia_naturaleza': 3, 'seda_arana': 6 }, restockRate: 12,
  },
  {
    id: 'alfa_sombra', name: 'Alfa Sombra', title: 'Guardián del Claro', age: 45,
    race: 'semihumano', role: 'guard', personality: 'Silencioso, letal y leal al Rey Fenrir.', story: 'Protege el claro donde duerme el Rey Lobo. Nadie pasa sin su permiso.', town: 'fangoria', home: [-50, -50], work: [-50, -50],
    schedule: [
      { h0: 0, h1: 24, place: 'patrol', pos: [-50, -50] },
    ], appearance: appearance('male', '#4a3a3a', '#1a1a1a', '#8a4dff', '#2a1a1a'),
    services: ['guild'], dialogue: 'alfa_shadow', relationStart: -5, faction: 'aventureros',
  },

  // ============================================================ VILLA ELFICA / LYTHIEN (Elfos)
  {
    id: 'reina_elyndra', name: 'Reina Elyndra', title: 'Reina de Lythien', age: 850,
    race: 'elfo', role: 'king', personality: 'Eterna, melancólica y decidida a evitar la guerra.', story: 'Ha visto imperios caer. Busca la paz pero prepara a su pueblo para el fin.', town: 'villa_elfica', home: [0, 0], work: [0, 0],
    schedule: [
      { h0: 10, h1: 16, place: 'work', pos: [0, 0] },
      { h0: 16, h1: 20, place: 'temple', pos: [-20, 20] },
      { h0: 20, h1: 10, place: 'home', pos: [0, 0] },
    ], appearance: appearance('female', '#f0e8f8', '#c8d8f8', '#a8ffe0', '#5a4a8a'),
    services: ['guild', 'train', 'heal'], dialogue: 'elyndra_queen', relationStart: 8, faction: 'magos',
  },
  {
    id: 'arquimago_thalor', name: 'Arquimago Thalor', title: 'Guardián del Velo', age: 420,
    race: 'elfo', role: 'mage', personality: 'Erudito, distante y temido por su poder.', story: 'Protege la barrera que separa el bosque del Imperio Demoníaco.', town: 'villa_elfica', home: [40, -30], work: [30, -40],
    schedule: [
      { h0: 8, h1: 20, place: 'work', pos: [30, -40] },
      { h0: 20, h1: 8, place: 'home', pos: [40, -30] },
    ], appearance: appearance('male', '#e8e0f0', '#a8b8d8', '#c56bff', '#4a3a7a'),
    services: ['train', 'shop'], shop: ['baston_arcaico', 'toga_archimago', 'esencia_magica', 'esencia_viento', 'hierba_lunar'],
    dialogue: 'thalor_mage', relationStart: 2, faction: 'magos',
  },

  // ============================================================ KHARUN (Enanos)
  {
    id: 'senor_thorgrim', name: 'Señor Thorgrim', title: 'Rey de Kharun', age: 280,
    race: 'enano', role: 'king', personality: 'Estoico, honorable y de puño de hierro.', story: 'Sus minas alimentan la guerra. Quiere ver al Señor Demonio arder.', town: 'kharun', home: [0, 0], work: [0, 0],
    schedule: [
      { h0: 7, h1: 15, place: 'work', pos: [0, 0] },
      { h0: 15, h1: 19, place: 'work', pos: [-20, 30] },
      { h0: 19, h1: 7, place: 'home', pos: [0, 0] },
    ], appearance: appearance('male', '#c99172', '#4a3a2a', '#ffa53a', '#7a5a3a'),
    services: ['guild', 'forge', 'shop'], shop: ['mandoble_orca', 'escudo_dragon', 'lingote_acero', 'mena_oro', 'gema_bruta'],
    dialogue: 'thorgrim_king', relationStart: 6, faction: 'comerciantes',
  },
  {
    id: 'maestra_runica', name: 'Maestra Rúnica Brynja', title: 'Encantadora Principal', age: 190,
    race: 'enano', role: 'mage', personality: 'Meticulosa, severa y maestra de las runas.', story: 'Sus encantamientos han salvado a Kharun más de una vez.', town: 'kharun', home: [-30, 20], work: [-30, 40],
    schedule: [
      { h0: 8, h1: 18, place: 'work', pos: [-30, 40] },
      { h0: 18, h1: 8, place: 'home', pos: [-30, 20] },
    ], appearance: appearance('female', '#b98a6a', '#5a4a3a', '#59b6ff', '#5a4a4a'),
    services: ['enchant', 'shop'], shop: ['escudo_acro', 'anillo_poder', 'amuleto_guardian', 'cristal_oscuro', 'esencia_tierra'],
    dialogue: 'brynja_enchanter', relationStart: 4, faction: 'magos',
    profession: 'enchanter', professionTier: 3, professionStock: { 'escudo_acro': 2, 'anillo_poder': 3, 'amuleto_guardian': 2, 'cristal_oscuro': 5, 'esencia_tierra': 8 }, restockRate: 4,
  },

  // ============================================================ CIUDAD CENIZA (Imperio Demoníaco)
  {
    id: 'general_azrael', name: 'General Azrael', title: 'Mano Derecha del Señor', age: 500,
    race: 'demonio', role: 'guard', personality: 'Despiadado, leal solo al poder y frío como el acero.', story: 'Comanda los ejércitos demoníacos. Busca la corona del Rey Bestia.', town: 'ciudad_ceniza', home: [0, 0], work: [0, 0],
    schedule: [
      { h0: 0, h1: 24, place: 'patrol', pos: [0, 0] },
    ], appearance: appearance('male', '#3a1a1a', '#0a0a0a', '#ff4a2a', '#2a0a0a'),
    services: ['guild'], dialogue: 'azrael_general', relationStart: -50, faction: 'demonios',
  },
  {
    id: 'visir_malakar', name: 'Visir Malakar', title: 'Archimago Oscuro', age: 800,
    race: 'demonio', role: 'mage', personality: 'Manipulador, antiguo y hambriento de conocimiento prohibido.', story: 'Diseñó el ritual que rompió el primer sello.', town: 'ciudad_ceniza', home: [50, -30], work: [50, -50],
    schedule: [
      { h0: 10, h1: 22, place: 'work', pos: [50, -50] },
      { h0: 22, h1: 10, place: 'home', pos: [50, -30] },
    ], appearance: appearance('male', '#2a0a2a', '#0a0a0a', '#8a4dff', '#1a0a1a'),
    services: ['train', 'shop'], shop: ['espada_demonio_legendaria', 'nucleo_demonio', 'pergamino_prohibido', 'esencia_oscura'],
    dialogue: 'malakar_vizier', relationStart: -30, faction: 'demonios',
  },

  // ============================================================ PORTO ORO (Ciudades Comerciales)
  {
    id: 'principe_mercader_valdos', name: 'Príncipe Mercader Valdos', title: 'Señor de Porto Oro', age: 55,
    race: 'humano', role: 'king', personality: 'Oportunista, carismático y siempre neutral... hasta que hay beneficio.', story: 'Controla el flujo de oro entre reinos. Quiere que la guerra dure para vender a ambos bandos.', town: 'porto_oro', home: [0, 0], work: [0, 0],
    schedule: [
      { h0: 9, h1: 17, place: 'work', pos: [0, 0] },
      { h0: 17, h1: 21, place: 'market', pos: [30, -20] },
      { h0: 21, h1: 9, place: 'home', pos: [0, 0] },
    ], appearance: appearance('male', '#e8c8a8', '#6a5a3a', '#ffe14a', '#8a7a4a'),
    services: ['guild', 'shop'], shop: ['moneda_oro', 'moneda_plata', 'reliquia_alba', 'cristal_memoria', 'arma_dragon', 'espada_aurelion'],
    dialogue: 'valdos_prince', relationStart: 0, faction: 'comerciantes',
    profession: 'merchant', professionTier: 4, professionStock: { 'moneda_oro': 50, 'moneda_plata': 200, 'reliquia_alba': 2, 'cristal_memoria': 1, 'arma_dragon': 1, 'espada_aurelion': 1 }, restockRate: 15,
  },

  // ============================================================ REFUGIO ESCARCHA (Tierras Congeladas)
  {
    id: 'jefa_helga', name: 'Jefa Helga Escarchacorazón', title: 'Señora del Refugio', age: 48,
    race: 'humano', role: 'king', personality: 'Dura como el hielo, cálida con los suyos.', story: 'Lidera a los supervivientes del norte. Odia a los demonios por lo que hicieron a su clan.', town: 'refugio_escarcha', home: [0, 0], work: [0, 0],
    schedule: [
      { h0: 8, h1: 18, place: 'work', pos: [0, 0] },
      { h0: 18, h1: 22, place: 'tavern', pos: [-20, 10] },
      { h0: 22, h1: 8, place: 'home', pos: [0, 0] },
    ], appearance: appearance('female', '#e8f0f8', '#a8c8e8', '#9fe8ff', '#4a5a7a'),
    services: ['guild', 'heal', 'inn'], dialogue: 'helga_chief', relationStart: 7, faction: 'guardia',
  },

  // ============================================================ GUARDIAS DE ACCESO (Puertas principales)
  {
    id: 'guardia_puerta_norte_aldoria', name: 'Guardia Cedric', title: 'Guardia de la Puerta Norte', age: 32,
    race: 'humano', role: 'guard', personality: 'Vigilante, cortés pero firme.', story: 'Controla quién entra y sale de Aldoria por el norte.', town: 'aldoria', home: [-2, 60], work: [0, 55],
    schedule: [
      { h0: 5, h1: 13, place: 'patrol', pos: [0, 55] },
      { h0: 13, h1: 21, place: 'patrol', pos: [0, 58] },
      { h0: 21, h1: 5, place: 'home', pos: [-2, 60] },
    ], appearance: appearance('male', '#c98f70', '#312a2a', '#6f8fbf', '#32456a'),
    services: ['guild'], dialogue: 'cedric_gate', relationStart: 0, faction: 'guardia',
  },
  {
    id: 'guardia_puerta_sur_aldoria', name: 'Guardia Mara', title: 'Guardia de la Puerta Sur', age: 28,
    race: 'humano', role: 'guard', personality: 'Amable pero estricta con los papeles.', story: 'Registra mercaderes y viajeros en la puerta comercial.', town: 'aldoria', home: [2, -60], work: [0, -55],
    schedule: [
      { h0: 5, h1: 13, place: 'patrol', pos: [0, -55] },
      { h0: 13, h1: 21, place: 'patrol', pos: [0, -58] },
      { h0: 21, h1: 5, place: 'home', pos: [2, -60] },
    ], appearance: appearance('female', '#d39a78', '#6a4230', '#6f9fdf', '#354b6b'),
    services: ['guild'], dialogue: 'mara_gate', relationStart: 1, faction: 'guardia',
  },
  {
    id: 'guardia_puerta_este_aldoria', name: 'Guardia Tomas', title: 'Guardia de la Puerta Este', age: 35,
    race: 'humano', role: 'guard', personality: 'Callado, observa todo.', story: 'Vigila el camino hacia las Llanuras de los Aventureros.', town: 'aldoria', home: [60, 2], work: [55, 0],
    schedule: [
      { h0: 6, h1: 14, place: 'patrol', pos: [55, 0] },
      { h0: 14, h1: 22, place: 'patrol', pos: [58, 0] },
      { h0: 22, h1: 6, place: 'home', pos: [60, 2] },
    ], appearance: appearance('male', '#c98f70', '#312a2a', '#6f8fbf', '#32456a'),
    services: ['guild'], dialogue: 'tomas_gate', relationStart: 0, faction: 'guardia',
  },
  {
    id: 'guardia_puerta_oeste_aldoria', name: 'Guardia Elara', title: 'Guardia de la Puerta Oeste', age: 30,
    race: 'humano', role: 'guard', personality: 'Protege a los granjeros que vuelven del campo.', story: 'Conoce a cada granjero por su nombre.', town: 'aldoria', home: [-60, -2], work: [-55, 0],
    schedule: [
      { h0: 6, h1: 14, place: 'patrol', pos: [-55, 0] },
      { h0: 14, h1: 22, place: 'patrol', pos: [-58, 0] },
      { h0: 22, h1: 6, place: 'home', pos: [-60, -2] },
    ], appearance: appearance('female', '#d39a78', '#6a4230', '#6f9fdf', '#354b6b'),
    services: ['guild'], dialogue: 'elara_gate', relationStart: 1, faction: 'guardia',
  },

  // ============================================================ CASTILLO DE ALDORIA (Interior)
  {
    id: 'castellano_aldoria', name: 'Castellano Valdemar', title: 'Castellano del Castillo', age: 55,
    race: 'humano', role: 'noble', personality: 'Administrador eficiente, leal a la corona.', story: 'Gestiona el día a día del castillo y las audiencias reales.', town: 'aldoria', home: [0, 50], work: [0, 52],
    schedule: [
      { h0: 7, h1: 19, place: 'work', pos: [0, 52] },
      { h0: 19, h1: 22, place: 'tavern', pos: [8, 26] },
      { h0: 22, h1: 7, place: 'home', pos: [0, 50] },
    ], appearance: appearance('male', '#e0b18b', '#c8a878', '#4aa8ff', '#8a6a3a'),
    services: ['guild', 'train'], dialogue: 'valdemar_castellan', relationStart: 5, faction: 'guardia',
  },
  {
    id: 'consejero_militar', name: 'Consejero Keldric', title: 'Consejero Militar', age: 48,
    race: 'humano', role: 'trainer', personality: 'Estratega, pragmático, veterano de guerras.', story: 'Planifica la defensa del reino y entrena oficiales.', town: 'aldoria', home: [-5, 54], work: [0, 52],
    schedule: [
      { h0: 8, h1: 18, place: 'work', pos: [0, 52] },
      { h0: 18, h1: 22, place: 'tavern', pos: [8, 26] },
      { h0: 22, h1: 8, place: 'home', pos: [-5, 54] },
    ], appearance: appearance('male', '#c98f70', '#2a2a2a', '#d8b46a', '#5a3a3a'),
    services: ['train', 'guild'], dialogue: 'keldric_advisor', relationStart: 3, faction: 'guardia',
  },
  {
    id: 'guardia_real_1', name: 'Sargento Valen', title: 'Guardia Real', age: 36,
    race: 'humano', role: 'guard', personality: 'Disciplinado, silencioso, protege al rey.', story: 'Guarda la sala del trono y los aposentos reales.', town: 'aldoria', home: [-8, 52], work: [0, 52],
    schedule: [
      { h0: 0, h1: 24, place: 'patrol', pos: [0, 52] },
    ], appearance: appearance('male', '#c98f70', '#1a1a1a', '#ffd4b8', '#2a2a2a'),
    services: ['guild'], dialogue: 'valen_royal', relationStart: 0, faction: 'guardia',
  },
  {
    id: 'guardia_real_2', name: 'Centinela Cora', title: 'Guardia Real', age: 31,
    race: 'humano', role: 'guard', personality: 'Atenta, protege la familia real.', story: 'Turno de noche en los aposentos de la reina.', town: 'aldoria', home: [8, 52], work: [0, 52],
    schedule: [
      { h0: 0, h1: 24, place: 'patrol', pos: [2, 52] },
    ], appearance: appearance('female', '#d39a78', '#1a1a1a', '#ffd4b8', '#2a2a2a'),
    services: ['guild'], dialogue: 'cora_royal', relationStart: 0, faction: 'guardia',
  },
  {
    id: 'paje_castillo', name: 'Paje Adrian', title: 'Paje del Castillo', age: 16,
    race: 'humano', role: 'villager', personality: 'Entusiasta, corre con mensajes.', story: 'Entrega mensajes entre el castellano y los consejeros.', town: 'aldoria', home: [0, 54], work: [0, 52],
    schedule: [
      { h0: 7, h1: 20, place: 'work', pos: [0, 52] },
      { h0: 20, h1: 7, place: 'home', pos: [0, 54] },
    ], appearance: appearance('male', '#e0b18b', '#a8a8a8', '#4aa8ff', '#6a5a3a'),
    services: [], dialogue: 'adrian_page', relationStart: 2, faction: 'guardia',
  },

  // ============================================================ POSADA EL DRAGÓN DURMIENTE (Interior)
  {
    id: 'camarera_posada', name: 'Camarera Tessa', title: 'Camarera', age: 22,
    race: 'humano', role: 'villager', personality: 'Rápida, sonríe a todos, conoce los rumores.', story: 'Sirve mesas y escucha las historias de los aventureros.', town: 'aldoria', home: [10, 28], work: [8, 26],
    schedule: [
      { h0: 7, h1: 15, place: 'work', pos: [8, 26] },
      { h0: 15, h1: 23, place: 'work', pos: [8, 26] },
      { h0: 23, h1: 7, place: 'home', pos: [10, 28] },
    ], appearance: appearance('female', '#e7bb98', '#7a5a3a', '#7fc4ff', '#5a4a3a'),
    services: ['inn', 'shop'], shop: ['pan_duro', 'racion_viajero', 'carne_asada', 'sopa_caliente', 'pocion_menor'],
    dialogue: 'tessa_inn', relationStart: 2, faction: 'comerciantes',
    profession: 'cook', professionTier: 1, professionStock: { 'pan_duro': 10, 'racion_viajero': 5, 'carne_asada': 4, 'sopa_caliente': 2 }, restockRate: 6,
  },
  {
    id: 'cocinero_posada', name: 'Cocinero Garret', title: 'Cocinero Jefe', age: 45,
    race: 'humano', role: 'villager', personality: 'Orgulloso de sus guisos, gruñón pero bueno.', story: 'Alimenta a medio Aldoria desde la cocina de la posada.', town: 'aldoria', home: [12, 28], work: [8, 26],
    schedule: [
      { h0: 5, h1: 14, place: 'work', pos: [8, 26] },
      { h0: 14, h1: 20, place: 'work', pos: [8, 26] },
      { h0: 20, h1: 5, place: 'home', pos: [12, 28] },
    ], appearance: appearance('male', '#c99070', '#4a3028', '#9a6a3a', '#6a4a34'),
    services: ['inn'], dialogue: 'garret_cook', relationStart: 1, faction: 'comerciantes',
    profession: 'cook', professionTier: 2, professionStock: { 'carne_asada': 8, 'sopa_caliente': 6, 'racion_viajero': 8 }, restockRate: 8,
  },
  {
    id: 'cliente_habitual', name: 'Viejo Hemlock', title: 'Cliente Habitual', age: 68,
    race: 'humano', role: 'villager', personality: 'Cuenta batallas antiguas, bebe cerveza tibia.', story: 'Fue aventurero; ahora solo observa y aconseja.', town: 'aldoria', home: [-30, 10], work: [8, 26],
    schedule: [
      { h0: 10, h1: 22, place: 'tavern', pos: [8, 26] },
      { h0: 22, h1: 10, place: 'home', pos: [-30, 10] },
    ], appearance: appearance('male', '#a09080', '#5a5a5a', '#7f7f7f', '#5a4a3a'),
    services: [], dialogue: 'hemlock_regular', relationStart: 0, faction: 'aventureros',
  },

  // ============================================================ GREMIO DE AVENTUREROS (Interior - personal)
  {
    id: 'secretario_gremio', name: 'Secretaria Mireille', title: 'Secretaria del Gremio', age: 29,
    race: 'humano', role: 'villager', personality: 'Organizada, gestiona el tablón y los registros.', story: 'Mantiene al día los contratos y rangos de los aventureros.', town: 'aldoria', home: [16, 22], work: [18, 24],
    schedule: [
      { h0: 7, h1: 18, place: 'guild', pos: [18, 24] },
      { h0: 18, h1: 22, place: 'tavern', pos: [8, 26] },
      { h0: 22, h1: 7, place: 'home', pos: [16, 22] },
    ], appearance: appearance('female', '#edc3a0', '#8a6a48', '#4aa8ff', '#4a3a6b'),
    services: ['guild'], dialogue: 'mireille_secretary', relationStart: 3, faction: 'aventureros',
  },
  {
    id: 'oficial_contratos', name: 'Oficial Berek', title: 'Oficial de Contratos', age: 38,
    race: 'humano', role: 'guildmaster', personality: 'Estricto, verifica cada contrato antes de sellarlo.', story: 'Aprueba o rechaza contratos según el código del gremio.', town: 'aldoria', home: [20, 22], work: [18, 24],
    schedule: [
      { h0: 8, h1: 17, place: 'guild', pos: [18, 24] },
      { h0: 17, h1: 21, place: 'tavern', pos: [8, 26] },
      { h0: 21, h1: 8, place: 'home', pos: [20, 22] },
    ], appearance: appearance('male', '#c98f70', '#312a2a', '#e8c37a', '#32456a'),
    services: ['guild'], dialogue: 'berek_contracts', relationStart: 2, faction: 'aventureros',
  },

  // ============================================================ TIENDAS (Aprendices y ayudantes)
  {
    id: 'aprendiz_forja', name: 'Aprendiz Korgan', title: 'Aprendiz de Herrero', age: 19,
    race: 'enano', role: 'villager', personality: 'Ansioso por aprender, fuerte para su edad.', story: 'Ayuda a Borin y sueña con forjar su propia arma maestra.', town: 'aldoria', home: [26, 28], work: [26, 30],
    schedule: [
      { h0: 6, h1: 18, place: 'work', pos: [26, 30] },
      { h0: 18, h1: 22, place: 'tavern', pos: [8, 26] },
      { h0: 22, h1: 6, place: 'home', pos: [26, 28] },
    ], appearance: appearance('male', '#c99172', '#5a352c', '#d8a54a', '#5a3a2a'),
    services: ['forge'], dialogue: 'korgan_apprentice', relationStart: 1, faction: 'comerciantes',
    profession: 'blacksmith', professionTier: 1, professionStock: { 'espada_oxidada': 2, 'daga_aprendiz': 3, 'escudo_madera': 2 }, restockRate: 4,
  },
  {
    id: 'ayudante_bazar', name: 'Ayudante Sina', title: 'Ayudante de Bazar', age: 21,
    race: 'humano', role: 'villager', personality: 'Agradable, sabe dónde está todo.', story: 'Ayuda a Lira y aprende el oficio de mercader.', town: 'aldoria', home: [-16, 24], work: [14, 18],
    schedule: [
      { h0: 8, h1: 18, place: 'market', pos: [14, 18] },
      { h0: 18, h1: 22, place: 'tavern', pos: [8, 26] },
      { h0: 22, h1: 8, place: 'home', pos: [-16, 24] },
    ], appearance: appearance('female', '#e7bb98', '#6a3c2a', '#7fc4ff', '#6a3a4a'),
    services: ['shop'], dialogue: 'sina_helper', relationStart: 2, faction: 'comerciantes',
    profession: 'merchant', professionTier: 1, professionStock: { 'pocion_menor': 5, 'hierba_curativa': 10, 'pan_duro': 8, 'racion_viajero': 5 }, restockRate: 6,
  },
  {
    id: 'aprendiz_alquimista', name: 'Aprendiz Fenn', title: 'Aprendiz de Alquimista', age: 20,
    race: 'elfo', role: 'villager', personality: 'Curioso, toma notas de todo.', story: 'Estudia bajo Vela y experimenta con hierbas lunares.', town: 'aldoria', home: [-24, 16], work: [-30, 42],
    schedule: [
      { h0: 9, h1: 19, place: 'work', pos: [-30, 42] },
      { h0: 19, h1: 22, place: 'market', pos: [14, 18] },
      { h0: 22, h1: 9, place: 'home', pos: [-24, 16] },
    ], appearance: appearance('male', '#efd0b5', '#b4c8d8', '#9fe8ff', '#2a4a5a'),
    services: ['alchemy'], dialogue: 'fenn_apprentice', relationStart: 2, faction: 'magos',
    profession: 'alchemist', professionTier: 1, professionStock: { 'pocion_menor': 6, 'pocion_mana': 4, 'hierba_lunar': 5 }, restockRate: 5,
  },

  // ============================================================ FANGORIA - GUARDIAS Y CASTILLO
  {
    id: 'guardia_puerta_fangoria', name: 'Guardia Garra', title: 'Guardia de la Puerta de Fangoria', age: 40,
    race: 'semihumano', role: 'guard', personality: 'Imponente, olfatea a los visitantes.', story: 'Protege la entrada al Reino Bestia.', town: 'fangoria', home: [0, -70], work: [0, -65],
    schedule: [
      { h0: 0, h1: 24, place: 'patrol', pos: [0, -65] },
    ], appearance: appearance('male', '#6a4a2a', '#1a1a1a', '#ff8a2a', '#3a2a1a'),
    services: ['guild'], dialogue: 'garra_gate', relationStart: 0, faction: 'aventureros',
  },
  {
    id: 'castellano_fangoria', name: 'Castellano Colmillo', title: 'Castellano de la Ciudadela', age: 90,
    race: 'semihumano', role: 'noble', personality: 'Anciano, sabio, gestiona la logística de la manada.', story: 'Brazo derecho de Fenrir en asuntos internos.', town: 'fangoria', home: [5, 5], work: [0, 0],
    schedule: [
      { h0: 8, h1: 18, place: 'work', pos: [0, 0] },
      { h0: 18, h1: 22, place: 'tavern', pos: [10, -10] },
      { h0: 22, h1: 8, place: 'home', pos: [5, 5] },
    ], appearance: appearance('male', '#7a5a3a', '#1a1a1a', '#e8a84a', '#4a3a2a'),
    services: ['guild', 'train'], dialogue: 'colmillo_castellan', relationStart: 4, faction: 'aventureros',
  },
  {
    id: 'posadera_fangoria', name: 'Posadera Loba Blanca', title: 'Posadera del Lobo Blanco', age: 55,
    race: 'semihumano', role: 'innkeeper', personality: 'Maternal, sirve la mejor carne de la región.', story: 'Su taberna es el corazón social de Fangoria.', town: 'fangoria', home: [-15, -10], work: [10, -10],
    schedule: [
      { h0: 7, h1: 23, place: 'work', pos: [10, -10] },
      { h0: 23, h1: 7, place: 'home', pos: [-15, -10] },
    ], appearance: appearance('female', '#8a7a5a', '#3a3a3a', '#ffe14a', '#4a4a3a'),
    services: ['inn', 'shop'], shop: ['carne_jabali', 'miel_salvaje', 'pocion_menor', 'pocion_vida_mayor', 'racion_viajero'],
    dialogue: 'loba_innkeeper', relationStart: 3, faction: 'comerciantes',
    profession: 'cook', professionTier: 2, professionStock: { 'carne_jabali': 10, 'miel_salvaje': 8, 'pocion_menor': 6, 'racion_viajero': 5 }, restockRate: 8,
  },

  // ============================================================ LYTHIEN (Villa Élfica) - GUARDIAS Y PALACIO
  {
    id: 'guardia_puerta_lythien', name: 'Centinela Aelindor', title: 'Centinela del Velo', age: 320,
    race: 'elfo', role: 'guard', personality: 'Inmóvil, ojos que todo lo ven.', story: 'Guarda la entrada al bosque ancestral.', town: 'villa_elfica', home: [-20, -30], work: [0, -20],
    schedule: [
      { h0: 0, h1: 24, place: 'patrol', pos: [0, -20] },
    ], appearance: appearance('male', '#e8e0f0', '#a8b8d8', '#a8ffe0', '#4a3a7a'),
    services: ['guild'], dialogue: 'aelindor_gate', relationStart: 1, faction: 'magos',
  },
  {
    id: 'mayordomo_lythien', name: 'Mayordomo Sylvaris', title: 'Mayordomo del Palacio Lunar', age: 580,
    race: 'elfo', role: 'noble', personality: 'Elegante, gestiona la corte de la reina.', story: 'Conoce cada protocolo élfico y cada visitante.', town: 'villa_elfica', home: [10, 10], work: [0, 0],
    schedule: [
      { h0: 9, h1: 19, place: 'work', pos: [0, 0] },
      { h0: 19, h1: 9, place: 'home', pos: [10, 10] },
    ], appearance: appearance('male', '#f0e8f8', '#c8d8f8', '#a8ffe0', '#5a4a8a'),
    services: ['guild', 'heal'], dialogue: 'sylvaris_steward', relationStart: 2, faction: 'magos',
  },

  // ============================================================ KHARUN (Reino Enano) - GUARDIAS Y BASTIÓN
  {
    id: 'guardia_puerta_kharun', name: 'Guardia Thordin', title: 'Guardia de la Puerta de Kharun', age: 120,
    race: 'enano', role: 'guard', personality: 'Macizo, pide contraseña a todo el mundo.', story: 'Nadie entra en Kharun sin su permiso.', town: 'kharun', home: [-10, 20], work: [0, 30],
    schedule: [
      { h0: 0, h1: 24, place: 'patrol', pos: [0, 30] },
    ], appearance: appearance('male', '#9a7a5a', '#4a3a2a', '#ffa53a', '#6a4038'),
    services: ['guild'], dialogue: 'thordin_gate', relationStart: 0, faction: 'comerciantes',
  },
  {
    id: 'castellano_kharun', name: 'Castellano Brom', title: 'Castellano del Bastión', age: 200,
    race: 'enano', role: 'noble', personality: 'Rígido, honorable, defiende el bastión.', story: 'Gestiona las defensas y los suministros de guerra.', town: 'kharun', home: [5, 5], work: [0, 0],
    schedule: [
      { h0: 7, h1: 17, place: 'work', pos: [0, 0] },
      { h0: 17, h1: 21, place: 'tavern', pos: [-20, 10] },
      { h0: 21, h1: 7, place: 'home', pos: [5, 5] },
    ], appearance: appearance('male', '#b98a6a', '#5a4a3a', '#ffa53a', '#7a5a3a'),
    services: ['guild', 'forge'], dialogue: 'brom_castellan', relationStart: 3, faction: 'comerciantes',
  },

  // ============================================================ CIUDAD DE CENIZA - GUARDIAS
  {
    id: 'guardia_puerta_ceniza', name: 'Guardia Ceniza', title: 'Guardia de la Ciudad de Ceniza', age: 200,
    race: 'demonio', role: 'guard', personality: 'Silencioso, armadura negra, no habla.', story: 'Vigila la entrada al Imperio Demoníaco.', town: 'ciudad_ceniza', home: [0, -50], work: [0, -40],
    schedule: [
      { h0: 0, h1: 24, place: 'patrol', pos: [0, -40] },
    ], appearance: appearance('male', '#2a1a1a', '#0a0a0a', '#ff4a2a', '#1a0a0a'),
    services: ['guild'], dialogue: 'ash_guard', relationStart: -20, faction: 'demonios',
  },

  // ============================================================ PORTO ORO - GUARDIAS Y PALACIO
  {
    id: 'guardia_puerta_porto', name: 'Guardia Dorado', title: 'Guardia del Puerto', age: 35,
    race: 'humano', role: 'guard', personality: 'Cortés, cobra peaje con una sonrisa.', story: 'Controla el flujo de mercancías en Porto Oro.', town: 'porto_oro', home: [30, -20], work: [30, -10],
    schedule: [
      { h0: 6, h1: 18, place: 'patrol', pos: [30, -10] },
      { h0: 18, h1: 6, place: 'home', pos: [30, -20] },
    ], appearance: appearance('male', '#e8c8a8', '#5a4a3a', '#ffe14a', '#7a6a4a'),
    services: ['guild'], dialogue: 'gold_guard', relationStart: 2, faction: 'comerciantes',
  },
  {
    id: 'mayordomo_porto', name: 'Mayordomo Vales', title: 'Mayordomo del Príncipe Valdos', age: 48,
    race: 'humano', role: 'noble', personality: 'Eficiente, gestiona la fortuna del príncipe.', story: 'Sabe el precio de todo y el valor de nada.', town: 'porto_oro', home: [10, 10], work: [0, 0],
    schedule: [
      { h0: 8, h1: 18, place: 'work', pos: [0, 0] },
      { h0: 18, h1: 22, place: 'market', pos: [30, -20] },
      { h0: 22, h1: 8, place: 'home', pos: [10, 10] },
    ], appearance: appearance('male', '#e8c8a8', '#6a5a3a', '#ffe14a', '#8a7a4a'),
    services: ['guild', 'shop'], dialogue: 'vales_steward', relationStart: 1, faction: 'comerciantes',
  },

  // ============================================================ REFUGIO ESCARCHA - GUARDIAS Y CASTILLO
  {
    id: 'guardia_puerta_escarcha', name: 'Guardia Hielo', title: 'Guardia del Refugio', age: 42,
    race: 'humano', role: 'guard', personality: 'Endurecido por el frío, protege a los suyos.', story: 'Primera línea contra los demonios del norte.', town: 'refugio_escarcha', home: [0, -30], work: [0, -20],
    schedule: [
      { h0: 0, h1: 24, place: 'patrol', pos: [0, -20] },
    ], appearance: appearance('male', '#c8d8e8', '#a8c8e8', '#9fe8ff', '#4a5a7a'),
    services: ['guild'], dialogue: 'frost_guard', relationStart: 3, faction: 'guardia',
  },
  {
    id: 'castellano_escarcha', name: 'Castellano Bjorn', title: 'Castellano del Castillo de la Aurora', age: 50,
    race: 'humano', role: 'noble', personality: 'Estoico, organiza la defensa del norte.', story: 'Mantiene el castillo operativo en el invierno eterno.', town: 'refugio_escarcha', home: [5, 5], work: [0, 0],
    schedule: [
      { h0: 7, h1: 17, place: 'work', pos: [0, 0] },
      { h0: 17, h1: 21, place: 'tavern', pos: [-20, 10] },
      { h0: 21, h1: 7, place: 'home', pos: [5, 5] },
    ], appearance: appearance('male', '#d8e8f8', '#a8c8e8', '#ffe14a', '#5a6a7a'),
    services: ['guild', 'heal', 'inn'], dialogue: 'bjorn_castellan', relationStart: 4, faction: 'guardia',
  },

  // ============================================================ CAMPAMENTO DE AVENTUREROS - GUARDIAS
  {
    id: 'guardia_puerta_campamento', name: 'Guardia Recluta', title: 'Guardia del Campamento', age: 22,
    race: 'humano', role: 'guard', personality: 'Nervioso, primer destino, quiere demostrar valía.', story: 'Protege el campamento donde empiezan las leyendas.', town: 'campamento', home: [10, -10], work: [0, -10],
    schedule: [
      { h0: 6, h1: 18, place: 'patrol', pos: [0, -10] },
      { h0: 18, h1: 6, place: 'home', pos: [10, -10] },
    ], appearance: appearance('male', '#d39a78', '#5a4230', '#6f9fdf', '#354b6b'),
    services: ['guild'], dialogue: 'recruit_guard', relationStart: 1, faction: 'aventureros',
  },

  // ============================================================ PUEBLO ROBLE - GUARDIA
  {
    id: 'guardia_pueblo_roble', name: 'Guardia Bran', title: 'Guardia de Pueblo Roble', age: 38,
    race: 'humano', role: 'guard', personality: 'Tranquilo, conoce a cada granjero.', story: 'La paz de Pueblo Roble depende de su vista.', town: 'pueblo_roble', home: [-10, 20], work: [0, 30],
    schedule: [
      { h0: 6, h1: 18, place: 'patrol', pos: [0, 30] },
      { h0: 18, h1: 6, place: 'home', pos: [-10, 20] },
    ], appearance: appearance('male', '#c98f70', '#3a3a3a', '#6f8fbf', '#4a4a4a'),
    services: ['guild'], dialogue: 'bran_guard', relationStart: 2, faction: 'guardia',
  },

  // ============================================================ ALDEA MISTRAL - GUARDIA
  {
    id: 'guardia_aldea_mistral', name: 'Guardia Viento', title: 'Guardia de Aldea Mistral', age: 30,
    race: 'humano', role: 'guard', personality: 'Ligero, corre entre molinos y huertos.', story: 'Protege a los molineros y la delegación del gremio.', town: 'aldea_mistral', home: [-10, 10], work: [0, 20],
    schedule: [
      { h0: 6, h1: 18, place: 'patrol', pos: [0, 20] },
      { h0: 18, h1: 6, place: 'home', pos: [-10, 10] },
    ], appearance: appearance('male', '#d39a78', '#5a4230', '#9fe8ff', '#4a5a3a'),
    services: ['guild'], dialogue: 'viento_guard', relationStart: 1, faction: 'aventureros',
  },

  // ============================================================ PUEBLO RÍO - GUARDIA
  {
    id: 'guardia_pueblo_rio', name: 'Guardia Cauce', title: 'Guardia de Pueblo Río', age: 45,
    race: 'elfo', role: 'guard', personality: 'Paciente, vigila el cauce y el santuario.', story: 'El río trae vida, pero también peligros.', town: 'pueblo_rio', home: [10, -20], work: [0, -10],
    schedule: [
      { h0: 6, h1: 18, place: 'patrol', pos: [0, -10] },
      { h0: 18, h1: 6, place: 'home', pos: [10, -20] },
    ], appearance: appearance('male', '#e8e0f0', '#a8b8d8', '#a8ffe0', '#4a3a7a'),
    services: ['guild', 'heal'], dialogue: 'cauce_guard', relationStart: 2, faction: 'magos',
  },
];

export const NPC_BY_ID = new Map(NPCS.map(n => [n.id, n]));
