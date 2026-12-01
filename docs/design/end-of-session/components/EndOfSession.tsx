import * as React from "react";
import { Button } from "@/components/ui/button";
import { OrbitIllustration, type OrbitTopic } from "./OrbitIllustration";
import { endOfSessionI18n, type EndOfSessionLocale } from "./end-of-session.i18n";
import "./end-of-session.css";

export interface EndOfSessionProps {
  locale: EndOfSessionLocale;
  /** Date déjà formatée dans la locale, ex. « Lundi 1er décembre ». */
  dateLabel: string;
  sessionMinutes: 15 | 30 | 60;
  itemsSeen: number;
  saved: number;
  readingMinutes: number;
  streakDays: number;
  topics: OrbitTopic[];
  onViewList: () => void;
  onReplay: () => void;
}

function Stat({ value, label, unit, accent }: { value: number; label: string; unit?: string; accent?: boolean }) {
  return (
    <div>
      <strong className={`block text-4xl font-semibold leading-tight tracking-[-0.03em] tabular-nums ${accent ? "text-primary" : ""}`}>
        {value}
        {unit ? <span className="text-lg font-medium text-muted-foreground"> {unit}</span> : null}
      </strong>
      <span className="text-[13px] text-muted-foreground">{label}</span>
    </div>
  );
}

/**
 * Écran de fin de session — piste 7 « écran partagé, orbite des sujets ».
 * Desktop : panneau illustré bleu nuit à gauche (720 px), texte à droite.
 * Mobile/tablette portrait : l'illustration passe au-dessus (hauteur 360 px).
 */
export function EndOfSession(props: EndOfSessionProps) {
  const t = endOfSessionI18n[props.locale];

  return (
    <main className="flex min-h-[calc(100dvh-58px)] flex-col bg-background lg:flex-row">
      <div className="flex h-[360px] items-center justify-center overflow-hidden bg-[#0B1F4D] lg:h-auto lg:w-[720px] lg:shrink-0">
        <OrbitIllustration topics={props.topics} label={t.illustrationLabel} className="h-full w-full max-w-[720px]" />
      </div>

      <section className="of-fadeup flex flex-1 flex-col justify-center gap-6 px-6 py-10 sm:px-12 lg:px-24">
        <span className="text-[13px] font-semibold uppercase tracking-[0.08em] text-primary">
          {t.kicker(props.dateLabel, props.sessionMinutes)}
        </span>

        <h1 className="m-0 text-4xl font-bold leading-[1.02] tracking-[-0.045em] sm:text-5xl lg:text-[52px]">
          {t.titleLine1}
          <br />
          {t.titleLine2}
        </h1>

        <p className="m-0 max-w-[460px] text-lg leading-relaxed text-muted-foreground">{t.subtitle(props.topics.length)}</p>

        <div className="flex flex-wrap gap-8 border-y border-border py-5">
          <Stat value={props.itemsSeen} label={t.itemsSeen} />
          <Stat value={props.saved} label={t.saved} />
          <Stat value={props.readingMinutes} unit="min" label={t.reading} />
          <Stat value={props.streakDays} label={t.streak} accent />
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Button size="lg" onClick={props.onViewList} autoFocus>
            {t.viewList}
          </Button>
          <Button size="lg" variant="outline" onClick={props.onReplay}>
            {t.replay}
          </Button>
        </div>
      </section>
    </main>
  );
}
