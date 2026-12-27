/* Pixel scenery drawn once per resize. All coordinates are in stage pixels. */
'use strict';
window.TheaterArt = (() => {
  const ink = '#110d22';
  const round = Math.round;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;

  function random(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  // Snap each edge independently so adjacent tiles never leave a gap.
  function painter(ctx) {
    function box(x, y, w, h, c) {
      ctx.fillStyle = c;
      ctx.fillRect(round(x), round(y), round(x + w) - round(x), round(y + h) - round(y));
    }
    function tile(x, y, w, h, r, color) {
      box(x + r, y, w - r * 2, h, color);
      box(x, y + r, w, h - r * 2, color);
      if (r > 1) box(x + 1, y + 1, w - 2, h - 2, color);
    }
    function line(x, y, x1, y1, c, size = 1) {
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x), Math.abs(y1 - y))));
      for (let i = 0; i <= n; i++) box(mix(x, x1, i/n), mix(y, y1, i/n), size, size, c);
    }
    function fade(x, y, w, h, start, end) {
      const g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, start);
      g.addColorStop(1, end);
      box(x, y, w, h, g);
    }
    function glow(x, y, radius, color) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
      g.addColorStop(0, color);
      g.addColorStop(1, color.slice(0, 7) + '00');
      box(x - radius, y - radius, radius * 2, radius * 2, g);
    }
    function star(x, y, r, c) {
      box(x, y - r, 1, 2 * r + 1, c);
      box(x - r, y, 2 * r + 1, 1, c);
      if (r >= 3) box(x - 1, y - 1, 3, 3, c);
      if (r >= 4) { box(x - 2, y - 1, 5, 3, c); box(x - 1, y - 2, 3, 5, c); }
    }
    return { ctx, box, tile, line, fade, glow, star };
  }

  function layout(width, height, extra = 0) {
    // A long caption can extend a small screen's marquee without changing the
    // seating arrangement or shrinking the sprites below their usual size.
    const base = height - extra;
    const portrait = width / base < .96;
    const square = !portrait && width / base < 1.27;
    const W = portrait ? 264 : square ? 448 : 512;
    const H = round(W * height / width);
    const baseH = round(W * base / width);
    const rows = portrait ? 4 : square ? 3 : 2;
    const top = portrait ? 28 : 33;
    const sw = round(W * (portrait ? .826 : .653));
    const sh = round(clamp(baseH * (portrait ? .25 : .315), portrait ? 97 : 87, portrait ? 132 : 120)) + H - baseH;
    const board = { x: (W - sw) >> 1, y: top, w: sw, h: sh };
    const floor = top + sh + (portrait ? 18 : 20);
    const pitchY = (H - floor - (portrait ? 4 : 7)) / rows;
    const seats = Array.from({ length: 16 }, (_, id) => {
      const row = square ? (id < 5 ? 0 : id < 11 ? 1 : 2) : Math.floor(id * rows / 16);
      const cols = square ? (row === 1 ? 6 : 5) : 16 / rows;
      const col = square ? id - [0, 5, 11][row] : id % cols;
      const depth = row / (rows - 1);
      const pitchX = square ? W * (.145 + depth * .012) : (W * (.84 + depth * .112)) / cols;
      const dx = col + .5 - cols / 2;
      const aisle = Math.sign(dx) * (portrait || square ? 1 : 3);
      const x = round(W / 2 + dx * pitchX + aisle);
      const curve = (1 - (dx * 2 / cols) ** 2) * (portrait ? 2 : 5);
      const y = round(floor + pitchY * (row + .51) + curve);
      const size = round(Math.min(pitchX * .96, pitchY * .87));
      return { id, row, col, x, y, size, pitchX, pitchY, depth };
    });
    return { W, H, board, floor, seats, rows, portrait };
  }

  // The scalloped valance consists of several nested fringes.
  function valance(p, W, portrait) {
    const { box } = p;
    const span = W / (portrait ? 3 : 5);
    for (let x = 0; x < W; x++) {
      const edge = Math.min(x, W - 1 - x);
      const u = ((x + span * .5) % span) / span * 2 - 1;
      const curve = Math.sqrt(1 - u*u);
      const y = round(2 + curve * (portrait ? 10 : 13) + Math.max(0, (48 - edge) * .26));
      const fold = Math.cos(u * Math.PI * 3);
      box(x, 0, 1, y + 6, '#130d28');
      box(x, 0, 1, y + 4, '#71303e');
      box(x, 0, 1, y + 3, '#ffad54');
      box(x, 0, 1, y + 2, '#ffd782');
      box(x, 0, 1, y, '#521333');
      box(x, 0, 1, y - 2, '#a52546');
      box(x, 0, 1, y - 4, fold > .45 ? '#ed5060' : '#ce324e');
      box(x, 0, 1, y - 6, '#a11e44');
      box(x, 0, 1, y - 9, '#7d173a');
      box(x, 0, 1, y - 12, '#531333');
    }
  }

  function curtain(p, L) {
    const { box, line, tile, glow } = p;
    const { floor: base, portrait } = L;
    const tie = round(base * .55);
    const w = portrait ? 21 : 50;
    const ramps = ['#360e32','#601437','#8c1c44','#c32c50','#ed455a','#a31d40','#59143b'];
    // Variably gathered fabric. Each fold narrows at the sash.
    for (let y = 0; y < base + 5; y++) {
      const u = y < tie ? (tie - y) / tie : (y - tie) / (base - tie);
      const edge = round(w * (.35 + (y < tie ? 1.16 * u ** 1.8 : .45 * u ** .72)));
      box(0, y, edge + 3, 1, '#180e2c');
      box(0, y, edge + 1, 1, '#8e3446');
      for (let x = 0; x < edge; x++) {
        const phase = (x / edge) * (portrait ? 2.3 : 3.3) + .06 * u;
        const shade = Math.floor((phase % 1) * ramps.length);
        box(x, y, 1, 1, ramps[shade]);
      }
      box(edge - 2, y, 2, 1, '#e94956');
      if (y > base - 4) box(0, y, edge, 1, y === base ? '#ff9e4e' : '#571536');
    }
    const end = round(.37 * w);
    for (let i = 0; i < 8; i++) {
      line(0, tie + i - 3, end, tie + i - 6, ['#39162d','#8e403e','#ffb245','#ffe695','#f19035','#bd5930','#84353e','#43102c'][i]);
    }
    line(end, tie, end + 5, tie + 8, '#ffe4a1', 2);
    line(end + 6, tie + 9, end + 6, tie + 20, '#f0ab4e', 2);
    tile(end + 4, tie + 18, 6, 9, 2, '#57203c');
    tile(end + 5, tie + 18, 4, 8, 1, '#ffb94a');
    box(end + 6, tie + 20, 1, 5, '#ffe492');
    glow(end + 2, tie, 12, '#ff8d4329');
  }

  function lamp(p, x, y) {
    const { line, tile, box, glow } = p;
    line(x, 0, x, y, ink, 2);
    tile(x - 6, y, 13, 8, 2, '#100d28');
    box(x - 4, y + 2, 9, 2, '#595085');
    box(x - 3, y + 5, 7, 2, '#3f386c');
    tile(x - 8, y + 6, 17, 5, 1, ink);
    box(x - 6, y + 8, 13, 2, '#ffe8ad');
    glow(x, y + 10, 15, '#ffbc704e');
  }

  function lightCone(p, x, y, base) {
    const { box } = p;
    for (let j = y; j < base; j++) {
      const v = (j-y)/(base-y);
      const width = 5 + 28 * v;
      const left = x + (j - y) * .16 - width;
      box(left, j, width * 2, 1, 'rgba(255,214,164,' + (.15 * (1-v*.7)) + ')');
      box(left + width * .22, j, width * 1.52, 1, 'rgba(255,232,195,' + (.08 * (1-v*.85)) + ')');
    }
  }

  function floorBoards(p, L) {
    const { box, line, tile, glow, fade } = p;
    const { W, floor: y } = L;
    fade(0, y - 13, W, 19, '#93465a', '#472242');
    for (let x = -30; x <= W + 30; x += 18) {
      line(x, y - 13, x + (x - W / 2) * .077, y + 2, '#582745');
    }
    for (const [offset, color] of [[-14,'#36172e'],[-12,'#e17962'],[-8,'#7e3851'],[-4,'#f08165'],[-3,'#42203d'],[-1,'#ae4553'],[1,'#3a1432'],[3,'#240f2d']]) {
      box(0, y + offset, W, 1, color);
    }
    box(0, y + 4, W, 6, '#1a1029');
    for (let x = W / 2 - 240; x < W; x += 16) {
      tile(x - 3, y - 7, 7, 4, 1, '#40152f');
      box(x - 2, y - 7, 5, 2, '#ffd67a');
      box(x - 1, y - 7, 3, 1, '#fff9ba');
      glow(x, y - 5, 9, '#ff964d5b');
    }
  }

  function exitSign(p, x, y, right) {
    const { box, glow, tile } = p;
    tile(x-13, y-5, 27, 12, 2, '#140c23');
    tile(x-12, y-4, 25, 10, 1, '#a62856');
    tile(x-11, y-3, 23, 8, 1, '#461532');
    const letters = ['..#..###.#.#.###.###','.##..#...#.#..#...#.','###..##...#...#...#.','.##..#...#.#..#...#.','..#..###.#.#.###..#.'];
    letters.forEach((s,j) => [...s].forEach((b,i) => {
      const dx = !right ? i : i < 3 ? 19 - i : i - 4;
      if (b === '#') box(x - 10 + dx, y - 2 + j, 1, 1, '#ff9294');
    }));
    glow(x, y, 20, '#ff3a6233');
  }

  function marquee(p, L) {
    const { x, y, w, h } = L.board;
    const { tile, box, glow } = p;
    glow(x + w/2, y + h/2, w * .75, '#ffa35d38');
    tile(x - 10, y - 6, w + 20, h + 20, 7, '#150e25');
    for (const [inset, color] of [[10,ink],[8,'#ba543b'],[7,'#ffc06b'],[6,'#8b382f'],[3,'#65263a'],[2,'#411e34'],[0,'#e99d55'],[-1,'#ffdb91'],[-2,'#fff1cd']]) {
      tile(x - inset, y - inset, w + 2*inset, h + 2*inset, Math.max(2, round(inset*.67)), color);
    }
    const bulb = (a, b) => {
      tile(a-2, b-1, 5, 4, 1, '#592335');
      tile(a-1, b-1, 3, 3, 1, '#ffdc67');
      box(a-1, b-1, 2, 2, '#fff9cc');
      glow(a, b, 6, '#ffc25672');
    };
    const nx = round((w - 2)/12), ny = round((h-2)/12);
    for (let i = 0; i <= nx; i++) {
      const a = x + 1 + round((w - 2) * i/nx);
      bulb(a, y - 5); bulb(a, y + h + 4);
    }
    for (let i = 0; i <= ny; i++) {
      const b = y + 1 + round((h - 2) * i/ny);
      bulb(x - 5, b); bulb(x + w + 4, b);
    }
  }

  function chair(p, seat) {
    const { x, y, pitchX, pitchY, size, depth } = seat;
    const { tile, box } = p;
    const w = 2 * round((pitchX - 3) / 2);
    const h = round(Math.min(pitchY * .78, size * 1.05));
    const base = y + round(h * .51);
    const left = x - w/2;
    const top = base - h;
    // The headrest and the curved cushion sit behind the floating sprite.
    const rim = depth > .5 ? '#df4361' : '#b53458';
    const red = depth > .5 ? '#a9214b' : '#841e49';
    const deep = depth > .5 ? '#76173c' : '#63183f';
    tile(left - 2, top - 2, w + 4, h + 9, 7, '#100d21');
    tile(left, top, w, h, 5, rim);
    tile(left + 1, top + 2, w - 2, h - 2, 5, red);
    tile(left + 3, top + 4, w - 6, h - 3, 5, deep);
    tile(left + 4, top + 5, w - 8, h - 4, 4, red);
    box(left + 6, top + 1, w/2 - 4, 1, '#ff839655');
    box(left + 1, top + 5, 1, h - 9, '#ff8d8a40');
    box(left + w - 2, top + 5, 2, h - 9, deep);
    for (let i = 1; i < 4; i++) {
      const tx = left + round(w * i/4);
      box(tx, top + 7, 1, h - 10, deep);
      box(tx + 1, top + 7, 1, h - 10, '#f33c561f');
    }
    tile(left + 2, base - 7, w - 4, 10, 2, '#3c1433');
    tile(left + 3, base - 6, w - 6, 6, 2, red);
    box(left + 6, base - 6, w - 12, 1, rim);
    box(left + 6, base - 1, w - 12, 2, deep);
    for (const a of [left - 3, left + w - 4]) {
      tile(a, base - 12, 7, 17, 2, ink);
      tile(a + 1, base - 11, 5, 12, 1, '#462341');
      box(a + 1, base - 10, 1, 9, '#6e3553');
      tile(a + 1, base - 12, 5, 5, 1, '#95334c');
      box(a + 2, base - 12, 3, 1, '#f6766b');
      box(a + 2, base - 8, 3, 1, '#6b2542');
    }
  }

  function scenery(ctx, L) {
    const p = painter(ctx);
    const { box, tile, star, glow, fade, line } = p;
    const { W, H, floor, seats, portrait, board } = L;
    const rand = random(72202);
    fade(0, 0, W, floor, '#100f2b', '#522361');
    glow(W*.5, floor*.68, W*.42, '#c3448b77');
    for (let i = 0; i < W * .76; i++) {
      const x = round(rand()*W), y = round(rand()*(floor-14));
      if (i % 17 === 0) star(x, y, 2, '#c687ba');
      else box(x, y, 1, 1, rand() < .5 ? '#80568c' : '#a46794');
    }
    fade(0, floor - 2, W, H - floor + 2, '#351731', '#100d23');
    // Receding aisle carpet and diamond weave.
    const aisle = round(W * .087);
    for (let y = floor; y < H; y++) {
      const depth = (y - floor)/(H - floor);
      const w = Math.max(2, round(aisle * (1 - depth * .93)));
      for (const x of [0, W-w]) {
        box(x, y, w, 1, '#451b3b');
        if (y % 3 === 0) box(x, y, w, 1, '#351730');
      }
      for (const x of [w-3, W-w+2]) box(x, y, 1, 1, '#98515b');
    }
    for (let y = floor + 13; y < H; y += 16) {
      const w = round(aisle * (1 - (y - floor) / (H - floor) * .93));
      for (let x = 5; x < w-5; x+=12) {
        star(x, y, 2, '#843a52'); star(W-x, y, 2, '#843a52');
      }
    }
    floorBoards(p, L);
    for (let i = 0; i < 2; i++) {
      ctx.save();
      if (i) { ctx.translate(W, 0); ctx.scale(-1, 1); }
      if (!portrait) {
        lightCone(p, 53, 28, floor-10);
        lamp(p, 53, 18);
        star(62, 60, 4, '#ffe49d');
        star(38, 97, 2, '#f4a4b5');
        star(71, floor-48, 2, '#ffdf92');
        // Exit doors are recessed in the wings.
        tile(34, floor-52, 33, 39, 2, '#1b0e29');
        box(36, floor-50, 29, 35, '#6d3054');
        box(38, floor-49, 25, 34, '#351633');
        box(50, floor-49, 1, 34, ink);
        box(42, floor-31, 6, 2, '#d77956');
        box(53, floor-31, 6, 2, '#d77956');
        box(38, floor-15, 25, 1, '#ffb75b');
        glow(50, floor-14, 16, '#f360482d');
      }
      curtain(p, L);
      ctx.restore();
    }
    if (!portrait) {
      exitSign(p, 50, floor-60);
      // Keep the second sign readable as the environment mirrors.
      exitSign(p, W-51, floor-60, true);
    }
    valance(p, W, portrait);
    marquee(p, L);
    for (const s of seats) chair(p, s);
    const last = seats[15];
    const edge = Math.min(H-4, last.y + last.size*.61);
    fade(0, edge, W, H - edge, '#0a091300', '#0a081b99');
    if (portrait) {
      for (const x of [13, W-13]) star(x, board.y + board.h + 7, 2, '#ffe086');
    }
    // Very subtle, fixed grain instead of the shimmer of per-frame noise.
    for (let i = 0; i < W*H/12; i++) {
      const x = round(rand()*W), y = round(rand()*H);
      if (x > board.x && x < board.x + board.w && y > board.y && y < board.y + board.h) continue;
      box(x, y, 1, 1, i % 2 ? '#fffadb09' : '#0b022011');
    }
  }

  return { layout, painter, scenery, random, clamp, mix };
})();
