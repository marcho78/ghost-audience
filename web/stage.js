'use strict';

window.GhostStage = (() => {
  const { layout, painter, scenery, random, clamp, mix } = TheaterArt;
  const sheet = new Image();
  sheet.src = 'ghosts.png';
  const kinds = ['idle', 'love', 'laugh', 'unsure', 'boo', 'leave', 'read', 'blink'];
  const reactions = {love:'Loved it', laugh:'Laughed', unsure:'Unsure', boo:'Booed', leave:'Walked out'};
  const colors = ['#ffe285','#85fadd','#ff9ac1','#96cdff','#fff0c0','#cba8ff','#c5f992','#ffa494',
                  '#e5b6ff','#ffc070','#f4eeff','#82efff','#8af5ad','#ff98c0','#a6b5ff','#ff998c'];

  const emotes = {
    love: ['.kkk...kkk.','khrrk.krrrk','khrrrprrrrk','kprrrrrrrrk','.krrrrrrrk.','..krrrrrk..','...krrrk...','....krk....','.....k.....'],
    laugh: ['...kkkkk...','.kkyyyyykk.','.kyyyyyyyk.','kykkyyykkyk','kyyykykyyyk','kykkyyykkyk','kyykkkkkyyk','kyykrprkyyk','.kyykkkyyk.','.kkyyyyykk.','...kkkkk...'],
    unsure: ['..kkkkk..','.kccccck.','kcckkkcck','kcck.kcck','.kk.kcck.','...kcck..','...kcck..','....kk...','...kcck..','...kcck..','....kk...'],
    boo: ['.....kg....','..kgkgkgk..','..kkgggkk..','.krrgggrrk.','krhhrrrprrk','krhrrrrrrrk','kprrrrrrrbk','krrrrrrrbbk','.krbbbbbbk.','..kkkkkkk..'],
    leave: ['...kkkkkkk.','...kvvvvvk.','...kvkkkvk.','....kk.kvk.','..k....kvk.','.kvkkkkkvk.','kvvvvvvkvk.','.kvkkkkkvk.','..k....kvk.','...kkkkkvk.','...kvvvvvk.','...kkkkkkk.'],
    spark: ['..y..','..y..','yywyy','..y..','..y..'],
    anger: ['.r...r.','rr...rr','..r.r..','.......','..r.r..','rr...rr','.r...r.'],
  };
  const shades = { k:'#22122f', h:'#fff2d9', r:'#ff4563', p:'#ff90a0', b:'#ba2549',
                   y:'#ffda53', g:'#78ed85', c:'#87dcff', v:'#c5a6ff', w:'#fffde5' };
  const badges = {};
  for (const [name, rows] of Object.entries(emotes)) {
    const bitmap = document.createElement('canvas');
    bitmap.width = Math.max(...rows.map(r => r.length));
    bitmap.height = rows.length;
    const ctx = bitmap.getContext('2d');
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (shades[c]) { ctx.fillStyle = shades[c]; ctx.fillRect(x, y, 1, 1); }
    }));
    badges[name] = bitmap;
  }

  function icon(ctx, name, x, y, size) {
    const image = badges[name];
    if (!image) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, Math.round(x - size/2), Math.round(y - size/2), size, size);
  }

  function sprite(ctx, id, state, beat, x, y, size) {
    if (!sheet.naturalWidth) return;
    const row = kinds.indexOf(state) * 2 + beat;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, id*40, row*40, 40, 40,
      Math.round(x - size/2), Math.round(y - size/2), Math.round(size), Math.round(size));
  }

  function avatar(id, state = 'idle') {
    const canvas = document.createElement('canvas');
    canvas.className = 'avatar';
    canvas.width = canvas.height = 40;
    canvas.setAttribute('aria-hidden', 'true');
    sprite(canvas.getContext('2d'), id, state, 0, 20, 20, 40);
    return canvas;
  }

  const since = (now, start, delay, duration) => clamp((now - start - delay)/duration, 0, 1);
  const arc = u => 4 * u * (1-u);
  const ease = u => 1 - (1-u)**3;

  // The live stage and the PNG export share the same poses.
  class Ensemble {
    constructor(fg) {
      this.fg = fg;
      this.focused = -1;
      this.selected = -1;
      this.states = Array(16).fill('idle');
      this.start = performance.now();
      this.busy = false;
      this.reduced = {matches:false};
      const rand = random(2311);
      this.dust = Array.from({ length: 62 }, () => [rand(), rand(), rand()]);
      this.delays = Array.from({ length: 16 }, (_, i) => 55 + ((i*7)%16)*30);
    }

    paint(t) {
      const L = this.L;
      const ctx = this.fg.getContext('2d');
      ctx.clearRect(0, 0, L.W, L.H);
      const p = painter(ctx);
      const still = this.reduced.matches;
      const time = still ? 0 : t * .001;
      const dt = still ? 8000 : t - this.start;

      this.dust.forEach(([x, y, seed], i) => {
        const xx = x*L.W + Math.sin(time*.65 + seed*12)*4;
        const yy = ((y + 2 - (time*.021*(.4+seed))%1)%1) * L.floor;
        if (xx > L.board.x-12 && xx < L.board.x+L.board.w+12) return;
        ctx.globalAlpha = .38 + Math.sin(seed*13 + time*1.9)*.29;
        p.star(xx, yy, i % 7 ? 0 : 1, '#ffde9d');
      });
      ctx.globalAlpha = 1;

      if (!L.portrait && this.states.includes('leave')) {
        const opened = since(dt, 600, 0, 400) * (1 - since(dt, 2000, 0, 330));
        if (opened > 0) {
          for (const x of [50, L.W-51]) {
            const w = Math.ceil(opened * 12);
            p.glow(x, L.floor-27, 32, '#ffba5977');
            p.fade(x-w, L.floor-48, w*2, 34, '#ff865e', '#fff7ae');
            p.box(x-w-1, L.floor-47, 1, 33, '#ffdf89');
            p.box(x+w, L.floor-47, 1, 33, '#ffdf89');
          }
        }
      }

      const overlay = [];
      for (const seat of L.seats) {
        const { id, x, y, size } = seat;
        const focus = id === (this.focused < 0 ? this.selected : this.focused);
        const age = dt - this.delays[id];
        const state = this.states[id];
        const mood = age < 0 && !this.busy && state !== 'idle' ? 'read' : state;
        const phase = time * 2.7 + id*3.5;
        const jump = since(age, 0, 0, 510);
        const exit = mood === 'leave' ? since(age, 0, 600, 930) : 0;
        if (focus) {
          p.glow(x, y, size * .84, '#ffd88165');
          p.star(x + size*.4, y - size*.41, 3, '#ffe899');
          p.star(x - size*.43, y - size*.23, 2, '#ffffbb');
        }
        const bob = still ? 0 : Math.sin(phase) * size * .034;
        let py = y - size * .052 + bob - (focus ? size * .09 : 0);
        let px = x;
        let stateFrame = mood;
        let beat = Math.floor(time * 2 + id*.51) % 2;
        if (mood === 'idle' && time > 0 && (time + .77*id) % 4.1 < .13) stateFrame = 'blink';
        if (mood === 'love') {
          py -= size * .26 * arc(jump);
          beat = Math.floor(time * 4.3 + id) % 2;
        } else if (mood === 'laugh') {
          py -= Math.abs(Math.sin(time * 11)) * size * .075;
          beat = Math.floor(time * 6 + id) % 2;
        } else if (mood === 'unsure') {
          px += still ? 0 : Math.sin(phase*.65) * 1.2;
        } else if (mood === 'boo') {
          px += Math.sin(time * 48) * (1-jump)*3;
          beat = Math.floor(time*5 + id) % 2;
        } else if (mood === 'read') {
          py -= size * .06;
          if (!still) py += size * .24 * (1-since(dt,0,0,270));
        }
        if (exit > 0) {
          if (exit < 1) overlay.push(() => this.flyOut(p, seat, exit, py));
          else if (focus) icon(ctx,'leave',x,y,14);
          continue;
        }
        const shadowY = y + size * .35;
        p.tile(x-size*.34, shadowY - 1, size*.68, 5, 2, '#260f2a80');
        p.tile(x-size*.21, shadowY, size*.42, 3, 1, '#250d29ad');
        sprite(ctx, id, stateFrame, beat, px, py, size);
        if (this.busy && !still) {
          for (let i = -1; i <= 1; i++) {
            p.box(x+i*4-1,y-size*.56 - Math.sin(time*12 - i)*1.5,2,2,'#ffeabc');
          }
        }
        if (age > 0 && !still) overlay.push(() => this.effects(p, seat, mood, age));
      }
      for (const draw of overlay) draw();
    }

    flyOut(p, s, u, py) {
      const L = this.L;
      const side = s.x < L.W/2 ? -1 : 1;
      const dest = L.portrait ? (side < 0 ? -25 : L.W+25) : (side < 0 ? 50 : L.W-50);
      const x = mix(s.x, dest, ease(u));
      const y = mix(py, L.floor-30, u) - arc(u) * s.size*.45;
      const w = Math.round(s.size * (1 - .73*u));
      p.ctx.globalAlpha = clamp((1-u)*6, 0, 1);
      for (let i = 0; i < 4; i++) {
        const tail = (u * 3 + i*.25)%1;
        p.box(x-side*(w*.35+tail*w*.55), y+(i-2)*3, 4, 1, '#ffedbc');
      }
      sprite(p.ctx, s.id, 'leave', 0, x, y, w);
      p.ctx.globalAlpha = 1;
    }

    effects(p, s, mood, age) {
      const { x, y, size, id } = s;
      const { board, W } = this.L;
      if ((mood === 'love' || mood === 'laugh') && age < 2300) {
        for (let n = 0; n < 3; n++) {
          const u = (age - n*370)/1450;
          if (u <= 0 || u >= 1) continue;
          const dx = (n % 2 ? 1 : -1) * (.23 + .1*n) + Math.sin(7*u + id)*.1;
          const yy = y - size*(.25 + .85*u);
          p.ctx.globalAlpha = clamp((1-u)*3,0,1);
          icon(p.ctx, mood === 'love' ? 'love' : 'spark', x+size*dx, yy,
            Math.max(2,Math.round((mood === 'love' ? 12 : 8) * Math.sin(Math.PI*u)**.5)));
          p.ctx.globalAlpha = 1;
        }
      }
      if (mood === 'unsure' && age < 1900) {
        const k = clamp((1900-age)/400, 0, 1);
        icon(p.ctx, 'unsure', x + size*.29, y-size*.38 - arc(age/1900)*5, Math.round(k*12));
      }
      if (mood === 'leave' && age < 610) {
        icon(p.ctx, 'anger', x+size*.3, y-size*.42, 10);
      }
      if (mood !== 'boo' || age > 2900) return;
      const u = clamp((age - 270)/660, 0, 1);
      const left = x < W/2;
      const hitX = left ? board.x-3 + id%4 : board.x+board.w-2 + id%6;
      const hitY = board.y + board.h*(.13 + ((id*7)%15)/20);
      if (age < 270) {
        icon(p.ctx,'anger',x+size*.31,y-size*.4,9);
      } else if (u < 1) {
        const xx = mix(x, hitX, u), yy = mix(y-size*.17, hitY, u) - arc(u)*33;
        icon(p.ctx, 'boo', xx, yy, Math.round(12 + arc(u)*6));
      } else {
        const a = age - 930;
        p.ctx.globalAlpha = clamp((1950-a)/540,0,1);
        const k = ease(clamp(a/180,0,1));
        for (let i = 0; i < 11; i++) {
          const radius = (i%2 ? 8 : 14)*k;
          const dx = Math.cos(i*2.4)*radius;
          const dy = Math.sin(i*2.4)*radius + Math.pow(a/1150, 2)*3;
          p.tile(hitX + dx-2, hitY + dy-2, i%2?6:3, i%2?6:3, 1, '#ef3849');
        }
        p.tile(hitX-7,hitY-6,14,14,3,'#ef3849');
        p.box(hitX-4, hitY-4, 3, 2, '#ff8877');
        p.box(hitX-3,hitY+6,2, 3 + a/180,'#f04450');
        p.ctx.globalAlpha = 1;
      }
    }
  }

  class Stage extends Ensemble {
    constructor(root, pick) {
      super(root.querySelector('#actors'));
      this.root = root;
      this.bg = root.querySelector('#scenery');
      this.board = root.querySelector('#composer');
      this.pins = root.querySelector('#seats');
      this.tip = root.querySelector('#nametag');
      this.bubble = root.querySelector('#speech');
      this.speaker = -1;
      this.onPick = pick;
      this.cast = [];
      this.targets = [];
      this.last = -Infinity;
      this.stacked = matchMedia('(max-width:980px)');
      this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
      this.frame = this.frame.bind(this);
      this.observer = new ResizeObserver(() => this.resize());
      this.observer.observe(root);
      this.resize();
      requestAnimationFrame(this.frame);
    }

    setCast(cast) {
      this.cast = cast;
      this.targets = cast.map((actor, i) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'seat';
        el.setAttribute('aria-label', actor.name);
        el.addEventListener('click', () => this.onPick(i));
        el.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') this.focus(i); });
        el.addEventListener('pointerleave', () => this.focus(-1));
        el.addEventListener('focus', () => { if (el.matches(':focus-visible')) this.focus(i); });
        el.addEventListener('blur', () => this.focus(-1));
        return el;
      });
      this.pins.replaceChildren(...this.targets);
      this.resize();
    }

    fitCaption(text) {
      const previous = this.captionSpace || 0;
      let next = 0;
      if (this.stacked.matches && text.value && this.board.clientWidth) {
        // Measure at the smallest readable font, including wrapped lines.
        text.classList.add('long');
        const available = text.parentElement.clientHeight - previous;
        const overflow = text.scrollHeight - available;
        if (overflow > 3) next = Math.min(180, Math.ceil((overflow + 5) / 12) * 12);
        text.classList.remove('long');
      }
      // Resize observers may run after the board was laid out. Keep a little
      // slack for pixel rounding and defer writes until the next frame.
      if (next && previous >= next && previous - next <= 12) next = previous;
      cancelAnimationFrame(this.captionFrame);
      if (next !== previous) this.captionFrame = requestAnimationFrame(() => {
        this.root.style.setProperty('--caption-space', next + 'px');
      });
    }

    resize() {
      const width = this.root.clientWidth, height = this.root.clientHeight;
      if (!width || !height) return;
      this.captionSpace = this.stacked.matches ? parseFloat(this.root.style.getPropertyValue('--caption-space')) || 0 : 0;
      const L = this.L = layout(width, height, this.captionSpace);
      for (const layer of [this.bg, this.fg]) {
        layer.width = L.W;
        layer.height = L.H;
      }
      const place = (el, x, y, w, h) => {
        el.style.left = x/L.W*100 + '%';
        el.style.top = y/L.H*100 + '%';
        el.style.width = w/L.W*100 + '%';
        el.style.height = h/L.H*100 + '%';
      };
      const b = L.board;
      place(this.board, b.x+2, b.y+2, b.w-4, b.h-4);
      this.targets.forEach((el,i) => {
        const s = L.seats[i];
        place(el, s.x-s.pitchX*.48, s.y-s.pitchY*.48, s.pitchX*.96, s.pitchY*.98);
      });
      this.root.classList.toggle('portrait', L.portrait);
      scenery(this.bg.getContext('2d'), L);
      this.positionBubble();
      this.focus(this.focused);
      this.paint(performance.now());
    }

    focus(i) {
      this.focused = i;
      this.tip.hidden = i < 0 || i === this.speaker;
      if (i < 0 || !this.cast[i]) return;
      const s = this.L.seats[i];
      this.tip.textContent = this.cast[i].name;
      this.tip.style.left = clamp(s.x/this.L.W*100, 8, 92) + '%';
      this.tip.style.top = (s.y - s.size*.47)/this.L.H*100 + '%';
    }

    say(i, text) {
      this.speaker = i;
      this.bubble.hidden = i < 0;
      if (i < 0) return;
      this.tip.hidden = true;
      this.bubble.querySelector('strong').textContent = this.cast[i].name;
      this.bubble.querySelector('span').textContent = text || 'No comment.';
      this.bubble.style.setProperty('--speaker', colors[i]);
      this.positionBubble();
    }

    positionBubble() {
      if (this.speaker < 0) return;
      const s = this.L.seats[this.speaker];
      const x = s.x / this.L.W * this.root.clientWidth;
      const half = this.bubble.offsetWidth * .5;
      const cx = clamp(x, half+9, this.root.clientWidth-half-9);
      this.bubble.style.left = cx + 'px';
      this.bubble.style.top = (s.y-s.size*.54)/this.L.H*100 + '%';
      this.bubble.style.setProperty('--tail', (x-cx) + 'px');
    }

    thinking() {
      this.say(-1);
      this.busy = true;
      this.selected = -1;
      this.states.fill('read');
      this.start = performance.now();
      this.root.classList.add('reading');
    }

    react(votes, instant = false) {
      this.busy = false;
      this.root.classList.remove('reading');
      this.states = votes.slice();
      this.start = performance.now() - (instant ? 3000 : 0);
      this.targets.forEach((el,i) => {
        const reaction = reactions[votes[i]];
        el.setAttribute('aria-label', this.cast[i].name + (reaction ? ', ' + reaction + '. Show reply.' : ''));
      });
      this.paint(performance.now());
    }

    frame(t) {
      if (t - this.last >= (this.reduced.matches ? 200 : 1000/40)) {
        this.last = t;
        if (this.L) this.paint(t);
      }
      requestAnimationFrame(this.frame);
    }

  }

  return { Stage, Ensemble, sprite, avatar, colors, reactions, icon, ready: () => sheet.decode() };
})();
