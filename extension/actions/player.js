"use strict";

(() => {
  class Dust {
    #frame = 0;
    #particles = [];
    #last = 0;
    #visible = true;
    #motion = window.matchMedia("(prefers-reduced-motion: reduce)");

    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.resize = new ResizeObserver(() => this.#reset());
      this.resize.observe(canvas);
      this.visibility = new IntersectionObserver(([entry]) => {
        this.#visible = entry.isIntersecting;
        this.#restart();
      });
      this.visibility.observe(canvas);
      this.#motion.addEventListener("change", this.#restart);
      document.addEventListener("visibilitychange", this.#restart);
      this.#reset();
    }

    #reset() {
      const w = this.canvas.clientWidth,
        h = this.canvas.clientHeight;
      const scale = Math.min(
        2,
        window.devicePixelRatio || 1,
        Math.sqrt(2400000 / (w * h || 1)),
      );
      this.canvas.width = Math.round(w * scale);
      this.canvas.height = Math.round(h * scale);
      this.ctx.setTransform(scale, 0, 0, scale, 0, 0);
      this.width = w;
      this.height = h;
      const random = Math.random;
      this.#particles = Array.from(
        { length: Math.min(14000, Math.floor((w * h) / 27)) },
        () => ({
          x: random() * (w + 24) - 12,
          y: random() * (h + 24) - 12,
          phase: random() * Math.PI * 2,
          speed: 0.65 + random() * 1.7,
          size: 0.65 + random() * 1.1,
          radius: 2 + random() * 9,
          brightness: 0.53 + random() * 0.47,
        }),
      );
      this.#restart();
    }

    #restart = () => {
      cancelAnimationFrame(this.#frame);
      if (!this.#visible || document.hidden || !this.width || !this.height)
        return;
      this.#last = 0;
      this.#draw(performance.now());
    };

    #draw = (now) => {
      const reduced = this.#motion.matches;
      this.#frame = requestAnimationFrame(this.#draw);
      if (this.#last && now - this.#last < (reduced ? 80 : 33)) return;
      this.#last = now;
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);
      ctx.fillStyle = "#fff";
      for (const p of this.#particles) {
        const t = now * 0.001 * p.speed + p.phase;
        ctx.globalAlpha =
          p.brightness *
          (0.71 +
            (reduced ? 0.17 : 0.29) *
              Math.sin(t * (reduced ? 0.8 : 1.63) + p.phase));
        ctx.fillRect(
          reduced ? p.x : p.x + Math.sin(t) * p.radius,
          reduced ? p.y : p.y + Math.cos(t * 0.77 + p.phase) * p.radius,
          p.size,
          p.size,
        );
      }
    };

    destroy() {
      cancelAnimationFrame(this.#frame);
      this.resize.disconnect();
      this.visibility.disconnect();
      this.#motion.removeEventListener("change", this.#restart);
      document.removeEventListener("visibilitychange", this.#restart);
    }
  }

  globalThis.AntiAI.PlayerAction = class PlayerAction extends (
    globalThis.AntiAI.HideAction
  ) {
    #states = new Map();
    get revealedCount() {
      let count = 0;
      for (const state of this.#states.values()) if (state.revealed) count++;
      return count;
    }

    #key(el) {
      return (
        el.closest("ytd-watch-flexy")?.getAttribute("video-id") ||
        el.closest("ytd-reel-video-renderer")?.getAttribute("video-id") ||
        location.pathname + location.search
      );
    }

    update(el) {
      const state = this.#states.get(el);
      if (
        state &&
        (state.key !== this.#key(el) ||
          (!state.revealed && !state.button.isConnected))
      ) {
        this.restore(el);
        this.apply(el);
      }
    }

    apply(el) {
      if (
        !el.matches(
          "#movie_player,#player-container-outer,#player-container-inner,#player,#player-container,video",
        )
      )
        return super.apply(el);
      const host = el.matches("video") ? el.parentElement : el;
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("data-antiai-spoiler", "");
      button.setAttribute("aria-label", "Показать видео с пометкой ИИ");
      const canvas = document.createElement("canvas");
      button.append(canvas);
      const state = { button, host, key: this.#key(el), revealed: false };
      this.#states.set(el, state);
      if (getComputedStyle(host).position === "static")
        host.setAttribute("data-antiai-relative", "");
      host.setAttribute("data-antiai-covered", "");
      host.append(button);
      if (window.ResizeObserver && window.IntersectionObserver)
        state.dust = new Dust(canvas);
      state.pause = (e) => {
        if (e.target.localName === "video") e.target.pause();
      };
      el.addEventListener("play", state.pause, true);
      for (const video of el.matches("video")
        ? [el]
        : el.querySelectorAll("video"))
        if (!video.paused) video.pause();
      for (const type of [
        "pointerdown",
        "mousedown",
        "mouseup",
        "pointerup",
        "keydown",
        "keyup",
      ])
        button.addEventListener(type, (e) => e.stopPropagation());
      button.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        state.revealed = true;
        this.#remove(el, state);
      });
    }

    #remove(el, state) {
      state.dust?.destroy();
      state.button.remove();
      state.host.removeAttribute("data-antiai-relative");
      state.host.removeAttribute("data-antiai-covered");
      el.removeEventListener("play", state.pause, true);
    }

    restore(el) {
      const state = this.#states.get(el);
      if (!state) return super.restore(el);
      if (!state.revealed) this.#remove(el, state);
      this.#states.delete(el);
    }
  };
})();
