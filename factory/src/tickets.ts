export * from "meta-factory/tickets";
import { TicketStore as Store } from "meta-factory/tickets";
import type { Manifest } from "./manifest.ts";

export const TEMPLATE = `## Contexte
<2 à 4 phrases : rôle du module dans le jeu, jalon.>

## Contrats
<Fichiers de contrat à lire, signatures exactes à respecter ou à créer, clés Cfg.>

## Comportement attendu
1. <… avec exemples chiffrés>

## Contraintes
- JavaScript ES2023 + JSDoc typé, aucune valeur magique (tout vient de Cfg), 300 lignes max par fichier.

## Critères d'acceptation
- [ ] tools/check.sh passe
- [ ] <comportement observable>

## Tests attendus
- <cas de test node --test>

## Pièces jointes
- <docs/specs/…, images de référence>
`;

export class TicketStore extends Store {
  constructor(m: Manifest) { super(m, TEMPLATE); }
}
