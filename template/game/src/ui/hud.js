// Interface : surimpression DOM au-dessus du canvas, capturée avec le rendu par tools/screens.sh.
// Minimal : un compteur d'images. Le HUD du jeu remplace ce module (mêmes principes : DOM/CSS, pointer-events none).

export class Hud {
  /** @param {HTMLElement} root conteneur (div#hud de index.html) */
  constructor(root) {
    this.el = document.createElement("div");
    this.el.style.cssText = "position:absolute;left:12px;top:12px;font-size:14px;";
    root.appendChild(this.el);
  }

  /** @param {{ frame: number }} state */
  update(state) {
    this.el.textContent = `image ${state.frame}`;
  }

  dispose() {
    this.el.remove();
  }
}
