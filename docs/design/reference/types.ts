// Octofeed — modèle de domaine proposé (à adapter au schéma Drizzle).

export type Locale = "fr" | "en";
export type SourceType = "rss" | "x" | "newsletter";
export type CategoryId = "ia" | "cloud" | "data" | "secu" | "tooling" | "front" | "orga";
export type SessionMinutes = 15 | 30 | 60;
export type RankerId = "jev" | "rules" | "llm" | "recent";
export type SyncStatus = "ok" | "slow" | "error" | "off";
export type SourceWeight = "boost" | "normal" | "reduce"; // boost = +10 pts max, reduce = -10 pts max
export type ItemAction = "summary_enough" | "read_full" | "saved" | "skipped";

export interface Source {
  id: string;
  type: SourceType;
  name: string;
  url: string;                 // flux, liste X, ou adresse de réception newsletter
  active: boolean;
  syncEveryMinutes: number;    // 15, 60, 360…
  weight: SourceWeight;
  status: SyncStatus;
  lastSyncAt: string | null;
  lastError?: { code: string; message: string; since: string };
  includeKeywords: string[];
  excludeKeywords: string[];
  fetchFullText: boolean;
  alwaysInBrief: boolean;
  ignoreRepostsAndReplies?: boolean;  // X uniquement
  forcedCategory?: CategoryId;        // sinon : catégorie déduite par l'IA, contenu par contenu
}

export interface ScoreBreakdown {
  relevance: number;   // /40 — pertinence pour le profil
  novelty: number;     // /25 — nouveauté vs déjà lu
  signal: number;      // /20 — partages, débats
  density: number;     // /15 — densité du contenu
}

export interface XPost { handle: string; displayName: string; text: string; role: "author" | "reply" }

export interface Item {
  id: string;
  sourceId: string;
  kind: "article" | "x";
  url: string;
  publishedAt: string;
  readingMinutes: number;
  title: string;                       // pour X : 1re phrase du post ou titre généré
  category: CategoryId;                // déduite par l'IA
  categoryConfidence: number;          // 0–1
  summary: { tldr: string; keyPoints: string[]; whyForYou: string; locale: Locale };
  thread?: { post: string; replies: XPost[]; conversationSummary: string };
  score: number;                       // 0–100 = somme de breakdown
  breakdown: ScoreBreakdown;
  action?: ItemAction;
  actedAt?: string;
}

export interface SessionPlan {
  id: string;
  date: string;
  minutes: SessionMinutes;
  ranker: RankerId;
  itemIds: string[];                   // ordonnés, somme des readingMinutes <= minutes
  reasons: Record<string, string>;     // "Pourquoi en #n" par contenu
  deferredCount: number;
}

/** Contrat commun à Jev, aux règles fixes, au LLM et au tri chronologique. */
export interface Ranker {
  id: RankerId;
  plan(input: { items: Item[]; minutes: SessionMinutes; profile: UserProfile; locale: Locale }): Promise<SessionPlan>;
}

export interface UserProfile {
  context: string;                                  // texte libre de l'onboarding
  topics: { label: string; level: "followed" | "priority" }[];
  defaultMinutes: SessionMinutes;
  briefTime: string;                                // "07:00"
  days: ("mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun")[];
  uiLocale: Locale;
  summaryLocale: Locale | "same" | "original";
  ranker: RankerId;
  rankerFallbackToRules: boolean;
  ai: { provider: "claude-code" | "codex"; fastModel: string; briefModel: string };
  x: { mode: "rsshub" | "api" | "none"; rsshubUrl?: string; lists: string[] };
}

export interface MockItem {
  id: string; kind: "rss" | "x"; src: string; cat: CategoryId; min: number; age: string;
  b: [number, number, number, number]; title: string; tldr: string; why: string; points: string[];
}
