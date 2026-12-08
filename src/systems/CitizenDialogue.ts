import type { NpcDef } from '../data/types';

export type CitizenTopic = 'day' | 'rumor';

const DAY_BARKS = [
  'Hoy hay bastante movimiento; me alegra ver viajeros por las calles.',
  'El trabajo no espera, aunque siempre encuentro un momento para charlar.',
  'Parece un día tranquilo. Ojalá dure hasta que cierre el mercado.',
] as const;

const RUMORS = [
  'Dicen que una cuadrilla volvió de las afueras con equipo cubierto de polvo rojo.',
  'Un carretero asegura que vio luces extrañas cerca de las ruinas, después del anochecer.',
  'La gente del mercado habla de una ruta nueva; los guardias todavía no la recomiendan.',
  'Alguien encontró huellas enormes junto al camino. Nadie se pone de acuerdo sobre la criatura.',
  'Los aventureros preguntan por una veta brillante en las montañas. Seguro que no es un viaje corto.',
] as const;

function stableIndex(seed: string, length: number) {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  return (hash >>> 0) % length;
}

export function citizenGreeting(role: NpcDef['role'], name: string, town: string) {
  if (role === 'guard') return `Soy ${name}, de la guardia de ${town}. Mantén el camino despejado y podrás seguir con tranquilidad.`;
  if (role === 'adventurer') return `Soy ${name}, aventurero de ${town}. El gremio siempre necesita gente preparada para los caminos.`;
  if (role === 'merchant') return `Soy ${name}. Ayudo a que el mercado de ${town} siga abastecido; los puestos abren temprano.`;
  return `Soy ${name}, vivo en ${town}. Siempre se agradece una conversación entre tanto trabajo.`;
}

export function citizenResponse(topic: CitizenTopic, role: NpcDef['role'], town: string, day: number) {
  if (topic === 'rumor') {
    const rumor = RUMORS[stableIndex(`${town}:${Math.floor(day)}`, RUMORS.length)];
    if (role === 'guard') return `No lo tomes como informe oficial. ${rumor}`;
    if (role === 'adventurer') return `Escuché esto en el tablón del gremio: ${rumor}`;
    return `Entre vecinos se comenta que ${rumor.charAt(0).toLowerCase()}${rumor.slice(1)}`;
  }
  const dayLine = DAY_BARKS[stableIndex(`${town}:${Math.floor(day)}:${role}`, DAY_BARKS.length)];
  if (role === 'guard') return `Mi turno termina al anochecer. ${dayLine}`;
  if (role === 'adventurer') return `Estoy descansando antes de aceptar otro contrato. ${dayLine}`;
  if (role === 'merchant') return `Estoy ayudando a descargar mercancía para los puestos. ${dayLine}`;
  return dayLine;
}
