# Octofeed — kit « fin de session » (piste 7) pour Claude Code

| Fichier | Rôle |
|---|---|
| `PROMPT.md` | Message à coller dans Claude Code. |
| `SPEC.md` | Spec détaillée : mise en page, responsive, animation, accessibilité, données. |
| `components/EndOfSession.tsx` | L'écran (React 19 + Tailwind v4 + shadcn/ui `Button`). |
| `components/OrbitIllustration.tsx` | L'illustration SVG animée (poulpe Dôme + sujets en orbite). |
| `components/end-of-session.css` | Les keyframes, avec arrêt si l'utilisateur réduit les mouvements. |
| `components/end-of-session.i18n.ts` | Libellés FR / EN. |
| `components/EndOfSession.example.tsx` | Exemple avec les valeurs de la maquette. |
| `mockup/EndOrbit.dc.html` | Source de la maquette (référence visuelle). |

À placer dans `docs/design/end-of-session/` du repo, à côté du kit principal.
