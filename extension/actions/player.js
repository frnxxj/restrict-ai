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
      this.panel = canvas.parentElement.querySelector(".antiai-warning");
      this.resize.observe(this.panel);
      this.sprite = document.createElement("canvas");
      this.sprite.width = this.sprite.height = 48;
      const paint = this.sprite.getContext("2d");
      const glow = paint.createRadialGradient(24, 24, 0, 24, 24, 24);
      glow.addColorStop(0, "#ffffffaa");
      glow.addColorStop(0.42, "#ffffff46");
      glow.addColorStop(1, "#ffffff00");
      paint.fillStyle = glow;
      paint.fillRect(0, 0, 48, 48);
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
      this.glass = {
        x: (w - this.panel.offsetWidth) / 2,
        y: (h - this.panel.offsetHeight) / 2,
      };
      if (this.width === w && this.height === h) {
        this.#restart();
        return;
      }
      this.width = w;
      this.height = h;
      const random = Math.random;
      this.#particles = Array.from(
        { length: Math.min(14000, Math.floor((w * h) / 160)) },
        () => ({
          x: random() * (w + 24) - 12,
          y: random() * (h + 24) - 12,
          phase: random() * Math.PI * 2,
          speed: 0.65 + random() * 1.7,
          size: 1.2 + random() * 2.8,
          heading: random() * Math.PI * 2,
          drift: 24 + random() * 52,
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
      if (this.#last && now - this.#last < (reduced ? 32 : 15)) return;
      // Use elapsed time so speed stays consistent across display refresh rates.
      const dt = this.#last ? Math.min(0.06, (now - this.#last) / 1000) : 0;
      const travel = dt * (reduced ? 0.38 : 1);
      const width = this.width + 24,
        height = this.height + 24;
      this.#last = now;
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);
      ctx.fillStyle = "#fff";
      const glass = this.panel.isConnected && this.glass.x < this.width / 2;
      for (const p of this.#particles) {
        const t = now * 0.001 * p.speed + p.phase;
        ctx.globalAlpha =
          p.brightness *
          (0.71 +
            (reduced ? 0.17 : 0.29) *
              Math.sin(t * (reduced ? 0.8 : 1.63) + p.phase));
        const angle =
          p.heading +
          0.78 * Math.sin(t * 0.83) +
          0.4 * Math.cos(t * 0.38 + p.phase);
        const distance = p.drift * travel;
        p.x += distance * Math.cos(angle);
        p.y += distance * Math.sin(angle);
        // Wrap beyond the visible edge so particles never pop into view.
        if (p.x < -12) p.x += width;
        if (p.x > this.width + 12) p.x -= width;
        if (p.y < -12) p.y += height;
        if (p.y > this.height + 12) p.y -= height;
        const { x, y } = p;
        if (
          glass &&
          x > this.glass.x &&
          x < this.width - this.glass.x &&
          y > this.glass.y &&
          y < this.height - this.glass.y
        ) {
          ctx.globalAlpha *= 0.48;
          const radius = p.size * 2.6;
          ctx.drawImage(
            this.sprite,
            x - radius,
            y - radius,
            radius * 2,
            radius * 2,
          );
        } else ctx.fillRect(x, y, p.size, p.size);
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

    isRevealed(el) {
      return this.#states.get(el)?.revealed === true;
    }

    #key(el) {
      return (
        el.closest("ytd-watch-flexy")?.getAttribute("video-id") ||
        el.closest("ytd-reel-video-renderer")?.getAttribute("video-id") ||
        location.pathname + location.search
      );
    }

    #silence(video, state) {
      if (!state.volumes.has(video)) state.volumes.set(video, video.volume);
      if (video.volume !== 0) video.volume = 0;
    }

    #syncVideos(el, state) {
      const videos = el.matches("video") ? [el] : el.querySelectorAll("video");
      for (const video of videos) {
        if (state.volumes.has(video)) continue;
        this.#silence(video, state);
        if (!video.paused) video.pause();
      }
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
      } else if (state && !state.revealed) this.#syncVideos(el, state);
    }

    apply(el, notice) {
      if (
        !notice &&
        !el.matches(
          "#movie_player,#player-container-outer,#player-container-inner,#player,#player-container,video",
        )
      )
        return super.apply(el);
      const host = el.matches("video") ? el.parentElement : el;
      const button = document.createElement("div");
      const reveal = document.createElement("button");
      reveal.type = "button";
      reveal.className = "antiai-open";

      button.setAttribute("data-antiai-spoiler", "");
      reveal.setAttribute("aria-label", "Reveal this video");
      const canvas = document.createElement("canvas");
      const warning = document.createElement("span");
      warning.className = "antiai-warning";
      const icon = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "svg",
      );
      icon.setAttribute("viewBox", "0 0 72 64");
      icon.setAttribute("aria-hidden", "true");
      const path = document.createElementNS(icon.namespaceURI, "path");
      path.setAttribute(
        "d",
        "M21 59H12Q1 59 7 48L29 10Q36 -1 43 10L65 48Q71 59 60 59H51 M36 28V44 M36 59V59.1",
      );
      icon.append(path);
      const title = document.createElement("strong");
      title.textContent = notice?.title ?? "This video was created using AI";
      const hint = document.createElement("span");
      hint.textContent = notice?.hint ?? "Click to reveal the video";
      if (notice) {
        button.classList.add("antiai-notice");
        button.dataset.preview = String(!notice.player);
        reveal.setAttribute(
          "aria-label",
          notice.title + ". " + notice.hint + ". Click to reveal",
        );
      }
      const close = document.createElement("button");
      close.type = "button";
      close.className = "antiai-dismiss";
      close.setAttribute(
        "aria-label",
        "Dismiss warning and keep content covered",
      );
      warning.append(icon, title, hint, close);
      button.append(canvas, reveal, warning);
      const state = {
        onReveal: notice?.onReveal,
        button,
        host,
        key: this.#key(el),
        revealed: false,
        volumes: new Map(),
      };
      this.#states.set(el, state);
      if (getComputedStyle(host).position === "static")
        host.setAttribute("data-antiai-relative", "");
      host.setAttribute("data-antiai-covered", "");
      host.append(button);
      if (notice && !notice.player)
        host.setAttribute("data-antiai-preview", "");
      if (window.ResizeObserver && window.IntersectionObserver)
        state.dust = new Dust(canvas);
      state.pause = (e) => {
        if (e.target.localName !== "video") return;
        this.#silence(e.target, state);
        if (e.type === "play") e.target.pause();
      };
      for (const type of ["play", "volumechange", "loadedmetadata"])
        el.addEventListener(type, state.pause, true);
      this.#syncVideos(el, state);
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
        if (e.target === close) {
          warning.remove();
          reveal.focus({ preventScroll: true });
          return;
        }
        if (state.revealed || state.timer) return;
        if (!window.matchMedia) {
          this.#remove(el, state);
          return;
        }
        const duration = window.matchMedia("(prefers-reduced-motion: reduce)")
          .matches
          ? 220
          : 580;
        host.setAttribute("data-antiai-revealing", "");
        button.addEventListener("transitionend", (event) => {
          if (event.target === button && event.propertyName === "opacity")
            this.#remove(el, state);
        });
        state.timer = setTimeout(() => this.#remove(el, state), duration + 100);
      });
    }

    #remove(el, state) {
      if (state.revealed) return;
      state.revealed = true;
      clearTimeout(state.timer);
      state.host.removeAttribute("data-antiai-revealing");
      state.dust?.destroy();
      state.button.remove();
      state.host.removeAttribute("data-antiai-relative");
      state.host.removeAttribute("data-antiai-covered");
      state.host.removeAttribute("data-antiai-preview");
      state.onReveal?.();
      for (const type of ["play", "volumechange", "loadedmetadata"])
        el.removeEventListener(type, state.pause, true);
    }

    restore(el) {
      const state = this.#states.get(el);
      if (!state) return super.restore(el);
      state.onReveal = null;
      if (!state.revealed) this.#remove(el, state);
      for (const [video, volume] of state.volumes) {
        if (video.volume === 0) video.volume = volume;
      }
      this.#states.delete(el);
    }
  };
})();
