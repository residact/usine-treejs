export * from "meta-factory/conception";
export const SECTIONS = [
  { id: "pitch", titre: "Pitch et intention", aide: "Le jeu en 3 phrases, le joueur visé, l'émotion recherchée, ce qui le rend unique, les références." },
  { id: "gameplay", titre: "Gameplay", aide: "Boucle de jeu (30 s, 5 min, 1 h), contrôles exacts (touches, souris, manette), caméra, règles, progression, victoire et défaite, difficulté." },
  { id: "monde", titre: "Monde et décor", aide: "Lieux, échelle en mètres, géographie, ambiance, cycle jour/nuit, météo, ce que le joueur voit en premier." },
  { id: "personnages", titre: "Personnages, ennemis, objets", aide: "Joueur, ennemis, PNJ, objets : rôle, capacités chiffrées, comportement (IA), apparence." },
  { id: "direction_artistique", titre: "Direction artistique", aide: "Style (low-poly, réaliste, stylisé…), palette, éclairage, effets, références visuelles fournies." },
  { id: "assets", titre: "Assets", aide: "Liste complète : modèles 3D, textures/matériaux, effets, sons, musiques, interface, polices. Pour chacun : source (fourni par l'humain, généré par l'usine, procédural)." },
  { id: "interface", titre: "Interface", aide: "ATH (informations, position), menus, écrans (titre, pause, fin), messages au joueur." },
  { id: "audio", titre: "Audio", aide: "Effets sonores, musiques, ambiances : quand, quel style, généré ou fourni." },
  { id: "technique", titre: "Choix techniques", aide: "3D/2D, échelle en mètres, physique (Rapier ou simulation maison), rendu Three.js (lumières, ombres, post-process), IA, effets (particules), performances visées, navigateur cible." },
  { id: "perimetre", titre: "Périmètre et risques", aide: "Ce qui est dans la première version (MVP), ce qui est exclu, les risques et comment les réduire." },
] as const;
export type SectionId = (typeof SECTIONS)[number]["id"];

