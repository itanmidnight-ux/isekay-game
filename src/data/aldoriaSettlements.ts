type Settlement = {
  id: string;
  name: string;
  pos: [number, number];
  radius: number;
  trade: string;
  city?: true;
};

export const ALDORIA_SETTLEMENTS: Settlement[] = [
  { id: 'muralla_roble', name: 'Muralla del Roble', pos: [-280, 24], radius: 65, trade: 'cantería', city: true },
  { id: 'vega_alta', name: 'Vega Alta', pos: [20, 355], radius: 61, trade: 'cereales', city: true },
  { id: 'brezo_norte', name: 'Brezo del Norte', pos: [225, -420], radius: 25, trade: 'hierbas' },
  { id: 'acequia', name: 'La Acequia', pos: [405, 175], radius: 27, trade: 'hortalizas' },
  { id: 'canto_blanco', name: 'Canto Blanco', pos: [-225, 430], radius: 29, trade: 'cantería' },
  { id: 'pinar_bajo', name: 'Pinar Bajo', pos: [-405, 260], radius: 25, trade: 'madera' },
  { id: 'eras_viejas', name: 'Eras Viejas', pos: [45, -250], radius: 27, trade: 'cereales' },
  { id: 'senda_corta', name: 'Senda Corta', pos: [-225, -420], radius: 25, trade: 'pieles' },
  { id: 'vado_fresno', name: 'Vado del Fresno', pos: [-225, -165], radius: 29, trade: 'pesca' },
  { id: 'mielar', name: 'El Mielar', pos: [-315, 345], radius: 26, trade: 'hortalizas' },
  { id: 'cuesta_gris', name: 'Cuesta Gris', pos: [135, -335], radius: 27, trade: 'cantería' },
  { id: 'tres_encinas', name: 'Tres Encinas', pos: [315, -335], radius: 28, trade: 'madera' },
  { id: 'venta_este', name: 'Venta del Este', pos: [315, 90], radius: 27, trade: 'cereales' },
  { id: 'olmos', name: 'Los Olmos', pos: [225, 5], radius: 25, trade: 'hierbas' },
  { id: 'aguja_roja', name: 'Aguja Roja', pos: [-405, -80], radius: 27, trade: 'cantería' },
  { id: 'valle_manzanos', name: 'Valle de los Manzanos', pos: [-135, 345], radius: 29, trade: 'hortalizas' },
  { id: 'carrizal', name: 'El Carrizal', pos: [315, 260], radius: 26, trade: 'pesca' },
  { id: 'loma_telar', name: 'Loma del Telar', pos: [225, 430], radius: 28, trade: 'telas' },
  { id: 'posta_norte', name: 'Posta del Norte', pos: [45, -490], radius: 27, trade: 'pieles' },
];
