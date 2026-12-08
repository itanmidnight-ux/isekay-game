import { finishSurface } from '../render/TextureGen';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  house, tower, wallSegment, marketStall, lamp, fountain, shrine, tent, campfire, bridge,
  castle, windmill, watermill, chapel, barn, trainingHall, type CastleStyle,
  mergedMesh, mergeParts, box, cyl, cone, sph, rock, pineTree, broadTree, deadTree, cactus,
  grassTuft, flower, mushroom, Part, Built,
} from './Build';
import { applyMasonryUV, getDetailTexture, makeTextTexture, masonryMaterial, surfaceDetail } from '../render/Materials';
import { mulberry32 } from '../core/MathUtils';
import { ALDORIA_SETTLEMENTS } from '../data/aldoriaSettlements';

export interface TownAnchor { name: string; pos: THREE.Vector3; facing: number; }
export interface TownBuilding {
  id: string; kind: string; name: string;
  pos: THREE.Vector3; rot: number; w: number; d: number; h: number;
  door: THREE.Vector3; doorMesh?: THREE.Object3D; visualRoot?: THREE.Group; interior?: string;
}
export interface TownNpcSpawn { anchor: string; role: string; count: number; }
interface TownGate {
  panel: THREE.Mesh;
  ground: number;
  lift: number;
}

export interface TownInstance {
  id: string; name: string; center: THREE.Vector3; radius: number;
  buildings: TownBuilding[]; anchors: Map<string, TownAnchor>;
  colliders: { x: number; z: number; hw: number; hd: number; gateId?: number }[];
  gates: TownGate[];
  group: THREE.Group; lamps: THREE.Object3D[]; guards: number;
  /** Named spawn points for ambient villagers. */
  wander: THREE.Vector3[];
}

export interface TownSpec {
  id: string; name: string; radius: number; walled: boolean; style: 'human' | 'elf' | 'dwarf' | 'desert' | 'demon' | 'snow' | 'camp' | 'port';
  compact?: boolean;
  buildings: { kind: string; name: string; interior?: string; anchor: string; w?: number; d?: number; h?: number; side?: number; offset?: number }[];
}

const CAPITAL: TownSpec = {
  id: 'aldoria', name: 'Aldoria', radius: 110, walled: true, style: 'human',
  buildings: [
    { kind: 'guild', name: 'Gremio de Aventureros', interior: 'gremio_aldoria', anchor: 'guild', w: 14, d: 10, h: 6.5, side: 1, offset: -14 },
    { kind: 'inn', name: 'Posada El Dragón Durmiente', interior: 'posada_aldoria', anchor: 'inn', w: 11, d: 9, h: 5.5, side: -1, offset: 22 },
    { kind: 'smith', name: 'Forja de Borin', interior: 'forja_aldoria', anchor: 'smith', w: 9, d: 8, h: 5, side: 1, offset: 26 },
    { kind: 'shop', name: 'Bazar de Lira', interior: 'tienda_aldoria', anchor: 'shop', w: 10, d: 8, h: 5, side: -1, offset: -8 },
    { kind: 'temple', name: 'Templo de la Luz', interior: 'templo_aldoria', anchor: 'temple', w: 12, d: 12, h: 8, side: 1, offset: 52 },
    { kind: 'alchemy', name: 'Alquimia de Vela', interior: 'alquimia_aldoria', anchor: 'alchemy', w: 8, d: 8, h: 4.6, side: -1, offset: 44 },
    { kind: 'house', name: 'Casa', anchor: 'house0', w: 7, d: 6, h: 4.2, side: -1, offset: -30 },
    { kind: 'house', name: 'Casa', anchor: 'house1', w: 6.5, d: 6, h: 4.0, side: 1, offset: 8 },
    { kind: 'house', name: 'Casa', anchor: 'house2', w: 7, d: 6.5, h: 4.4, side: -1, offset: 60 },
    { kind: 'house', name: 'Casa', anchor: 'house3', w: 6.8, d: 6, h: 4.1, side: 1, offset: -40 },
    { kind: 'house', name: 'Casa del distrito norte', anchor: 'house4', w: 8, d: 7, h: 4.8, side: -1, offset: 82 },
    { kind: 'house', name: 'Casa del distrito norte', anchor: 'house5', w: 7.5, d: 6.5, h: 4.6, side: 1, offset: 88 },
    { kind: 'house', name: 'Casa del mercado', anchor: 'house6', w: 8, d: 7, h: 4.5, side: -1, offset: -70 },
    { kind: 'house', name: 'Casa del mercado', anchor: 'house7', w: 7, d: 6, h: 4.2, side: 1, offset: -78 },
    { kind: 'house', name: 'Casa de los artesanos', anchor: 'house8', w: 9, d: 7, h: 4.8, side: -1, offset: -88 },
    { kind: 'house', name: 'Casa de los artesanos', anchor: 'house9', w: 8, d: 7, h: 4.4, side: 1, offset: -92 },
    { kind: 'house', name: 'Casa de la puerta', anchor: 'house10', w: 7, d: 6, h: 4.3, side: -1, offset: 100 },
    { kind: 'house', name: 'Casa de la puerta', anchor: 'house11', w: 7, d: 6, h: 4.3, side: 1, offset: 102 },
    { kind: 'barn', name: 'Granero de la corona', anchor: 'barn0', w: 12, d: 9, h: 5.5, side: -1, offset: 72 },
    { kind: 'chapel', name: 'Capilla del distrito', anchor: 'chapel0', w: 9, d: 9, h: 6.5, side: 1, offset: -60 },
  ],
};

