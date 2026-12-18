import { req, ApiError, isMissingRoute } from "./client.js";
import { toast } from "./ui.js";

async function playGame(ev, { api }) {
  const btn = ev.currentTarget;
  btn.disabled = true;
  // Onglet ouvert dans le geste utilisateur (pas de blocage popup), puis navigué vers le jeu dès que son serveur répond.
  const onglet = window.open("", "_blank");
  try {
    const r = await api.playGame();
    if (onglet) onglet.location = r.url;
    toast(r.deja ? `Le jeu tourne déjà — onglet ouvert sur ${r.url}` : `Jeu lancé — onglet ouvert sur ${r.url}`, "ok");
  } catch (e) {
    onglet?.close();
    toast(`Lancement du jeu impossible : ${e.message}`, "error");
  } finally {
    setTimeout(() => (btn.disabled = false), 3000);
  }
}

export default {
  buttons: [{ id: "play-btn", label: "Jouer", title: "Jouer dans un nouvel onglet", icon: "play", onClick: playGame }],
  roles: { relecteur: { label: "Relecteur", desc: "Relit chaque run : périmètre, API Three.js, tests, captures, performance.", now: false } },
  settings: { ticketConstraint: "- Three.js r187, JavaScript ES2023 + JSDoc typé.", projectDir: "~/DEV/jeux-treejs" },
  api: {
    /** Lance le jeu (tools/jouer.sh). Repli sur le relais :4801 si la factory en cours n'a pas encore la route. */
    playGame: async () => {
      try {
        return await req("POST", "/api/game/play");
      } catch (e) {
        if (!isMissingRoute(e)) throw e;
        try {
          return await req("POST", "http://127.0.0.1:4801/play");
        } catch (e2) {
          // Ni la route (usine pas encore redémarrée) ni le relais : dire quoi faire plutôt que « Serveur injoignable ».
          if (e2 instanceof ApiError && !e2.status) throw new ApiError("Redémarre la factory pour lancer le jeu depuis l'interface (ou lance tools/jouer.sh)");
          throw e2;
        }
      }
    },
  },
};
