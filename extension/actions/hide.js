"use strict";
globalThis.AntiAI.HideAction = class HideAction {
  #marker = "data-antiai-overview";

  #pause(event) {
    if (event.target.localName === "video") event.target.pause();
  }

  apply(element) {
    element.addEventListener("play", this.#pause, true);
    const videos = element.matches("video")
      ? [element]
      : element.querySelectorAll("video");
    for (const video of videos) if (!video.paused) video.pause();
    element.setAttribute(this.#marker, "hidden");
  }

  restore(element) {
    element.removeEventListener("play", this.#pause, true);
    element.removeAttribute(this.#marker);
  }
};