const SPECS: TownSpec[] = [
  {
    id: 'villa_elfica', name: 'Lythien', radius: 46, walled: false, style: 'elf',
    buildings: [
      { kind: 'inn', name: 'Posada de la Luna', interior: 'posada_lythien', anchor: 'inn', w: 9, d: 8, h: 5, side: 1, offset: 10 },
      { kind: 'shop', name: 'Bazar del Bosque', interior: 'tienda_lythien', anchor: 'shop', w: 8, d: 7, h: 4.6, side: -1, offset: -12 },
      { kind: 'temple', name: 'Santuario de la Luna', interior: 'templo_lythien', anchor: 'temple', w: 10, d: 10, h: 7, side: 1, offset: -28 },
      { kind: 'house', name: 'Casa', anchor: 'house0', w: 6, d: 5, h: 4, side: -1, offset: 26 },
      { kind: 'house', name: 'Casa', anchor: 'house1', w: 6, d: 5, h: 4, side: 1, offset: 30 },
    ],
  },
  {
    id: 'kharun', name: 'Kharun', radius: 52, walled: true, style: 'dwarf',
    buildings: [
      { kind: 'smith', name: 'Gran Forja', interior: 'forja_kharun', anchor: 'smith', w: 11, d: 9, h: 5.5, side: 1, offset: 6 },
      { kind: 'inn', name: 'Taberna del Yunque', interior: 'posada_kharun', anchor: 'inn', w: 10, d: 8, h: 5, side: -1, offset: 16 },
      { kind: 'shop', name: 'Mercado de Piedra', interior: 'tienda_kharun', anchor: 'shop', w: 9, d: 8, h: 4.8, side: 1, offset: 24 },
      { kind: 'house', name: 'Casa', anchor: 'house0', w: 7, d: 6, h: 4.2, side: -1, offset: -16 },
    ],
  },
  {
    id: 'puesto_sol', name: 'Puesto del Sol', radius: 38, walled: false, style: 'desert',
    buildings: [
      { kind: 'inn', name: 'Caravasar', interior: 'posada_sol', anchor: 'inn', w: 10, d: 9, h: 5, side: 1, offset: 4 },
      { kind: 'shop', name: 'Bazar de Especias', interior: 'tienda_sol', anchor: 'shop', w: 9, d: 8, h: 4.6, side: -1, offset: 10 },
      { kind: 'house', name: 'Casa', anchor: 'house0', w: 6, d: 6, h: 4, side: 1, offset: -14 },
    ],
  },
  {
    id: 'ciudad_ceniza', name: 'Ciudad de Ceniza', radius: 58, walled: true, style: 'demon',
    buildings: [
      { kind: 'inn', name: 'Taberna del Azufre', interior: 'posada_ceniza', anchor: 'inn', w: 11, d: 9, h: 5.5, side: 1, offset: 8 },
      { kind: 'smith', name: 'Forja de Obsidiana', interior: 'forja_ceniza', anchor: 'smith', w: 10, d: 9, h: 5.4, side: -1, offset: -14 },
      { kind: 'temple', name: 'Templo del Vacío', interior: 'templo_ceniza', anchor: 'temple', w: 12, d: 11, h: 8, side: 1, offset: -30 },
      { kind: 'shop', name: 'Mercado de Almas', interior: 'tienda_ceniza', anchor: 'shop', w: 9, d: 8, h: 4.8, side: -1, offset: 28 },
    ],
  },
  {
    id: 'refugio_escarcha', name: 'Refugio Escarcha', radius: 40, walled: false, style: 'snow',
    buildings: [
      { kind: 'inn', name: 'Posada del Hogar', interior: 'posada_escarcha', anchor: 'inn', w: 10, d: 9, h: 5, side: 1, offset: 2 },
      { kind: 'shop', name: 'Provisiones del Norte', interior: 'tienda_escarcha', anchor: 'shop', w: 8, d: 7, h: 4.4, side: -1, offset: 12 },
      { kind: 'temple', name: 'Capilla de la Aurora', interior: 'templo_escarcha', anchor: 'temple', w: 10, d: 10, h: 7, side: 1, offset: -18 },
      { kind: 'house', name: 'Casa', anchor: 'house0', w: 6, d: 6, h: 4, side: -1, offset: -12 },
    ],
  },
  {
    id: 'campamento', name: 'Campamento de Aventureros', radius: 46, walled: false, style: 'camp',
    buildings: [
      { kind: 'guild', name: 'Gremio de Aventureros', interior: 'gremio_campamento', anchor: 'guild', w: 12, d: 9, h: 5.5, side: 1, offset: 0 },
      { kind: 'inn', name: 'Tienda Común', interior: 'posada_campamento', anchor: 'inn', w: 9, d: 8, h: 4.6, side: -1, offset: 14 },
      { kind: 'shop', name: 'Suministros', interior: 'tienda_campamento', anchor: 'shop', w: 8, d: 7, h: 4, side: 1, offset: 20 },
    ],
  },
  {
    id: 'porto_oro', name: 'Porto Oro', radius: 55, walled: false, style: 'port',
    buildings: [
      { kind: 'shop', name: 'Gran Mercado', interior: 'tienda_porto', anchor: 'shop', w: 12, d: 10, h: 5.5, side: 1, offset: 6 },
      { kind: 'inn', name: 'Posada del Puerto', interior: 'posada_porto', anchor: 'inn', w: 10, d: 9, h: 5, side: -1, offset: 18 },
      { kind: 'guild', name: 'Gremio de Comerciantes', interior: 'gremio_porto', anchor: 'guild', w: 11, d: 9, h: 5.5, side: 1, offset: -22 },
      { kind: 'smith', name: 'Forja del Muelle', interior: 'forja_porto', anchor: 'smith', w: 9, d: 8, h: 5, side: -1, offset: -6 },
      { kind: 'house', name: 'Casa', anchor: 'house0', w: 7, d: 6, h: 4.2, side: 1, offset: 30 },
    ],
  },
  {
    id: 'pueblo_roble', name: 'Pueblo Roble', radius: 30, walled: false, style: 'camp',
    buildings: [
      { kind: 'inn', name: 'Posada del Roble', interior: 'posada_roble', anchor: 'inn', w: 8, d: 7, h: 4.4, side: 1, offset: 4 },
      { kind: 'shop', name: 'Tienda de Aldea', interior: 'tienda_roble', anchor: 'shop', w: 7, d: 6, h: 4, side: -1, offset: -8 },
      { kind: 'house', name: 'Casa', anchor: 'house0', w: 6, d: 5, h: 4, side: 1, offset: -14 },
      { kind: 'house', name: 'Casa', anchor: 'house1', w: 6, d: 5, h: 4, side: -1, offset: 14 },
    ],
  },
  {
    id: 'molinos_vega', name: 'Molinos de la Vega', radius: 34, walled: false, style: 'human',
    buildings: [
      { kind: 'inn', name: 'Venta de la Vega', anchor: 'inn', w: 8, d: 7, side: 1 },
      { kind: 'barn', name: 'Granero de los molineros', anchor: 'barn', w: 9, d: 7, side: -1 },
      { kind: 'house', name: 'Casa del molinero', anchor: 'house0', w: 6, d: 5, side: 1 },
      { kind: 'house', name: 'Casa de la Vega', anchor: 'house1', w: 6, d: 5, side: -1 },
    ],
  },
  {
    id: 'valle_lino', name: 'Valle del Lino', radius: 28, walled: false, style: 'camp',
    buildings: [
      { kind: 'shop', name: 'Puesto de los tejedores', anchor: 'shop', w: 7, d: 6, side: 1 },
      { kind: 'house', name: 'Casa de la tejedora', anchor: 'house0', w: 6, d: 5, side: -1 },
      { kind: 'barn', name: 'Secadero', anchor: 'barn', w: 7, d: 6, side: -1 },
    ],
  },
  {
    id: 'puente_cobre', name: 'Puente de Cobre', radius: 58, walled: true, style: 'human',
    buildings: [
      { kind: 'smith', name: 'Forja del puente', anchor: 'smith', w: 9, d: 8, side: 1 },
      { kind: 'inn', name: 'Posada de la Herradura', anchor: 'inn', w: 10, d: 8, side: -1 },
      { kind: 'shop', name: 'Almacén de caravanas', anchor: 'shop', w: 9, d: 7, side: 1 },
      { kind: 'chapel', name: 'Capilla del camino', anchor: 'chapel', w: 8, d: 7, side: -1 },
      { kind: 'house', name: 'Casa del herrero', anchor: 'house0', w: 7, d: 6, side: -1 },
      { kind: 'house', name: 'Casa del recaudador', anchor: 'house1', w: 7.5, d: 6.5, side: 1 },
      { kind: 'house', name: 'Casa del carretero', anchor: 'house2', w: 6, d: 5.5, side: 1 },
    ],
  },
  {
    id: 'aldea_mistral', name: 'Aldea Mistral', radius: 38, walled: false, style: 'human',
    buildings: [
      { kind: 'guild', name: 'Delegación del Gremio', interior: 'gremio_mistral', anchor: 'guild', w: 10, d: 8, h: 5, side: 1, offset: -4 },
      { kind: 'inn', name: 'Posada de la Brisa', interior: 'posada_mistral', anchor: 'inn', w: 9, d: 8, h: 4.8, side: -1, offset: 12 },
      { kind: 'shop', name: 'Mercado Mistral', interior: 'tienda_mistral', anchor: 'shop', w: 8, d: 7, h: 4.4, side: 1, offset: 20 },
      { kind: 'house', name: 'Casa del molinero', anchor: 'house0', w: 7, d: 6, h: 4.2, side: -1, offset: -18 },
      { kind: 'house', name: 'Casa de la tejedora', anchor: 'house1', w: 7, d: 6, h: 4.3, side: 1, offset: -24 },
      { kind: 'house', name: 'Casa del hortelano', anchor: 'house2', w: 6, d: 6, h: 4, side: -1, offset: 28 },
    ],
  },
  {
    id: 'pueblo_rio', name: 'Pueblo Río', radius: 34, walled: false, style: 'elf',
    buildings: [
      { kind: 'inn', name: 'Posada del Cauce', interior: 'posada_rio', anchor: 'inn', w: 9, d: 8, h: 4.7, side: 1, offset: 4 },
      { kind: 'shop', name: 'Artesanía del Río', interior: 'tienda_rio', anchor: 'shop', w: 8, d: 7, h: 4.4, side: -1, offset: -8 },
      { kind: 'temple', name: 'Santuario de la Curandera', interior: 'templo_rio', anchor: 'temple', w: 9, d: 9, h: 6, side: 1, offset: -22 },
      { kind: 'house', name: 'Casa del pescador', anchor: 'house0', w: 6, d: 5, h: 4, side: -1, offset: 18 },
      { kind: 'house', name: 'Casa del herborista', anchor: 'house1', w: 7, d: 6, h: 4.2, side: 1, offset: 24 },
    ],
  },
  {
    id: 'bastion_vacio', name: 'Bastión del Vacío', radius: 46, walled: true, style: 'demon',
    buildings: [
      { kind: 'guild', name: 'Orden de la Llama Negra', interior: 'gremio_vacio', anchor: 'guild', w: 12, d: 9, h: 5.8, side: 1, offset: -6 },
      { kind: 'smith', name: 'Forja de Sangre', interior: 'forja_vacio', anchor: 'smith', w: 10, d: 8, h: 5.3, side: -1, offset: 12 },
      { kind: 'shop', name: 'Mercader de Almas', interior: 'tienda_vacio', anchor: 'shop', w: 9, d: 8, h: 4.8, side: 1, offset: 22 },
      { kind: 'house', name: 'Torre de los acólitos', anchor: 'house0', w: 7, d: 7, h: 6.2, side: -1, offset: -22 },
      { kind: 'house', name: 'Casa de los sirvientes', anchor: 'house1', w: 7, d: 6, h: 4.5, side: 1, offset: -30 },
    ],
  },
  {
    id: 'puerto_neblina', name: 'Puerto Neblina', radius: 40, walled: false, style: 'port',
    buildings: [
      { kind: 'inn', name: 'Posada de la Marea', interior: 'posada_neblina', anchor: 'inn', w: 10, d: 8, h: 5, side: 1, offset: 4 },
      { kind: 'shop', name: 'Lonja de Pescado', interior: 'tienda_neblina', anchor: 'shop', w: 10, d: 8, h: 4.8, side: -1, offset: -6 },
      { kind: 'guild', name: 'Gremio de Cartógrafos', interior: 'gremio_neblina', anchor: 'guild', w: 10, d: 8, h: 5.2, side: 1, offset: -20 },
      { kind: 'house', name: 'Casa del farero', anchor: 'house0', w: 7, d: 6, h: 4.5, side: -1, offset: 20 },
      { kind: 'house', name: 'Casa de los marineros', anchor: 'house1', w: 8, d: 6, h: 4.4, side: 1, offset: 26 },
    ],
  },
  {
    id: 'fangoria', name: 'Fangoria', radius: 68, walled: true, style: 'camp',
    buildings: [
      { kind: 'guild', name: 'Salón de la Manada', interior: 'gremio_fangoria', anchor: 'guild', w: 13, d: 10, h: 6, side: 1, offset: -10 },
      { kind: 'smith', name: 'Forja de Colmillo y Hierro', interior: 'forja_fangoria', anchor: 'smith', w: 10, d: 8, h: 5.2, side: -1, offset: 12 },
      { kind: 'shop', name: 'Mercado de Pieles y Especias', interior: 'tienda_fangoria', anchor: 'shop', w: 10, d: 8, h: 5, side: 1, offset: 18 },
      { kind: 'inn', name: 'Taberna del Lobo Blanco', interior: 'posada_fangoria', anchor: 'inn', w: 10, d: 9, h: 5.2, side: -1, offset: -14 },
      { kind: 'temple', name: 'Altar de los Ancestros', interior: 'templo_fangoria', anchor: 'temple', w: 10, d: 10, h: 6.8, side: 1, offset: 34 },
      { kind: 'house', name: 'Cabaña de cazadores', anchor: 'house0', w: 7, d: 6, h: 4.3, side: -1, offset: 32 },
      { kind: 'house', name: 'Casa del clan bestia', anchor: 'house1', w: 7.5, d: 6.5, h: 4.5, side: 1, offset: -28 },
    ],
  },
];

interface CastleInfo {
  name: string;
  interior: string;
  style: CastleStyle;
  scale: number;
}

const ALDORIA_TOWNS: TownSpec[] = ALDORIA_SETTLEMENTS.map(place => ({
  id: place.id, name: place.name, radius: place.radius,
  walled: !!place.city, style: place.city ? 'human' : 'camp', compact: !place.city,
  buildings: [
    { kind: 'smith', name: 'Taller de ' + place.name, anchor: 'smith', interior: place.id + '_forja', side: 1, offset: -12 },
    { kind: 'house', name: 'Casa del camino', anchor: 'house0', side: -1, offset: -12 },
    { kind: 'house', name: 'Casa del mercado', anchor: 'house1', side: 1, offset: 12 },
    { kind: 'house', name: 'Casa de los artesanos', anchor: 'house2', side: -1, offset: 12 },
    ...(place.city ? [
      { kind: 'inn', name: 'Posada', anchor: 'inn', interior: place.id + '_posada', side: 1, offset: 25 },
      { kind: 'house', name: 'Casa de los viajeros', anchor: 'house3', side: -1, offset: 25 },
      { kind: 'training', name: 'Patio de instrucción', anchor: 'training', interior: place.id + '_patio', side: -1, offset: -25 },
    ] : []),
  ],
}));

const CASTLE_BY_TOWN: Record<string, CastleInfo> = {
  aldoria: { name: 'Castillo de la Corona Dorada', interior: 'castillo_aldoria', style: 'human', scale: 1 },
  kharun: { name: 'Bastión del Yunque de Kharun', interior: 'castillo_kharun', style: 'dwarf', scale: 0.68 },
  ciudad_ceniza: { name: 'Ciudadela del Vacío', interior: 'castillo_ceniza', style: 'demon', scale: 0.78 },
  refugio_escarcha: { name: 'Castillo de la Aurora', interior: 'castillo_escarcha', style: 'snow', scale: 0.68 },
  villa_elfica: { name: 'Palacio de la Luna', interior: 'castillo_lythien', style: 'elf', scale: 0.72 },
  porto_oro: { name: 'Castillo del Puerto', interior: 'castillo_porto', style: 'port', scale: 0.76 },
  campamento: { name: 'Castillo del Campamento', interior: 'castillo_campamento', style: 'camp', scale: 0.72 },
  fangoria: { name: 'Ciudadela del Rey Bestia Fenrir', interior: 'castillo_fangoria', style: 'camp', scale: 0.84 },
};

interface StylePalette {
  wall: number; roof: number; stone: number; wood: number; lamp: number;
  road: number; roadAlt: number; curb: number; ground: number; accent: number; metal: number;
}

