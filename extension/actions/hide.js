"use strict";
globalThis.AntiAI.HideAction = class HideAction {
  #marker = "data-antiai-overview";

  apply(element) {
    element.setAttribute(this.#marker, "hidden");
  }

  restore(element) {
    element.removeAttribute(this.#marker);
  }
};
