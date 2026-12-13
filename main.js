// Draws the red string between the subject card and each clue, opens a case file
// when a link points at it, and keeps the footer year current.
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const board = document.querySelector(".board");
  const frame = board && board.querySelector(".board-frame");
  const svg = board && board.querySelector(".strings");
  const subject = board && board.querySelector(".subject");
  const clues = board ? [...board.querySelectorAll(".clue")] : [];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let firstDraw = true;

  // Points a string may be pinned to: the four corners and four edge midpoints, kept inside the card.
  function anchorPoints(r) {
    const i = 12;
    const cx = (r.left + r.right) / 2;
    const cy = (r.top + r.bottom) / 2;
    return [
      [r.left + i, r.top + i], [r.right - i, r.top + i],
      [r.left + i, r.bottom - i], [r.right - i, r.bottom - i],
      [cx, r.top + 10], [cx, r.bottom - 10],
      [r.left + 10, cy], [r.right - 10, cy],
    ];
  }

  function centre(r) {
    return [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
  }

  function nearest(r, target) {
    let best = null;
    let bestD = Infinity;
    for (const p of anchorPoints(r)) {
      const d = Math.hypot(p[0] - target[0], p[1] - target[1]);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function el(name, attrs) {
    const node = document.createElementNS(NS, name);
    for (const k in attrs) node.setAttribute(k, attrs[k]);
    return node;
  }

  function draw() {
    if (!frame) return;
    const f = frame.getBoundingClientRect();
    const cs = getComputedStyle(frame);
    const ox = f.left + parseFloat(cs.borderLeftWidth);
    const oy = f.top + parseFloat(cs.borderTopWidth);
    const rel = (r) => ({ left: r.left - ox, right: r.right - ox, top: r.top - oy, bottom: r.bottom - oy });

    svg.setAttribute("viewBox", `0 0 ${frame.clientWidth} ${frame.clientHeight}`);
    svg.replaceChildren();

    const defs = el("defs", {});
    const grad = el("radialGradient", { id: "pinhead", cx: "35%", cy: "30%", r: "70%" });
    grad.append(
      el("stop", { offset: "0", "stop-color": "#ff9d93" }),
      el("stop", { offset: ".35", "stop-color": "#c8302a" }),
      el("stop", { offset: "1", "stop-color": "#7a1410" }),
    );
    defs.append(grad);
    svg.append(defs);

    const s = rel(subject.getBoundingClientRect());
    const rects = clues.map((clue) => rel(clue.getBoundingClientRect()));
    const pins = new Map();
    const paths = [];

    // Wide layout: every clue hangs from the subject card.
    // Stacked layout (subject on top): each clue hangs from the card just above it,
    // so no string crosses a card's text.
    const stacked = rects.every((r) => r.top >= s.bottom - 2);
    const parentOf = (c) => {
      if (!stacked) return s;
      let best = s;
      for (const r of rects) {
        const above = r.bottom <= c.top + 4;
        const overlaps = Math.min(r.right, c.right) - Math.max(r.left, c.left) > 20;
        if (above && overlaps && r.bottom > best.bottom) best = r;
      }
      return best;
    };

    clues.forEach((clue, i) => {
      const c = rects[i];
      const p = parentOf(c);
      const a = nearest(p, centre(c));
      const b = nearest(c, centre(p));
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const sag = Math.min(46, len * 0.16);
      const mx = (a[0] + b[0]) / 2;
      const my = (a[1] + b[1]) / 2 + sag;
      const path = el("path", { d: `M${a[0]},${a[1]} Q${mx},${my} ${b[0]},${b[1]}`, "data-clue": i });
      svg.append(path);
      paths.push(path);
      for (const p of [a, b]) pins.set(`${Math.round(p[0])},${Math.round(p[1])}`, p);
    });

    const pinNodes = [];
    for (const p of pins.values()) {
      const g = el("g", { class: "pinhead" });
      g.append(
        el("ellipse", { cx: p[0] + 2, cy: p[1] + 4, rx: 8, ry: 6, fill: "rgba(30,10,0,.35)" }),
        el("circle", { cx: p[0], cy: p[1], r: 8.5, fill: "url(#pinhead)" }),
      );
      svg.append(g);
      pinNodes.push(g);
    }

    if (firstDraw && !reduceMotion.matches) {
      paths.forEach((path, i) => {
        const L = path.getTotalLength();
        path.style.strokeDasharray = L;
        path.style.strokeDashoffset = L;
        path.getBoundingClientRect();
        path.style.transition = `stroke-dashoffset .75s ease-out ${0.25 + i * 0.14}s`;
        path.style.strokeDashoffset = "0";
        path.addEventListener("transitionend", () => {
          path.style.strokeDasharray = "";
          path.style.transition = "";
        }, { once: true });
      });
      pinNodes.forEach((g) => {
        g.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }],
          { duration: 250, delay: 150, fill: "backwards" });
      });
    }
    firstDraw = false;
    board.classList.add("strung");
  }

  if (frame && svg && subject) {
    clues.forEach((clue, i) => {
      const heat = (on) => {
        const p = svg.querySelector(`path[data-clue="${i}"]`);
        if (p) p.classList.toggle("hot", on);
      };
      clue.addEventListener("mouseenter", () => heat(true));
      clue.addEventListener("mouseleave", () => heat(false));
      clue.addEventListener("focus", () => heat(true));
      clue.addEventListener("blur", () => heat(false));
    });

    const start = () => {
      draw();
      let queued = false;
      new ResizeObserver(() => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; draw(); });
      }).observe(frame);
    };
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(start);
  }

  // Open a case file when a link (or the address bar) points at it.
  function openCase(id) {
    const target = id && document.getElementById(id);
    if (target && target.tagName === "DETAILS") target.open = true;
  }
  document.addEventListener("click", (e) => {
    const link = e.target.closest('a[href^="#case-"]');
    if (link) openCase(link.getAttribute("href").slice(1));
  });
  window.addEventListener("hashchange", () => openCase(location.hash.slice(1)));
  openCase(location.hash.slice(1));

  const year = document.getElementById("year");
  if (year) {
    const y = new Date().getFullYear();
    year.textContent = document.documentElement.lang === "th" ? y + 543 : y;
  }

  // Remember the chosen language and keep the reader on the same section.
  document.querySelectorAll("a[data-lang]").forEach((link) => {
    link.addEventListener("click", () => {
      try { localStorage.setItem("lang", link.dataset.lang); } catch (e) { /* storage blocked */ }
      if (location.hash) link.href = link.getAttribute("href") + location.hash;
    });
  });
})();