const STYLE: Record<TownSpec['style'], StylePalette> = {
  human:  { wall: 0xdcc9a7, roof: 0x9a4337, stone: 0x918d84, wood: 0x6b4630, lamp: 0xffc46a, road: 0x777269, roadAlt: 0x91897d, curb: 0xb6afa1, ground: 0x827c6f, accent: 0xa84738, metal: 0x6a5a45 },
  elf:    { wall: 0xeee1bc, roof: 0x3f8d67, stone: 0x8fa092, wood: 0xc2a16c, lamp: 0x9fe8ff, road: 0x748171, roadAlt: 0x91a08b, curb: 0xc0c6a8, ground: 0x728267, accent: 0x4da778, metal: 0x728c79 },
  dwarf:  { wall: 0x716962, roof: 0x343b42, stone: 0x45474a, wood: 0x4b3528, lamp: 0xffa53a, road: 0x55575a, roadAlt: 0x696a69, curb: 0x85827a, ground: 0x555652, accent: 0xb4c0c3, metal: 0x9ca8ad },
  desert: { wall: 0xe0bb7f, roof: 0xb8663f, stone: 0xc49a65, wood: 0x8a603c, lamp: 0xffd88a, road: 0xb79a70, roadAlt: 0xd0b386, curb: 0xd7bd8d, ground: 0xb99865, accent: 0xd67d42, metal: 0x8e6a45 },
  demon:  { wall: 0x3b2b39, roof: 0x671e2d, stone: 0x211a25, wood: 0x251b25, lamp: 0xff4a6a, road: 0x30252e, roadAlt: 0x44303a, curb: 0x5b3440, ground: 0x2a202a, accent: 0xd33a48, metal: 0x766473 },
  snow:   { wall: 0xd9e7ed, roof: 0x334554, stone: 0x809ba7, wood: 0x5a473d, lamp: 0xb9edff, road: 0x8fa6b1, roadAlt: 0xaec1c8, curb: 0xd4e1e5, ground: 0xc8d8df, accent: 0x8fd9ef, metal: 0x728f9d },
  camp:   { wall: 0xd6bd8d, roof: 0x8b5b38, stone: 0x817867, wood: 0x715035, lamp: 0xffc46a, road: 0x8c7e66, roadAlt: 0xa19072, curb: 0xa99a78, ground: 0x81755f, accent: 0x9d5738, metal: 0x655144 },
  port:   { wall: 0xead9b5, roof: 0x2f6f91, stone: 0x9c9788, wood: 0x6e4b33, lamp: 0xffd88a, road: 0x7d817d, roadAlt: 0x93968e, curb: 0xb9b5a4, ground: 0x85887c, accent: 0x327b9d, metal: 0x68767a },
};

export class Town {
  static build(spec: TownSpec, groundY: (x: number, z: number) => number): { instance: TownInstance; group: THREE.Group } {
    const st = STYLE[spec.style];
    const group = new THREE.Group();
    const colliders: TownInstance['colliders'] = [];
    const gates: TownGate[] = [];
    const anchors = new Map<string, TownAnchor>();
    const buildings: TownBuilding[] = [];
    const lamps: THREE.Object3D[] = [];
    const wander: THREE.Vector3[] = [];
    const rng = mulberry32(hash(spec.id));
    const baseY = groundY(0, 0);
    const R = spec.radius;
    const perimeter = R * (spec.walled ? 0.70 : 0.78);
    const gateHalf = 5.2;

    // ---------------- suelo urbano y plaza central amplia
    const cityGround = new THREE.Mesh(
      new THREE.CircleGeometry(R * 0.995, 64),
      finishSurface(new THREE.MeshStandardMaterial({ color: st.ground }), 'terrain'),
    );
    cityGround.rotation.x = -Math.PI / 2;
    cityGround.position.y = baseY + 0.015;
    cityGround.receiveShadow = true;
    group.add(cityGround);

    const plazaRadius = spec.radius >= 50 ? 12.5 : 10.5;
    const paving = new THREE.CircleGeometry(plazaRadius, 48);
    paving.rotateX(-Math.PI / 2);
    applyMasonryUV(paving);
    const plaza = new THREE.Mesh(paving, masonryMaterial(new THREE.Color(st.roadAlt).lerp(new THREE.Color(0xffffff), 0.48).getHex()));
    plaza.position.y = baseY + 0.075;
    plaza.receiveShadow = true;
    group.add(plaza);
    const plazaRim = new THREE.Mesh(
      new THREE.TorusGeometry(plazaRadius + 0.05, 0.22, 5, 48),
      finishSurface(new THREE.MeshStandardMaterial({ color: st.curb }), 'stone'),
    );
    plazaRim.rotation.x = Math.PI / 2;
    plazaRim.position.y = baseY + 0.13;
    plazaRim.receiveShadow = true;
    group.add(plazaRim);

    // ---------------- red urbana: bucles, ejes y calles de servicio
    const roadParts: Part[] = [];
    const roadCorridors: { x1: number; z1: number; x2: number; z2: number; width: number }[] = [];
    const addRoadSegment = (x1: number, z1: number, x2: number, z2: number, width = 7.7, curbs = true) => {
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) return;
      const ry = Math.atan2(dx, dz);
      const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
      roadParts.push(box(width, 0.12, len, cx, baseY + 0.045, cz, ry, new THREE.Color(st.road).lerp(new THREE.Color(0xffffff), 0.48).getHex()));
      if (curbs) {
        const nx = Math.cos(ry), nz = -Math.sin(ry);
        for (const side of [-1, 1]) {
          roadParts.push(box(0.42, 0.22, len, cx + nx * (width / 2 + 0.26), baseY + 0.12, cz + nz * (width / 2 + 0.26), ry, st.curb));
        }
      }
      roadCorridors.push({ x1, z1, x2, z2, width });
    };

    addRoadSegment(0, 0, 0, perimeter + 2.2, 8.1, true);
    addRoadSegment(0, 0, perimeter + 2.2, 0, 8.1, true);
    addRoadSegment(0, 0, -(perimeter + 2.2), 0, 8.1, true);

    // La calle sureña bordea el castillo en vez de atravesarlo.
    const southTurn = perimeter * 0.62;
    addRoadSegment(0, 0, southTurn, 0, 6.1, false);
    addRoadSegment(southTurn, 0, southTurn, -perimeter * 0.64, 6.1, false);
    addRoadSegment(southTurn, -perimeter * 0.64, 0, -perimeter, 6.1, false);

    // ---------------- muralla continua, puertas y camino de ronda
    if (spec.walled) {
      const wallParts: Part[] = [];
      const wallGlow: Part[] = [];
      const addWallSegment = (cx: number, cz: number, length: number, ry: number) => {
        const seg = wallSegment(length + 0.08, 6.4, 1.35, st.stone);
        for (const part of seg) {
          part.geo.applyMatrix4(new THREE.Matrix4().makeRotationY(ry));
          part.geo.translate(cx, baseY, cz);
          wallParts.push(part);
        }
        const walk = box(length, 0.16, 1.95, 0, 6.48, 0, 0, st.curb);
        walk.geo.applyMatrix4(new THREE.Matrix4().makeRotationY(ry));
        walk.geo.translate(cx, baseY, cz);
        wallParts.push(walk);
        colliders.push({
          x: cx,
          z: cz,
          hw: ry === 0 ? length / 2 : 0.82,
          hd: ry === 0 ? 0.82 : length / 2,
        });
      };
      const runLength = perimeter - gateHalf;
      const runCenter = (perimeter + gateHalf) / 2;
      addWallSegment(-runCenter, perimeter, runLength, 0);
      addWallSegment(runCenter, perimeter, runLength, 0);
      addWallSegment(-runCenter, -perimeter, runLength, 0);
      addWallSegment(runCenter, -perimeter, runLength, 0);
      addWallSegment(perimeter, -runCenter, runLength, Math.PI / 2);
      addWallSegment(perimeter, runCenter, runLength, Math.PI / 2);
      addWallSegment(-perimeter, -runCenter, runLength, Math.PI / 2);
      addWallSegment(-perimeter, runCenter, runLength, Math.PI / 2);

      const addWatchTower = (x: number, z: number) => {
        wallParts.push(box(3.55, 8.6, 3.55, x, baseY + 4.3, z, 0, st.stone));
        wallParts.push(box(4.05, 0.45, 4.05, x, baseY + 8.78, z, 0, st.curb));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          wallParts.push(box(0.92, 1.2, 0.92, x + sx * 1.48, baseY + 9.45, z + sz * 1.48, 0, st.stone));
        }
        wallGlow.push(box(0.58, 0.85, 0.08, x, baseY + 5.7, z + 1.82, 0, 0xffffff));
        colliders.push({ x, z, hw: 2.05, hd: 2.05 });
      };

      // Torres distribuidas cada ~22 m, omitiendo el hueco de las puertas.
      for (const side of [0, 1, 2, 3]) {
        for (let t = -perimeter + 10; t <= perimeter - 9; t += 22) {
          if (Math.abs(t) < gateHalf + 4) continue;
          if (side === 0) addWatchTower(t, perimeter);
          else if (side === 1) addWatchTower(t, -perimeter);
          else if (side === 2) addWatchTower(perimeter, t);
          else addWatchTower(-perimeter, t);
        }
      }

