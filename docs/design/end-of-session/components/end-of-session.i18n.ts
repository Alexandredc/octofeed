export const endOfSessionI18n = {
  fr: {
    kicker: (date: string, minutes: number) => `${date} · session de ${minutes} min`,
    titleLine1: "Ta veille du jour",
    titleLine2: "est bouclée.",
    subtitle: (topics: number) =>
      `${topics} sujets ont tourné autour de toi ce matin. Tu as lu l’essentiel, le reste attend dans la liste.`,
    itemsSeen: "contenus vus",
    saved: "gardés",
    reading: "de lecture",
    streak: "jours d’affilée",
    viewList: "Voir la liste",
    replay: "Revoir la session",
    illustrationLabel: "Le poulpe Octofeed entouré des sujets de la session, qui tournent en orbite",
  },
  en: {
    kicker: (date: string, minutes: number) => `${date} · ${minutes}-min session`,
    titleLine1: "Today’s tech watch",
    titleLine2: "is done.",
    subtitle: (topics: number) =>
      `${topics} topics orbited around you this morning. You read what matters; the rest is waiting in the list.`,
    itemsSeen: "items seen",
    saved: "saved",
    reading: "of reading",
    streak: "day streak",
    viewList: "View list",
    replay: "Replay session",
    illustrationLabel: "The Octofeed octopus surrounded by this session’s topics, orbiting around it",
  },
} as const;

export type EndOfSessionLocale = keyof typeof endOfSessionI18n;
