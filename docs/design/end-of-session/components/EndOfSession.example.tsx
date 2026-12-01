import { EndOfSession } from "./EndOfSession";

// Exemple avec les valeurs de la maquette. Dans l'app, brancher sur le SessionPlan terminé.
export function EndOfSessionExample() {
  return (
    <EndOfSession
      locale="fr"
      dateLabel="Lundi 1er décembre"
      sessionMinutes={30}
      itemsSeen={6}
      saved={2}
      readingMinutes={28}
      streakDays={12}
      topics={[
        { label: "Sécurité", color: "var(--cat-security)" },
        { label: "IA & agents", color: "var(--cat-ai)" },
        { label: "Postgres", color: "var(--cat-data)" },
        { label: "Cloud Run", color: "var(--cat-cloud)" },
        { label: "Workflows", color: "var(--cat-team)" },
        { label: "X · thread", color: "#94A3B8" },
      ]}
      onViewList={() => {}}
      onReplay={() => {}}
    />
  );
}
