export interface CaravanRoute {
  id: string;
  driver: string;
  model: string;
  towns: [string, string];
  cargo: string;
  stops: [number, number][];
}

export const CARAVAN_ROUTES: CaravanRoute[] = [
  {
    id: 'cobre', driver: 'Maela del Camino', model: 'puente_cobre_aldeano_2',
    towns: ['Aldoria', 'Puente de Cobre'], cargo: 'pan, manzanas y herramientas de forja',
    stops: [[86, 18], [124, 20], [190, -39], [259, -74], [314, -75]],
  },
  {
    id: 'vega', driver: 'Nicolás de la Vega', model: 'molinos_vega_aldeano_2',
    towns: ['Aldoria', 'Molinos de la Vega'], cargo: 'trigo, hogazas y fruta fresca',
    stops: [[0, 85], [54, 110], [118, 183], [182, 250], [205, 281]],
  },
];
