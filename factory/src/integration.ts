import type { AssetIntegration } from "asset-factory/runtime";

export const threeIntegration: AssetIntegration = {
  destination: "game/assets/",
  animation: "via THREE.AnimationMixer selon le mappage gameplay du jeu",
  compile: "recompile avec three_asset",
  check: "tools/check.sh passe",
  instructions: (ticketId, animNames, ptNames) => [
      `1. Lis le ticket ${ticketId} (\`lire_ticket\`), ainsi que la conception du jeu (\`docs/conception/\`), \`docs/architecture.md\` et le code du jeu concerné (\`game/src/\`).`,
      `2. **Mappage des animations et points d'attache** : pour chaque animation glTF (${animNames || "aucune"}) et chaque point d'attache (${ptNames || "aucun"}), identifie exactement quel événement, état ou commande du jeu la déclenche ou la pilote (\`THREE.AnimationMixer\`, \`LoopRepeat\`/\`LoopOnce\`/\`LoopPingPong\`/paramètre \`0..1\`).`,
      animNames
        ? `3. **Questions sur les animations** : si le déclencheur, le mappage gameplay ou le comportement d'une ou plusieurs animations (${animNames}) n'est pas tranché par la conception du jeu, appelle \`demander_humain\` (ticket \`test_humain\`) en listant clairement chaque animation concernée, ce qu'elle fait visuellement et comment la relier au jeu.`
        : `3. Si un choix de branchement dans le jeu est ambigu, appelle \`demander_humain\`.`,
      `4. **Tickets d'intégration** : complète ${ticketId} (ou passe-le en \`epic\` et crée les tickets enfants \`asset\` + \`code\`/\`integration\` dépendants) pour intégrer **le modèle 3D ET toutes les animations/points compris** (${animNames || "aucun clip"}). S'il reste des animations en attente de réponse humaine, planifie déjà l'intégration du modèle + des animations claires, et fais dépendre les autres de la réponse à \`demander_humain\`.`,
  ],
};