      const addGate = (x: number, z: number, ry: number) => {
        const local: Part[] = [];
        for (const sx of [-1, 1]) {
          local.push(box(1.8, 8.2, 2.1, sx * (gateHalf + 1.05), 4.1, 0, 0, st.stone));
          local.push(box(2.25, 0.42, 2.45, sx * (gateHalf + 1.05), 8.25, 0, 0, st.curb));
        }
        local.push(box((gateHalf + 1.05) * 2 + 1.8, 1.35, 2.25, 0, 8.95, 0, 0, st.stone));
        local.push(box((gateHalf + 1.05) * 2 + 2.2, 0.3, 2.55, 0, 9.72, 0, 0, st.metal));
        const grid: Part[] = [];
        for (let bar = -10; bar <= 10; bar++) {
          grid.push(box(0.095, 5.4, 0.11, bar * 0.49, 2.8, 0, 0, st.metal));
          grid.push(cone(0.075, 0.19, 4, bar * 0.49, 0.14, 0, st.metal));
        }
        for (const y of [0.72, 2.3, 4, 5.42]) grid.push(box(gateHalf * 2, 0.13, 0.15, 0, y, 0, 0, st.metal));
        const panel = mergedMesh(grid, surfaceMaterial());
        const lift = 5.5;
        panel.position.set(x, baseY + lift, z);
        panel.rotation.y = ry;
        group.add(panel);
        colliders.push({ x, z, hw: ry === 0 ? gateHalf : 0.16, hd: ry === 0 ? 0.16 : gateHalf, gateId: gates.length });
        gates.push({ panel, ground: baseY, lift });
        for (const side of [-1, 1]) {
          local.push(box(gateHalf * 2 + 0.7, 2.75, 0.28, 0, 9.7, side * 0.84, 0, st.stone));
        }
        local.push(box(gateHalf * 2 + 1.2, 0.26, 2.05, 0, 11.1, 0, 0, st.curb));
        for (const part of local) {
          part.geo.applyMatrix4(new THREE.Matrix4().makeRotationY(ry));
          part.geo.translate(x, baseY, z);
          wallParts.push(part);
        }
        for (const sx of [-1, 1]) {
          const lx = sx * (gateHalf + 1.05);
          const wx = x + Math.cos(ry) * lx, wz = z - Math.sin(ry) * lx;
          colliders.push({ x: wx, z: wz, hw: ry === 0 ? 1.0 : 1.15, hd: ry === 0 ? 1.15 : 1.0 });
        }
      };
      addGate(0, perimeter, 0);
      addGate(0, -perimeter, 0);
      addGate(perimeter, 0, Math.PI / 2);
      addGate(-perimeter, 0, Math.PI / 2);
      group.add(mergedMesh(wallParts, surfaceMaterial()));
      const wallGlowMesh = new THREE.Mesh(mergeParts(wallGlow), glowMaterial(st.lamp));
      wallGlowMesh.castShadow = false;
      group.add(wallGlowMesh);
      anchors.set('gate', { name: 'gate', pos: new THREE.Vector3(0, baseY, perimeter - 2.4), facing: Math.PI });
    }

    // ---------------- castillo capitalino al fondo de la ciudad
    const castleInfo = CASTLE_BY_TOWN[spec.id];
    const castleScale = castleInfo?.scale ?? (spec.style === 'elf' ? 0.72 : spec.style === 'snow' ? 0.68 : 0.78);
    const castleZ = -R * 0.42;
    const castleY = groundY(0, castleZ);
    if (castleInfo) {
      const builtCastle = castle(castleInfo.style, castleScale);
      builtCastle.group.position.set(0, castleY, castleZ);
      builtCastle.group.rotation.y = 0;
      group.add(builtCastle.group);
      for (const c of builtCastle.colliders) colliders.push({ x: c.x, z: castleZ + c.z, hw: c.hw, hd: c.hd });
      const castleDoor = new THREE.Vector3(0, castleY, castleZ + 15.72 * castleScale);
      const castleW = 42 * castleScale, castleD = 36 * castleScale;
      buildings.push({
        id: spec.id + '_castle', kind: 'castle', name: castleInfo.name,
        pos: new THREE.Vector3(0, castleY, castleZ), rot: 0, w: castleW, d: castleD, h: 20 * castleScale,
        door: castleDoor, doorMesh: builtCastle.door, interior: castleInfo.interior,
      });
      anchors.set('castle', { name: 'castle', pos: castleDoor.clone().add(new THREE.Vector3(0, 0, 1.7)), facing: Math.PI });
      addRoadSegment(0, 0, 0, castleZ + 15.72 * castleScale, 5.2, false);
    }

    // ---------------- edificios de servicio sobre plots alternados
    const doorPoints: THREE.Vector3[] = [];
    const servicePlans: { x: number; z: number; door: THREE.Vector3 }[] = [];
    const occupied: { x: number; z: number; w: number; d: number; rot: number }[] = [];
    if (castleInfo) occupied.push({ x: 0, z: castleZ, w: 42 * castleScale, d: 36 * castleScale, rot: 0 });
    const innerX = Math.max(16, Math.min(22, R * 0.25));
    const outerX = Math.max(26, Math.min(35, R * 0.42));
    const candidateSets: [number, number][] = [
      [innerX, 13],
      [outerX, 26],
      [innerX, Math.min(42, R * 0.64)],
      [outerX, Math.min(47, R * 0.66)],
      [Math.min(48, R * 0.58), Math.min(31, R * 0.40)],
    ];

    for (const b of spec.buildings) {
      const w = b.w ?? 8, d = b.d ?? 7, h = b.h ?? 5;
      const side = b.side ?? ((b.offset ?? 0) < 0 ? -1 : 1);
      const rot = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      let chosen = spec.compact ? { x: side * 15, z: b.offset ?? 12 } : undefined;
      for (const [candidateX, candidateZ] of chosen ? [] : candidateSets) {
        const x = candidateX * side, z = candidateZ;
        const radial = Math.hypot(x, z) + Math.max(w, d) * 0.58;
        if (radial > R - 2.5) continue;
        if (Math.abs(x) - w / 2 < 5.8 || z - d / 2 < 5.6) continue;
        if (spec.walled && (Math.abs(x) + w / 2 > perimeter - 3 || z + d / 2 > perimeter - 3)) continue;
        let overlaps = false;
        for (const o of occupied) {
          if (rectanglesOverlap({ x, z, w, d, rot }, o, 2.2)) {
            overlaps = true;
            break;
          }
        }
        if (overlaps) continue;
        chosen = { x, z };
        break;
      }
      if (!chosen) {
        const fallbackX = side * Math.max(15, Math.min(R * 0.47, perimeter - 9));
        const fallbackZ = 14 + (Math.abs(b.offset ?? 0) % 17);
        chosen = { x: fallbackX, z: fallbackZ };
      }
      const bx = chosen.x, bz = chosen.z;
      occupied.push({ x: bx, z: bz, w, d, rot });
      const y = groundY(bx, bz);

      let built: Built;
      if (b.kind === 'chapel') {
        built = chapel(w, d, h, st.stone, st.roof, st.metal, st.lamp);
      } else if (b.kind === 'barn' || b.kind === 'warehouse') {
        built = barn(w, d, h, st.wood, st.roof, st.metal);
      } else if (spec.style === 'camp' && b.kind !== 'guild' && b.kind !== 'house') {
        built = buildCamp(w, d, h, st, b.name);
      } else if (b.kind === 'temple') {
        built = buildTemple(w, d, h, st);
      } else if (b.kind === 'smith') {
        built = buildSmith(w, d, h, st);
      } else if (b.kind === 'guild') {
        built = buildGuild(w, d, h, st, b.name);
      } else if (b.kind === 'inn') {
        built = buildInn(w, d, h, st, b.name);
      } else if (b.kind === 'shop' || b.kind === 'alchemy') {
        built = buildShop(w, d, h, st, b.kind === 'alchemy' ? 0x6ac08a : 0x4a7ab8, b.name);
      } else {
        built = house(w, d, h, st.wall, st.roof, { doorSide: 2, lit: true });
      }
      built.group.position.set(bx, y, bz);
      built.group.rotation.y = rot;
      group.add(built.group);

      const cos = Math.cos(rot), sin = Math.sin(rot);
      for (const c of built.colliders) {
        colliders.push({ x: bx + c.x * cos + c.z * sin, z: bz - c.x * sin + c.z * cos, hw: Math.abs(c.hw * cos) + Math.abs(c.hd * sin), hd: Math.abs(c.hd * cos) + Math.abs(c.hw * sin) });
      }
      // El umbral debe coincidir con la puerta que genera la estructura;
      // 0.6m dejaba el panel flotando fuera del marco.
      const doorLocal = new THREE.Vector3(0, 0, d / 2 + 0.075);
      const doorWorld = doorLocal.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), rot).add(new THREE.Vector3(bx, y, bz));
      doorPoints.push(doorWorld.clone());
      const outward = new THREE.Vector3(Math.sin(rot), 0, Math.cos(rot));
      const anchorPos = doorWorld.clone().addScaledVector(outward, 1.35);
      buildings.push({
        id: spec.id + '_' + b.anchor, kind: b.kind, name: b.name,
        pos: new THREE.Vector3(bx, y, bz), rot, w, d, h,
        door: doorWorld, doorMesh: built.door, visualRoot: built.group, interior: b.interior,
      });
      anchors.set(b.anchor, { name: b.anchor, pos: anchorPos, facing: rot + Math.PI });
      if (b.anchor === 'house0') anchors.set('home', { name: 'home', pos: doorWorld.clone().addScaledVector(outward, 0.75), facing: rot + Math.PI });
      servicePlans.push({ x: bx, z: bz, door: doorWorld });
      addRoadSegment(0, doorWorld.z, doorWorld.x, doorWorld.z, 3.8, false);
    }

    // ---------------- plaza, fuente y puntos de paseo
    const f = fountain(st.stone); f.position.set(0, baseY, 0); group.add(f);
    colliders.push({ x: 0, z: 0, hw: 2.25, hd: 2.25 });
    anchors.set('plaza', { name: 'plaza', pos: new THREE.Vector3(0, baseY, plazaRadius - 2.2), facing: 0 });

    if (spec.style === 'camp') {
      const cf = campfire(); cf.position.set(7.2, baseY, -7.2); group.add(cf);
      colliders.push({ x: 7.2, z: -7.2, hw: 0.8, hd: 0.8 });
    }

    const wanderCandidates: [number, number][] = [
      [0, 8], [0, -8], [0, 19], [0, -18], [8, 0], [-8, 0], [18, 0], [-18, 0],
    ];
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + 0.42;
      wanderCandidates.push([Math.cos(a) * (plazaRadius - 2.1), Math.sin(a) * (plazaRadius - 2.1)]);
    }
    for (const [x, z] of wanderCandidates) {
      if (Math.hypot(x, z) > R - 4) continue;
      if (insideBuilding(buildings, x, z, 0.9)) continue;
      if (doorPoints.some(p => Math.hypot(p.x - x, p.z - z) < 3.2)) continue;
      wander.push(new THREE.Vector3(x, groundY(x, z), z));
    }

    const distanceToRoad = (x: number, z: number, width: number) => {
      let best = Infinity;
      for (const road of roadCorridors) {
        const dx = road.x2 - road.x1, dz = road.z2 - road.z1;
        const len2 = dx * dx + dz * dz;
        const t = len2 > 0 ? THREE.MathUtils.clamp(((x - road.x1) * dx + (z - road.z1) * dz) / len2, 0, 1) : 0;
        best = Math.min(best, Math.hypot(x - road.x1 - dx * t, z - road.z1 - dz * t) - road.width / 2);
      }
      return best;
    };
    const isProtected = (x: number, z: number, pad = 0): boolean => {
      if (insideBuilding(buildings, x, z, pad + 0.7)) return true;
      if (Math.hypot(x, z) < plazaRadius + pad) return true;
      if (doorPoints.some(p => Math.hypot(p.x - x, p.z - z) < 2.8 + pad)) return true;
      if (distanceToRoad(x, z, 0) < pad + 0.35) return true;
      if (spec.style !== 'port') {
        if (Math.hypot(x - R * 0.62, z + R * 0.27) < 6.2 + pad) return true;
        if (Math.hypot(x + R * 0.62, z + R * 0.27) < 7.0 + pad) return true;
      }
      for (const a of anchors.values()) if (Math.hypot(a.pos.x - x, a.pos.z - z) < 2.25 + pad) return true;
      for (const p of wander) if (Math.hypot(p.x - x, p.z - z) < 2.1 + pad) return true;
      return false;
    };

    // ---------------- bazar con toldos de colores
    const stallCount = spec.radius > 48 ? 6 : spec.radius > 34 ? 4 : 3;
    for (let i = 0; i < stallCount; i++) {
      let sx = 0, sz = 0, a = 0;
      let found = false;
      for (let attempt = 0; attempt < 28; attempt++) {
        a = 0.42 + i * 1.17 + attempt * 0.37;
        const r = plazaRadius + 2.4 + (attempt % 3) * 1.25;
        sx = Math.cos(a) * r; sz = Math.sin(a) * r;
        if (!isProtected(sx, sz, 0.45)) { found = true; break; }
      }
      if (!found) continue;
      const bakery = spec.id === 'aldoria' && !anchors.has('bakery');
      const stall = marketStall([0x9a3a3a, 0x3a6a9a, 0x9a8a3a, 0x6a3a9a, 0x4f8a55, 0xb07635][i % 6], bakery);
      if (bakery) anchors.set('bakery', {
        name: 'bakery', pos: new THREE.Vector3(sx + Math.cos(a) * 2.6, groundY(sx, sz), sz + Math.sin(a) * 2.6), facing: -a - Math.PI / 2,
      });
      stall.group.position.set(sx, groundY(sx, sz), sz);
      stall.group.rotation.y = -a + Math.PI / 2;
      group.add(stall.group);
      colliders.push({ x: sx, z: sz, hw: 1.4, hd: 1.4 });
      anchors.set('market' + i, { name: 'market' + i, pos: new THREE.Vector3(sx + Math.cos(a) * 1.7, groundY(sx, sz), sz - Math.sin(a) * 1.7), facing: -a - Math.PI / 2 });
    }
    if (!anchors.has('market')) anchors.set('market', { name: 'market', pos: new THREE.Vector3(plazaRadius + 1, baseY, 0), facing: 0 });

    // ---------------- farolas sobre las aceras
    const lampSpots: [number, number][] = [
      [-5.9, -R * 0.24], [5.9, -R * 0.11], [-5.9, R * 0.14], [5.9, R * 0.29],
      [-R * 0.2, -5.9], [R * 0.23, -5.9],
    ];
    for (const [x, z] of lampSpots) {
      if (Math.hypot(x, z) > R - 4) continue;
      const l = lamp(st.lamp);
      l.position.set(x, groundY(x, z), z);
      const light = new THREE.PointLight(st.lamp, 1.45, 11, 2);
      light.position.y = 3.05;
      l.add(light);
      group.add(l);
      lamps.push(l);
      colliders.push({ x, z, hw: 0.22, hd: 0.22 });
    }

    // ---------------- mobiliario urbano, setos, macetas y banderas
    const urban: Part[] = [];
    const urbanGlow: Part[] = [];
    const addUrbanBox = (w: number, h: number, d: number, x: number, z: number, ry: number, color: number, y = 0) => {
      urban.push(box(w, h, d, x, groundY(x, z) + y + h / 2, z, ry, color));
    };

    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 5 + i / 5 * Math.PI * 2;
      const x = Math.cos(a) * (plazaRadius - 2.5), z = Math.sin(a) * (plazaRadius - 2.5);
      const ry = -a + Math.PI / 2;
      addUrbanBox(2.05, 0.18, 0.62, x, z, ry, st.wood, 0.62);
      addUrbanBox(2.05, 0.72, 0.14, x - Math.sin(ry) * 0.26, z - Math.cos(ry) * 0.26, ry, st.wood, 0.92);
      addUrbanBox(0.16, 0.58, 0.5, x + Math.cos(ry) * 0.72, z - Math.sin(ry) * 0.72, ry, st.metal, 0.02);
      addUrbanBox(0.16, 0.58, 0.5, x - Math.cos(ry) * 0.72, z + Math.sin(ry) * 0.72, ry, st.metal, 0.02);
    }

    for (let i = 0; i < 8; i++) {
      const a = 0.35 + i / 8 * Math.PI * 2;
      const x = Math.cos(a) * (plazaRadius + 1.0), z = Math.sin(a) * (plazaRadius + 1.0);
      addUrbanBox(1.8, 0.7, 0.62, x, z, -a, spec.style === 'snow' ? 0x6f8d7a : 0x3f7045, 0.12);
    }
    for (const [x, z] of [[plazaRadius - 1.5, plazaRadius - 1.5], [-(plazaRadius - 1.5), -(plazaRadius - 1.5)]] as [number, number][]) {
      addUrbanBox(0.8, 0.62, 0.8, x, z, 0, st.curb, 0.02);
      addUrbanBox(0.65, 0.65, 0.65, x, z, 0.4, 0x4f7d49, 0.56);
    }

    // Postes de bandera en las cuatro entradas de la plaza.
    for (const [x, z] of [[-9.5, -9.5], [9.5, -9.5], [-9.5, 9.5], [9.5, 9.5]] as [number, number][]) {
      addUrbanBox(0.2, 5.2, 0.2, x, z, 0, st.metal, 0);
      addUrbanBox(1.5, 2.1, 0.08, x + 0.72, z, 0, st.accent, 3.65);
    }

    // Barriles, cajas y carros de grano alrededor del mercado.
    for (let attempt = 0; attempt < 34; attempt++) {
      const a = rng() * Math.PI * 2, r = plazaRadius + 4 + rng() * Math.min(18, R * 0.22);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!isProtected(x, z, 0.55)) continue;
      const y = groundY(x, z);
      if (attempt % 3 === 0) {
        urban.push(cyl(0.38, 0.42, 0.92, 14, x, y + 0.46, z, st.wood));
        for (const band of [0.18, 0.72]) urban.push(cyl(0.425, 0.425, 0.055, 14, x, y + band, z, st.metal));
        urban.push(cyl(0.35, 0.35, 0.04, 12, x, y + 0.923, z, 0x9f7951));
        colliders.push({ x, z, hw: 0.42, hd: 0.42 });
      } else if (attempt % 3 === 1) {
        const angle = rng() * 0.8;
        urban.push(box(0.8, 0.72, 0.72, x, y + 0.36, z, angle, st.wood));
        for (const yRail of [0.13, 0.59]) urban.push(box(0.85, 0.1, 0.76, x, y + yRail, z, angle, 0x9f7951));
        const half = 0.4 * Math.cos(angle) + 0.38 * Math.sin(angle);
        colliders.push({ x, z, hw: half, hd: half });
      } else {
        // Four iron-rimmed wheels and a ventilated oak bed, merged with urban props.
        rng(); // Preserve the draw used by the original cart orientation.
        for (const plank of [-0.48, -0.16, 0.16, 0.48]) {
          urban.push(box(2.3, 0.11, 0.295, x, y + 0.70, z + plank, 0, st.wood));
        }
        for (const side of [-1, 1]) {
          for (const rail of [0.85, 1.05]) {
            urban.push(box(2.35, 0.13, 0.058, x, y + rail, z + side * 0.61, 0, st.wood));
          }
          for (const offset of [-0.97, 0, 0.97]) urban.push(box(0.075, 0.42, 0.075, x + offset, y + 0.91, z + side * 0.61, 0, 0x886244));
        }
        for (const axle of [-0.77, 0.77]) {
          urban.push({ geo: transform(new THREE.CylinderGeometry(0.07, 0.07, 1.64, 8), x + axle, y + 0.41, z, Math.PI / 2, 0, 0), color: st.metal });
          for (const side of [-1, 1]) {
            const wz = z + side * 0.78;
            urban.push({ geo: transform(new THREE.TorusGeometry(0.385, 0.035, 6, 18), x + axle, y + 0.42, wz, 0, 0, 0), color: st.metal });
            urban.push({ geo: transform(new THREE.CylinderGeometry(0.09, 0.09, 0.18, 8), x + axle, y + 0.42, wz, Math.PI / 2, 0, 0), color: 0x6d5140 });
            for (let spoke = 0; spoke < 8; spoke++) {
              const theta = spoke * Math.PI / 4;
              urban.push({ geo: transform(new THREE.BoxGeometry(0.042, 0.36, 0.046),
                x + axle - Math.sin(theta) * 0.18, y + 0.42 + Math.cos(theta) * 0.18, wz, 0, 0, theta), color: 0x9e764f });
            }
          }
        }
        for (const offset of [-0.72, -0.18, 0.45]) {
          urban.push({ geo: transform(new THREE.SphereGeometry(1, 10, 7), x + offset, y + 0.96, z, 0, 0.3, 0, 0.34, 0.24, 0.39), color: 0xa99771 });
        }
        colliders.push({ x, z, hw: 1.2, hd: 0.91 });
      }
    }

    // Escudo y altar/reliquia de la plaza.
    addUrbanBox(1.15, 1.5, 0.18, -8.2, 1.9, -0.25, st.accent, 0.85);
    addUrbanBox(0.45, 0.75, 0.22, -8.2, 1.9, -0.25, st.metal, 1.05);
    addUrbanBox(0.16, 0.16, 0.27, -8.2, 1.9, -0.25, st.curb, 1.4);
    addUrbanBox(1.35, 0.65, 1.1, 8.1, -1.9, 0.12, st.stone, 0.02);
    addUrbanBox(0.85, 0.25, 0.72, 8.1, -1.9, 0.12, st.metal, 0.65);
    urbanGlow.push(box(0.36, 0.52, 0.36, 8.1, groundY(8.1, -1.9) + 1.05, -1.9, 0.12, 0xffffff));

    // Arboles urbanos, evitando puertas, aceras, anchors y paseo de NPC.
    const treeCount = spec.compact ? 3 : spec.radius > 45 ? 12 : 8;
    let placedTrees = 0;
    for (let attempt = 0; attempt < treeCount * 16 && placedTrees < treeCount; attempt++) {
      const a = rng() * Math.PI * 2;
      const r = R * (0.48 + rng() * 0.34);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (spec.walled && (Math.abs(x) > perimeter - 7 || Math.abs(z) > perimeter - 7)) continue;
      if (isProtected(x, z, 0.45)) continue;
      const y = groundY(x, z);
      let pieces: Part[];
      if (spec.style === 'desert') pieces = cactus(2.2 + rng() * 1.4, 0x65864a);
      else if (spec.style === 'snow') pieces = pineTree(4.5 + rng() * 2.4, 0x66858d, 0x59463c);
      else if (spec.style === 'demon') pieces = deadTree(4.4 + rng() * 2.2, 0x3b2d39);
      else if (spec.style === 'elf') pieces = broadTree(4.6 + rng() * 2.2, 0x4f8555, 0xb08c5d);
      else if (spec.style === 'dwarf') pieces = pineTree(4.6 + rng() * 2.2, 0x405d4e, 0x4b3528);
      else pieces = broadTree(4.2 + rng() * 2.4, 0x4f7748, st.wood);
      for (const p of pieces) { p.geo.translate(x, y, z); urban.push(p); }
      if (spec.style !== 'desert' && spec.style !== 'demon') colliders.push({ x, z, hw: 0.38, hd: 0.38 });
      placedTrees++;
    }

    // Detalles propios de cada cultura.
    for (let attempt = 0; attempt < (spec.compact ? 6 : 24); attempt++) {
      const a = rng() * Math.PI * 2, r = R * (0.34 + rng() * 0.43);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (spec.walled && (Math.abs(x) > perimeter - 7 || Math.abs(z) > perimeter - 7)) continue;
      if (isProtected(x, z, 0.4)) continue;
      const y = groundY(x, z);
      if (spec.style === 'elf') {
        for (const p of flower(rng() > 0.5 ? 0xffd1e4 : 0xffe98a)) { p.geo.translate(x, y, z); urban.push(p); }
        for (const p of grassTuft(0x72a85a, rng)) { p.geo.translate(x, y, z); urban.push(p); }
      } else if (spec.style === 'dwarf') {
        urban.push(box(0.8, 0.75, 0.65, x, y + 0.38, z, rng() * 1.5, 0x565b5d));
        urban.push(cyl(0.38, 0.46, 0.42, 7, x + 0.65, y + 0.21, z + 0.25, st.metal));
        urban.push(sph(0.24, x - 0.55, y + 0.85, z + 0.1, 0x9b8b62, 8));
      } else if (spec.style === 'desert') {
        urban.push(cyl(0.34, 0.25, 0.55, 8, x, y + 0.28, z, 0xb66f42));
        urban.push(cyl(0.3, 0.3, 0.08, 8, x, y + 0.58, z, 0x6f8d4e));
      } else if (spec.style === 'demon') {
        urban.push(cone(0.55, 2.2, 5, x, y + 1.1, z, 0x241a27));
        urbanGlow.push(cone(0.18, 0.68, 4, x, y + 1.45, z, 0xffffff));
      } else if (spec.style === 'snow') {
        urban.push(cone(0.4, 1.35, 5, x, y + 0.67, z, 0xa8d5e3));
        urban.push(sph(0.55, x + 0.7, y + 0.12, z + 0.3, 0xe4f0f2, 8));
      } else if (spec.style === 'camp') {
        urban.push(box(0.85, 0.6, 0.65, x, y + 0.3, z, rng(), 0x70513a));
        urban.push(cyl(0.28, 0.34, 0.7, 7, x + 0.7, y + 0.35, z, 0x8a6547));
      } else if (spec.style === 'port') {
        urban.push(box(0.75, 0.7, 0.75, x, y + 0.35, z, rng() * 0.8, st.wood));
        urban.push(cyl(0.32, 0.38, 0.82, 7, x + 0.7, y + 0.41, z, 0x795137));
      } else {
        urban.push(box(0.72, 0.72, 0.72, x, y + 0.36, z, rng() * 0.8, st.wood));
        urban.push(cyl(0.32, 0.38, 0.85, 7, x + 0.75, y + 0.43, z, 0x80583b));
      }
    }

    // ---------------- edificios periurbanos, capillas y graneros
    const addCivicBuilding = (
      kind: string, name: string, interior: string | undefined,
      w: number, d: number, h: number,
    ): boolean => {
      for (let attempt = 0; attempt < 90; attempt++) {
        const a = rng() * Math.PI * 2;
        const r = R * (0.54 + rng() * 0.23);
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (Math.hypot(x, z) > R - Math.max(w, d) * 0.62 - 2) continue;
        if (spec.walled && (Math.abs(x) + w / 2 > perimeter - 6 || Math.abs(z) + d / 2 > perimeter - 6)) continue;
        if (isProtected(x, z, 1.2)) continue;
        if (distanceToRoad(x, z, 0) < Math.hypot(w, d) * 0.5 + 1.1) continue;
        const rot = Math.abs(x) >= Math.abs(z)
          ? (x > 0 ? -Math.PI / 2 : Math.PI / 2)
          : (z > 0 ? Math.PI : 0);
        if (buildings.some(b => rectanglesOverlap({ x, z, w, d, rot }, { x: b.pos.x, z: b.pos.z, w: b.w, d: b.d, rot: b.rot }, 1.2))) continue;
        const built = kind === 'chapel'
          ? chapel(w, d, h, st.stone, st.roof, st.metal, st.lamp)
          : kind === 'training'
            ? trainingHall(w, d, h, st.stone, st.roof, st.wood)
            : barn(w, d, h, st.wood, st.roof, st.metal);
        const y = groundY(x, z);
        built.group.position.set(x, y, z);
        built.group.rotation.y = rot;
        group.add(built.group);
        const cos = Math.cos(rot), sin = Math.sin(rot);
        for (const c of built.colliders) {
          colliders.push({ x: x + c.x * cos + c.z * sin, z: z - c.x * sin + c.z * cos, hw: Math.abs(c.hw * cos) + Math.abs(c.hd * sin), hd: Math.abs(c.hd * cos) + Math.abs(c.hw * sin) });
        }
        const doorWorld = new THREE.Vector3(0, 0, d / 2 + 0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot).add(new THREE.Vector3(x, y, z));
        doorPoints.push(doorWorld.clone());
        const id = spec.id + '_' + kind + (buildings.filter(b => b.kind === kind).length + 1);
        buildings.push({ id, kind, name, pos: new THREE.Vector3(x, y, z), rot, w, d, h, door: doorWorld, interior });
        anchors.set(kind + buildings.filter(b => b.kind === kind).length, { name: kind, pos: doorWorld.clone().addScaledVector(new THREE.Vector3(Math.sin(rot), 0, Math.cos(rot)), 1.2), facing: rot + Math.PI });
        addRoadSegment(doorWorld.x, 0, doorWorld.x, doorWorld.z, 3.2, false);
        return true;
      }
      return false;
    };
    addCivicBuilding('chapel', 'Capilla de la Ciudad', `capilla_${spec.id}`, 7.5, 9, 6.8);
    if (R >= 34) addCivicBuilding('barn', 'Granero Municipal', `granero_${spec.id}`, 9, 7.5, 4.8);
    if (spec.style === 'port') addCivicBuilding('warehouse', 'Almacén del Puerto', `almacen_${spec.id}`, 10, 8, 5.2);
    if (spec.style === 'camp') addCivicBuilding('training', 'Pabellón de Entrenamiento', `entrenamiento_${spec.id}`, 9, 8, 4.5);

    // Suburbios: casas de tejado a dos aguas en el borde interior.
    const suburbCount = Math.max(2, Math.min(6, Math.round(R / 15) - 2));
    let placedSuburbs = 0;
    for (let attempt = 0; attempt < suburbCount * 35 && placedSuburbs < suburbCount; attempt++) {
      const a = rng() * Math.PI * 2;
      const r = R * (0.56 + rng() * 0.22);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const w = 5.8 + rng() * 1.7, d = 5.2 + rng() * 1.5, h = 3.8 + rng() * 0.9;
      if (Math.hypot(x, z) > R - Math.max(w, d) * 0.6 - 1) continue;
      if (spec.walled && (Math.abs(x) + w / 2 > perimeter - 4 || Math.abs(z) + d / 2 > perimeter - 4)) continue;
      if (isProtected(x, z, 1.4)) continue;
      if (distanceToRoad(x, z, 0) < Math.hypot(w, d) * 0.5 + 1.1) continue;
      const rot = Math.abs(x) >= Math.abs(z)
          ? (x > 0 ? -Math.PI / 2 : Math.PI / 2)
          : (z > 0 ? Math.PI : 0);
      if (buildings.some(b => rectanglesOverlap({ x, z, w, d, rot }, { x: b.pos.x, z: b.pos.z, w: b.w, d: b.d, rot: b.rot }, 1.4))) continue;
      const built = house(w, d, h, st.wall, st.roof, { doorSide: 2, lit: true });
      const y = groundY(x, z);
      built.group.position.set(x, y, z);
      built.group.rotation.y = rot;
      group.add(built.group);
      const cos = Math.cos(rot), sin = Math.sin(rot);
      for (const c of built.colliders) {
        colliders.push({ x: x + c.x * cos + c.z * sin, z: z - c.x * sin + c.z * cos, hw: Math.abs(c.hw * cos) + Math.abs(c.hd * sin), hd: Math.abs(c.hd * cos) + Math.abs(c.hw * sin) });
      }
      const doorWorld = new THREE.Vector3(0, 0, d / 2 + 0.075).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot).add(new THREE.Vector3(x, y, z));
      doorPoints.push(doorWorld.clone());
      const index = placedSuburbs + 1;
      buildings.push({ id: spec.id + '_suburb' + index, kind: 'house', name: 'Casa del arrabal', pos: new THREE.Vector3(x, y, z), rot, w, d, h, door: doorWorld, doorMesh: built.door, visualRoot: built.group });
      anchors.set('suburb' + index, { name: 'suburb' + index, pos: doorWorld.clone().addScaledVector(new THREE.Vector3(Math.sin(rot), 0, Math.cos(rot)), 1.0), facing: rot + Math.PI });
      placedSuburbs++;
    }

    // ---------------- molinos, canal y puente
    if (spec.style !== 'port') {
      const millX = R * 0.62, millZ = -R * 0.27;
      if (!spec.walled || Math.abs(millX) + 3.5 < perimeter - 3) {
        const mill = windmill(st.stone, st.roof, st.wood);
        const millY = groundY(millX, millZ);
        mill.group.position.set(millX, millY, millZ);
        mill.group.rotation.y = -0.25;
        group.add(mill.group);
        colliders.push({ x: millX, z: millZ, hw: 3.1, hd: 3.1 });
      }

      const waterMillX = -R * 0.62, waterMillZ = -R * 0.27;
      if (!spec.walled || Math.abs(waterMillX) + 4.5 < perimeter - 3) {
        const mill = watermill(st.stone, st.roof, st.wood);
        const millY = groundY(waterMillX, waterMillZ);
        mill.group.position.set(waterMillX, millY, waterMillZ);
        group.add(mill.group);
        colliders.push({ x: waterMillX + 3.75, z: waterMillZ, hw: 0.46, hd: 1.81 });
        colliders.push({ x: waterMillX, z: waterMillZ, hw: 3.5, hd: 3.0 });
        const channelX = waterMillX + 3.75;
        const waterColor = spec.style === 'demon' ? 0x8f2635 : spec.style === 'snow' ? 0x9fddec : 0x4f9db8;
        const channel = new THREE.Mesh(
          new THREE.PlaneGeometry(3.4, 14),
          finishSurface(new THREE.MeshStandardMaterial({ color: waterColor, transparent: true, opacity: 0.78, roughness: 0.18, metalness: 0.08 }), 'water'),
        );
        channel.rotation.x = -Math.PI / 2;
        channel.position.set(channelX, millY + 0.06, waterMillZ);
        group.add(channel);
        const bridgeParts = bridge(8.4, 3.1, st.wood);
        for (const part of bridgeParts) {
          part.geo.translate(channelX, millY + 0.18, waterMillZ + 5.1);
          urban.push(part);
        }
      }
    }

    // Santuario menor de barrio.
    for (let attempt = 0; attempt < 50; attempt++) {
      const a = rng() * Math.PI * 2, r = R * (0.42 + rng() * 0.25);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (spec.walled && (Math.abs(x) > perimeter - 6 || Math.abs(z) > perimeter - 6)) continue;
      if (isProtected(x, z, 1.2)) continue;
      const smallShrine = shrine(st.stone, st.lamp);
      smallShrine.position.set(x, groundY(x, z), z);
      smallShrine.scale.setScalar(0.48);
      group.add(smallShrine);
      colliders.push({ x, z, hw: 0.9, hd: 0.9 });
      break;
    }

    // ---------------- puerto dentro del radiourbano
    if (spec.style === 'port') {
      const water = new THREE.Mesh(
        new THREE.PlaneGeometry(R * 0.66, R * 0.30),
        finishSurface(new THREE.MeshStandardMaterial({ color: 0x397f9d, transparent: true, opacity: 0.82, roughness: 0.18, metalness: 0.08 }), 'water'),
      );
      water.rotation.x = -Math.PI / 2;
      water.position.set(0, baseY - 0.28, R * 0.79);
      group.add(water);
      const dock: Part[] = [];
      const dockLen = R * 0.23;
      dock.push(box(8.5, 0.35, dockLen, 0, baseY + 0.38, R * 0.61, 0, st.wood));
      for (let i = 0; i < 7; i++) {
        const z = R * 0.5 + i / 6 * dockLen;
        for (const x of [-3.9, 3.9]) dock.push(cyl(0.18, 0.23, 2.2, 7, x, baseY - 0.5, z, 0x5b3e2c));
        dock.push(box(8.2, 0.16, 0.22, 0, baseY + 1.05, z, 0, 0x604331));
      }
      for (const x of [-3.9, 3.9]) dock.push(box(0.16, 0.16, dockLen, x, baseY + 1.05, R * 0.61, 0, 0x604331));
      const boat: Part[] = [];
      boat.push({ geo: transform(new THREE.SphereGeometry(1, 10, 6), 8.2, baseY + 0.2, R * 0.62, 0, 0, 0, 1.2, 0.42, 3.1), color: 0x7a4a32 });
      boat.push(box(4.2, 0.24, 1.7, 8.2, baseY + 0.48, R * 0.62, 0.12, st.wood));
      boat.push(cyl(0.09, 0.12, 4.6, 6, 8.2, baseY + 2.4, R * 0.62, st.wood));
      boat.push(box(1.8, 0.06, 1.1, 9.1, baseY + 3.05, R * 0.62, 0.12, 0xe8d8b8));
      group.add(mergedMesh([...dock, ...boat], surfaceMaterial()));
    }

    // Todas las calles y props menores se fusionan por material.
    if (urban.length) group.add(mergedMesh(urban, surfaceMaterial()));
    if (urbanGlow.length) {
      const glow = new THREE.Mesh(mergeParts(urbanGlow), finishSurface(new THREE.MeshStandardMaterial({ color: st.accent, emissive: st.accent, emissiveIntensity: 0.85 }), 'metal'));
      glow.castShadow = false;
      group.add(glow);
    }
    if (roadParts.length) {
      const roads = mergedMesh(roadParts, masonryMaterial(0xffffff, true));
      applyMasonryUV(roads.geometry);
      group.add(roads);
    }

    const houseBatches = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]>();
    for (const building of buildings) {
      if (building.kind !== 'house' || !building.visualRoot) continue;
      const root = building.visualRoot;
      root.updateMatrix();
      for (const child of root.children) {
        if (!(child instanceof THREE.Mesh) || !['house-shell', 'house-glass', 'house-glass-unlit'].includes(child.name)) continue;
        const key = `${Math.floor(building.pos.x / 32)}:${Math.floor(building.pos.z / 32)}:${child.name}`;
        const batch = houseBatches.get(key) ?? [];
        batch.push(child);
        houseBatches.set(key, batch);
      }
    }
    for (const batch of houseBatches.values()) {
      if (batch.length < 2) continue;
      const baked = batch.map(mesh => mesh.geometry.clone().applyMatrix4(mesh.parent!.matrix));
      const geometry = mergeGeometries(baked);
      for (const entry of baked) entry.dispose();
      if (!geometry) continue;
      const first = batch[0];
      const combined = new THREE.Mesh(geometry, first.material);
      combined.name = first.name + '-batch';
      combined.castShadow = first.castShadow;
      combined.receiveShadow = first.receiveShadow;
      group.add(combined);
      for (const mesh of batch) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        if (mesh.material !== first.material) mesh.material.dispose();
      }
    }

    const instance: TownInstance = {
      id: spec.id, name: spec.name, center: new THREE.Vector3(0, baseY, 0), radius: R,
      buildings, anchors, colliders, gates, group, lamps, guards: spec.walled ? 6 : 3, wander,
    };
    return { instance, group };
  }

  static specs(): TownSpec[] { return [CAPITAL, ...SPECS, ...ALDORIA_TOWNS]; }
  static specById(id: string) { return this.specs().find(spec => spec.id === id); }
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777719); }
  return h >>> 0;
}

