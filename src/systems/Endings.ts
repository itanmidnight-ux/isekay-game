export type EndingId = 'realm_pact' | 'free_roads' | 'shadow_crown';

export interface EndingOption {
  id: EndingId;
  title: string;
  epilogue: string;
  available: boolean;
  requirement?: string;
}

/** Campaign missions are optional; defeating the Demon Lord independently is enough. */
export function canResolveEnding(demonLordDefeated: boolean, finalQuestCompleted: boolean, finalQuestReady: boolean) {
  return demonLordDefeated || finalQuestCompleted || finalQuestReady;
}

export function endingOptions(allyReputation: number, livingCompanions: number): EndingOption[] {
  return [
    {
      id: 'realm_pact',
      title: 'Fundar el Pacto de los Reinos',
      epilogue: 'La corona convoca un consejo permanente. Humanos, elfos, enanos y bestias comparten la defensa y reconstruyen las rutas.',
      available: allyReputation >= 240,
      requirement: 'Reúne 240 puntos de reputación entre aventureros, guardia, magos y comerciantes.',
    },
    {
      id: 'free_roads',
      title: 'Partir con tus compañeros',
      epilogue: 'Renuncias a los títulos y recorres el mundo con tus aliados. La paz queda en manos de quienes aprendieron a cooperar.',
      available: livingCompanions > 0,
      requirement: 'Forma un grupo con al menos un compañero antes de volver al rey.',
    },
    {
      id: 'shadow_crown',
      title: 'Tomar la Corona de las Sombras',
      epilogue: 'Reclamas el trono demoníaco. La guerra termina, pero el nuevo orden dependerá de cómo gobiernes.',
      available: true,
    },
  ];
}

export function endingNpcReaction(ending: EndingId, role: string, race: string): string {
  if (ending === 'realm_pact') {
    return role === 'king'
      ? 'El Pacto de los Reinos sigue en pie. La próxima generación debe conservarlo.'
      : 'Las banderas aliadas patrullan juntas. La paz ahora depende de mantener esa confianza.';
  }
  if (ending === 'free_roads') {
    return role === 'companion'
      ? 'Aún recuerdo el camino que elegimos. Mientras viajemos juntos, el mundo seguirá abierto.'
      : 'El héroe dejó los títulos y partió con su grupo. Las rutas vuelven a pertenecer a todos.';
  }
  return race === 'demonio'
    ? 'La Corona de las Sombras reconoce a su nuevo soberano. Los clanes esperan tu mandato.'
    : 'La Corona de las Sombras cambió de dueño. La guerra acabó, pero el futuro aún inquieta a todos.';
}