function insideBuilding(buildings: TownBuilding[], x: number, z: number, pad: number): boolean {
  for (const b of buildings) {
    const dx = x - b.pos.x, dz = z - b.pos.z;
    const c = Math.cos(b.rot), s = Math.sin(b.rot);
    const lx = c * dx - s * dz;
    const lz = s * dx + c * dz;
    if (Math.abs(lx) < b.w / 2 + pad && Math.abs(lz) < b.d / 2 + pad) return true;
  }
  return false;
}

type Footprint = { x: number; z: number; w: number; d: number; rot: number };

/** Separating-axis test para cajas orientadas; evita que anexos se solapen. */
function rectanglesOverlap(a: Footprint, b: Footprint, pad = 0): boolean {
  const axes = [
    { x: Math.cos(a.rot), z: -Math.sin(a.rot) },
    { x: Math.sin(a.rot), z: Math.cos(a.rot) },
    { x: Math.cos(b.rot), z: -Math.sin(b.rot) },
    { x: Math.sin(b.rot), z: Math.cos(b.rot) },
  ];
  const dx = b.x - a.x, dz = b.z - a.z;
  for (const axis of axes) {
    const distance = Math.abs(dx * axis.x + dz * axis.z);
    const ra = a.w / 2 * Math.abs(axis.x * Math.cos(a.rot) + axis.z * -Math.sin(a.rot))
      + a.d / 2 * Math.abs(axis.x * Math.sin(a.rot) + axis.z * Math.cos(a.rot));
    const rb = b.w / 2 * Math.abs(axis.x * Math.cos(b.rot) + axis.z * -Math.sin(b.rot))
      + b.d / 2 * Math.abs(axis.x * Math.sin(b.rot) + axis.z * Math.cos(b.rot));
    if (distance >= ra + rb + pad) return false;
  }
  return true;
}

function surfaceMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: false, map: surfaceDetail(), normalMap: getDetailTexture('terrain'),
    normalScale: new THREE.Vector2(0.12, 0.12), roughness: 0.9, metalness: 0.02,
  });
}

function glowMaterial(color: number): THREE.MeshStandardMaterial {
  return finishSurface(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, roughness: 0.32 }), 'metal');
}

function transform(g: THREE.BufferGeometry, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  return g.applyMatrix4(m);
}

function gableGeometry(w: number, h: number, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(0, h);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

type Facade = { rot: number; cx: number; cz: number; width: number };

function facadeBox(target: Part[], fw: number, fh: number, fd: number, offset: number, y: number, out: number, color: number, f: Facade) {
  const tx = Math.cos(f.rot), tz = -Math.sin(f.rot);
  const nx = Math.sin(f.rot), nz = Math.cos(f.rot);
  target.push(box(fw, fh, fd, f.cx + tx * offset + nx * out, y, f.cz + tz * offset + nz * out, f.rot, color));
}

function addGableRoof(parts: Part[], w: number, d: number, h: number, roof: number, wall: number, beam: number) {
  const rh = Math.max(1.7, w * 0.42);
  const overhang = 0.55;
  const run = w / 2 + overhang;
  const slope = Math.hypot(run, rh);
  const angle = Math.atan2(rh, run);
  for (const side of [-1, 1]) {
    parts.push({ geo: transform(new THREE.BoxGeometry(slope, 0.18, d + overhang * 2), side * run / 2, h + rh / 2, 0, 0, 0, -side * angle), color: roof });
    parts.push(box(0.2, 0.24, d + overhang * 2, side * (w / 2 + overhang - 0.04), h - 0.02, 0, 0, beam));
  }
  parts.push(box(0.26, 0.22, d + overhang * 2 + 0.14, 0, h + rh + 0.01, 0, 0, roof));
  parts.push({ geo: transform(gableGeometry(w, rh, 0.16), 0, h, d / 2 - 0.08, 0, 0, 0), color: wall });
  parts.push({ geo: transform(gableGeometry(w, rh, 0.16), 0, h, -d / 2 + 0.08, 0, 0, 0), color: wall });
}

function timberShell(w: number, d: number, h: number, st: StylePalette) {
  const parts: Part[] = [];
  const glow: Part[] = [];
  parts.push(box(w + 0.35, 0.5, d + 0.35, 0, 0.25, 0, 0, st.stone));
  parts.push(box(w, h, d, 0, h / 2, 0, 0, st.wall));
  const facades: Facade[] = [
    { rot: 0, cx: 0, cz: d / 2, width: w },
    { rot: Math.PI, cx: 0, cz: -d / 2, width: w },
    { rot: Math.PI / 2, cx: w / 2, cz: 0, width: d },
    { rot: -Math.PI / 2, cx: -w / 2, cz: 0, width: d },
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box(0.2, h, 0.2, sx * (w / 2 - 0.1), h / 2, sz * (d / 2 - 0.1), 0, st.wood));
  for (const f of facades) {
    for (const y of [0.52, h * 0.52, h - 0.16]) facadeBox(parts, f.width, 0.18, 0.2, 0, y, 0.04, st.wood, f);
    const count = Math.max(2, Math.floor(f.width / 1.5));
    for (let i = 1; i < count; i++) {
      const offset = -f.width / 2 + i * f.width / count;
      if (f.rot === 0 && Math.abs(offset) < 0.9) continue;
      facadeBox(parts, 0.17, h - 0.3, 0.2, offset, h / 2, 0.04, st.wood, f);
    }
    const winW = THREE.MathUtils.clamp(f.width * 0.16, 0.72, 1.12);
    const winH = Math.min(1.3, h * 0.29);
    for (const offset of [-f.width * 0.28, f.width * 0.28]) {
      const y = h * 0.59;
      facadeBox(parts, winW + 0.18, 0.1, 0.2, offset, y + winH / 2, 0.06, st.wood, f);
      facadeBox(parts, winW + 0.18, 0.1, 0.2, offset, y - winH / 2, 0.06, st.wood, f);
      facadeBox(parts, 0.1, winH, 0.2, offset - winW / 2, y, 0.06, st.wood, f);
      facadeBox(parts, 0.1, winH, 0.2, offset + winW / 2, y, 0.06, st.wood, f);
      facadeBox(glow, winW, winH, 0.07, offset, y, 0.075, 0xffffff, f);
    }
  }
  const front = facades[0];
  facadeBox(parts, 1.42, 2.35, 0.16, 0, 1.18, 0.09, st.wood, front);
  facadeBox(parts, 0.16, 2.5, 0.24, -0.78, 1.25, 0.08, st.wood, front);
  facadeBox(parts, 0.16, 2.5, 0.24, 0.78, 1.25, 0.08, st.wood, front);
  facadeBox(parts, 1.72, 0.2, 0.25, 0, 2.46, 0.08, st.wood, front);
  facadeBox(parts, 1.7, 0.22, 0.7, 0, 0.11, 0.35, st.stone, front);
  addGableRoof(parts, w, d, h, st.roof, st.wall, st.wood);
  parts.push(box(0.58, 1.8, 0.62, w * 0.26, h + 1.2, -d * 0.2, 0, st.stone));
  return { parts, glow };
}

function addTextSign(group: THREE.Group, text: string, color: number, width: number, y: number, z: number) {
  const map = makeTextTexture(text, '#ffe8b8', 32);
  const material = finishSurface(new THREE.MeshStandardMaterial({
    map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.8,
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
  }), 'wood');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 0.25), material);
  sign.position.set(0, y, z);
  group.add(sign);
}

function buildShop(w: number, d: number, h: number, st: StylePalette, awning: number, name: string): Built {
  const shell = timberShell(w, d, h, st);
  const parts = shell.parts;
  for (let i = 0; i < 6; i++) {
    const stripe = i % 2 ? awning : 0xf1e2c4;
    parts.push({ geo: transform(new THREE.BoxGeometry(w / 6, 0.09, 1.85), -w / 2 + (i + 0.5) * w / 6, h * 0.62, d / 2 + 0.78, 0.12, 0, 0), color: stripe });
    parts.push(box(w / 6, 0.2, 0.06, -w / 2 + (i + 0.5) * w / 6, h * 0.62 - 0.16, d / 2 + 1.68, 0, stripe));
  }
  parts.push(box(w * 0.66, 0.85, 0.78, 0, 0.53, d / 2 + 1.05, 0, st.wood));
  parts.push(box(w * 0.72, 0.12, 0.9, 0, 1.0, d / 2 + 1.05, 0, 0x9a7048));
  parts.push(box(0.9, 0.55, 0.68, -w * 0.25, 1.34, d / 2 + 0.98, 0, 0x8a6244));
  parts.push(sph(0.16, w * 0.22, 1.25, d / 2 + 1.02, 0xe76043, 8));
  parts.push(sph(0.15, w * 0.34, 1.24, d / 2 + 1.02, 0xf0bd42, 8));
  parts.push(cyl(0.12, 0.15, 0.34, 7, -w * 0.34, 1.26, d / 2 + 1.04, awning));
  parts.push(box(0.12, 3.2, 0.12, -w * 0.25, h * 0.66, d / 2 + 0.42, 0, st.metal));
  parts.push(box(0.12, 3.2, 0.12, w * 0.25, h * 0.66, d / 2 + 0.42, 0, st.metal));
  const signY = Math.min(h * 0.74, 4.0);
  parts.push(box(0.055, 1.25, 0.055, -Math.min(1.5, w * 0.18), signY + 0.62, d / 2 + 0.48, 0, st.metal));
  parts.push(box(0.055, 1.25, 0.055, Math.min(1.5, w * 0.18), signY + 0.62, d / 2 + 0.48, 0, st.metal));
  const group = new THREE.Group();
  group.add(mergedMesh(parts, surfaceMaterial()));
  const glow = new THREE.Mesh(mergeParts(shell.glow), glowMaterial(0xffc46a));
  group.add(glow);
  addTextSign(group, name, awning, Math.min(3.6, w * 0.58), signY, d / 2 + 0.48);
  return { group, colliders: [{ x: 0, z: 0, hw: w / 2, hd: d / 2 + 0.15 }] };
}

function buildInn(w: number, d: number, h: number, st: StylePalette, name: string): Built {
  const shell = timberShell(w, d, h, st);
  const parts = shell.parts;
  parts.push(box(2.2, 0.18, 1.25, 0, h * 0.7, d / 2 + 0.52, 0, st.accent));
  parts.push(box(0.12, 2.7, 0.12, -w * 0.28, h * 0.65, d / 2 + 0.38, 0, st.metal));
  parts.push(box(0.12, 2.7, 0.12, w * 0.28, h * 0.65, d / 2 + 0.38, 0, st.metal));
  parts.push(box(0.18, 3.4, 0.18, w * 0.38, h * 0.55, d / 2 + 0.2, 0, st.wood));
  parts.push(box(1.25, 2.2, 0.1, w * 0.52, h * 0.52, d / 2 + 0.32, 0, st.accent));
  parts.push(box(1.0, 0.3, 0.13, w * 0.52, h * 0.61, d / 2 + 0.35, 0, 0xe8c982));
  const group = new THREE.Group();
  group.add(mergedMesh(parts, surfaceMaterial()));
  const glow = new THREE.Mesh(mergeParts(shell.glow), glowMaterial(0xffc46a));
  group.add(glow);
  addTextSign(group, name, st.accent, Math.min(3.5, w * 0.55), Math.min(h * 0.76, 4.1), d / 2 + 0.48);
  return { group, colliders: [{ x: 0, z: 0, hw: w / 2, hd: d / 2 + 0.35 }] };
}

function buildGuild(w: number, d: number, h: number, st: StylePalette, name: string): Built {
  const shell = timberShell(w, d, h, st);
  const parts = shell.parts;
  parts.push(box(w + 0.8, 0.42, d + 0.8, 0, h + 0.12, 0, 0, st.stone));
  for (const x of [-w * 0.28, w * 0.28]) {
    parts.push(box(0.12, 3.4, 0.12, x, h * 0.72, d / 2 + 0.36, 0, st.metal));
    parts.push(box(1.3, 2.25, 0.09, x, h * 0.67, d / 2 + 0.43, 0, st.accent));
    parts.push(box(1.05, 0.34, 0.12, x, h * 0.72, d / 2 + 0.46, 0, 0xe8c982));
    parts.push(box(0.22, 0.72, 0.13, x, h * 0.67, d / 2 + 0.47, 0, st.metal));
  }
  const group = new THREE.Group();
  group.add(mergedMesh(parts, surfaceMaterial()));
  const glow = new THREE.Mesh(mergeParts(shell.glow), glowMaterial(0xffc46a));
  group.add(glow);
  addTextSign(group, name, st.accent, Math.min(4.0, w * 0.62), Math.min(h * 0.78, 4.4), d / 2 + 0.5);
  return { group, colliders: [{ x: 0, z: 0, hw: w / 2 + 0.3, hd: d / 2 + 0.3 }] };
}

function buildTemple(w: number, d: number, h: number, st: StylePalette): Built {
  const parts: Part[] = [];
  const glow: Part[] = [];
  parts.push(box(w + 2.4, 0.38, d + 2.4, 0, 0.19, 0, 0, st.stone));
  parts.push(box(w + 1.4, 0.38, d + 1.4, 0, 0.57, 0, 0, st.curb));
  parts.push(box(w, h * 0.72, d, 0, 0.75 + h * 0.36, 0, 0, st.wall));
  for (let i = 0; i < 6; i++) {
    const x = -w / 2 + 1 + i * (w - 2) / 5;
    parts.push(cyl(0.34, 0.42, h * 0.62, 8, x, 0.75 + h * 0.31, d / 2 + 1.05, st.stone));
    parts.push(cyl(0.44, 0.44, 0.22, 8, x, 0.86 + h * 0.62, d / 2 + 1.05, st.curb));
  }
  parts.push(box(w + 2.2, 0.72, d + 3.6, 0, 0.75 + h * 0.68, 0.35, 0, st.stone));
  addGableRoof(parts, w + 1.2, d + 2.3, 0.75 + h * 0.68, st.roof, st.wall, st.metal);
  parts.push(cyl(0.16, 0.22, 3.1, 8, 0, h + 1.45, -d * 0.18, st.metal));
  parts.push(box(1.1, 1.1, 0.14, 0, h + 2.35, -d * 0.18, 0, st.metal));
  glow.push(box(0.75, 0.75, 0.16, 0, h + 2.35, -d * 0.18 + 0.02, 0, 0xffffff));
  for (const x of [-w * 0.28, w * 0.28]) {
    glow.push(box(0.75, 1.5, 0.08, x, h * 0.52, d / 2 + 0.06, 0, 0xffffff));
  }
  parts.push(box(1.45, 0.8, 0.95, 0, 1.15, d / 2 + 0.35, 0, st.stone));
  parts.push(box(1.1, 0.16, 0.7, 0, 1.62, d / 2 + 0.35, 0, st.metal));
  const group = new THREE.Group();
  group.add(mergedMesh(parts, surfaceMaterial()));
  const glowMesh = new THREE.Mesh(mergeParts(glow), glowMaterial(st.lamp));
  group.add(glowMesh);
  return { group, colliders: [{ x: 0, z: 0, hw: w / 2 + 1.2, hd: d / 2 + 0.15 }] };
}

function buildSmith(w: number, d: number, h: number, st: StylePalette): Built {
  const parts: Part[] = [];
  const glow: Part[] = [];
  parts.push(box(w + 0.5, 0.55, d + 0.5, 0, 0.275, 0, 0, st.stone));
  parts.push(box(w, h, d, 0, h / 2, 0, 0, st.stone));
  for (const x of [-w * 0.42, w * 0.42]) parts.push(box(0.28, h, 0.3, x, h / 2, d / 2 + 0.02, 0, st.wood));
  parts.push(box(w + 0.6, 0.3, d + 0.6, 0, h * 0.73, 0, 0, st.wood));
  addGableRoof(parts, w, d, h, st.roof, st.stone, st.wood);
  parts.push(box(2.5, 1.25, 1.5, -w * 0.18, 0.7, d / 2 + 0.45, 0, 0x3d3b3a));
  parts.push(box(1.45, 0.25, 1.05, -w * 0.18, 1.38, d / 2 + 0.55, 0, 0x282a2b));
  glow.push(box(1.25, 0.5, 0.85, -w * 0.18, 1.05, d / 2 + 0.58, 0, 0xffffff));
  // Yunque al aire libre, herramientas y cajas del Occasionally artesano.
  parts.push(box(1.2, 0.55, 0.65, w * 0.25, 0.5, d / 2 + 1.25, 0.1, st.metal));
  parts.push(box(1.55, 0.28, 0.65, w * 0.25, 0.88, d / 2 + 1.25, 0.1, st.metal));
  parts.push(cyl(0.28, 0.4, 0.45, 8, w * 0.25, 0.22, d / 2 + 1.25, st.wood));
  parts.push(box(0.85, 0.7, 0.7, -w * 0.34, 0.35, d / 2 + 1.35, 0.2, st.wood));
  parts.push(cyl(0.07, 0.09, 2.2, 6, w * 0.38, 1.1, d / 2 + 1.35, st.metal));
  const group = new THREE.Group();
  group.add(mergedMesh(parts, surfaceMaterial()));
  const glowMesh = new THREE.Mesh(mergeParts(glow), glowMaterial(0xff6a2a));
  group.add(glowMesh);
  const light = new THREE.PointLight(0xff6a2a, 2.1, 9, 2);
  light.position.set(-w * 0.18, 1.45, d / 2 + 0.7);
  group.add(light);
  return { group, colliders: [{ x: 0, z: 0, hw: w / 2, hd: d / 2 + 0.15 }] };
}

function buildCamp(w: number, d: number, h: number, st: StylePalette, name: string): Built {
  const parts: Part[] = [];
  const canvas = st.wall;
  const ridge = Math.min(h, 4.8);
  const run = w / 2 + 0.35;
  const slope = Math.hypot(run, ridge);
  const angle = Math.atan2(ridge, run);
  for (const side of [-1, 1]) {
    parts.push({ geo: transform(new THREE.BoxGeometry(slope, 0.12, d + 0.6), side * run / 2, ridge / 2, 0, 0, 0, -side * angle), color: canvas });
  }
  parts.push(box(0.12, ridge + 0.25, d + 0.7, 0, ridge / 2, 0, 0, st.wood));
  for (const x of [-w * 0.46, w * 0.46]) for (const z of [-d * 0.45, d * 0.45]) parts.push(cyl(0.065, 0.085, ridge, 6, x, ridge / 2, z, st.wood));
  parts.push(box(1.5, 2.25, 0.12, 0, 1.12, d / 2 + 0.08, 0, 0x3b3028));
  parts.push(box(2.0, 0.08, 1.4, 0, 0.04, d / 2 + 0.8, 0, st.accent));
  parts.push(box(0.85, 0.6, 0.7, -w * 0.32, 0.3, d / 2 + 0.65, 0.2, st.wood));
  parts.push(cyl(0.3, 0.36, 0.75, 7, w * 0.32, 0.38, d / 2 + 0.65, 0x795538));
  parts.push(box(0.1, 3.2, 0.1, w * 0.38, 1.6, -d * 0.25, 0, st.wood));
  parts.push(box(1.2, 0.72, 0.06, w * 0.38 + 0.55, 2.45, -d * 0.25, 0, st.accent));
  const group = new THREE.Group();
  group.add(mergedMesh(parts, surfaceMaterial()));
  addTextSign(group, name, st.accent, Math.min(3.5, w * 0.55), Math.min(ridge * 0.72, 3.6), d / 2 + 0.16);
  return { group, colliders: [{ x: 0, z: 0, hw: w / 2, hd: d / 2 }] };
}
