'use strict';

window.GhostShare = (() => {
  const {layout, scenery} = TheaterArt;
  const {Ensemble, icon, sprite, colors} = GhostStage;
  const $ = id => document.getElementById(id);
  const labels = {love:'Love',laugh:'Laugh',unsure:'Unsure',boo:'Boo',leave:'Left'};
  const cream = '#fff5de';
  const ink = '#140f23';

  function layer(width, height) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }

  // Wrap unbroken URLs and languages without spaces as well as English text.
  function wrap(ctx, text, width) {
    const lines = [];
    let line = '';
    for (const word of text.trim().split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (ctx.measureText(next).width <= width) { line = next; continue; }
      if (line) lines.push(line);
      line = '';
      if (ctx.measureText(word).width <= width) { line = word; continue; }
      for (const c of word) {
        if (line && ctx.measureText(line + c).width > width) { lines.push(line); line = ''; }
        line += c;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function typeset(ctx, text, width, height, size) {
    for (; size > 8; size -= 2) {
      const font = '700 ' + size + 'px Space, sans-serif';
      ctx.font = font;
      const lines = wrap(ctx,text,width);
      const pitch = Math.round(size * 1.14);
      if (pitch * lines.length > height) continue;
      return (x,y,color,align = 'center') => {
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.textAlign = align;
        lines.forEach((word,i) => ctx.fillText(word,x,y + (i - (lines.length-1)/2)*pitch,width));
      };
    }
  }

  class Poster {
    constructor(canvas, info, post, result, source) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d',{alpha:false});
      this.info = info;
      this.source = source;
      this.reactions = result.reactions;
      const L = this.L = layout(264,306);
      this.bg = layer(L.W,L.H);
      scenery(this.bg.getContext('2d'),L);
      const actors = this.actors = new Ensemble(layer(L.W,L.H));
      actors.L = L;
      actors.start = 400;
      actors.states = result.reactions.map(r => r.mood);
      this.headline = typeset(this.ctx,post,792,270,72);
    }

    select(id) {
      this.id = id;
      const line = this.reactions[id].text || 'No comment.';
      this.quote = typeset(this.ctx,line,750,156,52);
      this.draw();
    }

    draw() {
      const {ctx:c,actors,L,id,source,info} = this;
      const {name} = info.cast[id];
      const reply = this.reactions[id];
      const title = (text,x,y,size,color,align = 'center',width = 1030) => {
        c.textAlign = align;
        c.font = size + 'px Jersey, monospace';
        c.fillStyle = color;
        c.fillText(text,x,y,width);
      };
      const body = (text,x,y,size,color,align = 'center',width = 1030) => {
        c.textAlign = align;
        c.font = '700 ' + size + 'px Space, sans-serif';
        c.fillStyle = color;
        c.fillText(text,x,y,width);
      };
      c.textBaseline = 'middle';
      c.imageSmoothingEnabled = false;
      c.fillStyle = ink;
      c.fillRect(0,0,1080,1920);
      c.drawImage(document.querySelector('h1 img'),155,22,94,94);
      title('Ghost Audience',604,79,116,'#734e8b');
      title('Ghost Audience',604,73,116,cream);
      body('16 AI ghosts   •   1 local model',540,140,34,'#c7aff9');

      const y = 184;
      // Freeze the cast after the last walkout has reached the door.
      actors.selected = id;
      actors.paint(2590);
      c.drawImage(this.bg,12,y,1056,L.H*4);
      c.drawImage(actors.fg,12,y,1056,L.H*4);
      const top = y + L.board.y * 4;
      const credit = source?.url ? [source.label,source.by,source.date].filter(Boolean).join('  ·  ') : 'THE POST';
      body(credit,540,top + 56,30,'#8e573c','center',780);
      this.headline(540,top + 221,'#321e32');

      Object.entries(labels).forEach(([mood,label],i) => {
        const x = 140 + i*200;
        const n = this.reactions.filter(r => r.mood === mood).length;
        icon(c,mood,x-36,1468,59);
        title(n,x+35,1471,80,cream);
        body(label,x,1522,28,'#c7b9df');
      });

      c.fillStyle = '#2a2040';
      c.beginPath();
      c.roundRect(38,1572,1004,249,26);
      c.fill();
      sprite(c,id,reply.mood,1,146,1690,176);
      title(name,256,1633,71,colors[id],'left');
      body(GhostStage.reactions[reply.mood],956,1628,30,'#cbbfe0','right',390);
      icon(c,reply.mood,994,1628,41);
      this.quote(256,1732,cream,'left');
      title('Built with Blood + llama.blood',540,1870,50,'#c7aff9');
    }
  }

  function file(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ghost-audience-' + name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url),60000);
  }

  class Exporter {
    constructor() {
      this.dialog = $('export');
      this.photo = $('save-photo');
      this.speaker = $('speaker');
      this.status = $('save-status');
      this.speaker.addEventListener('change', () => this.preview());
      this.photo.addEventListener('click', () => this.still());
    }

    open(info,post,result,id,source) {
      this.poster = new Poster($('poster'),info,post,result,source);
      this.speaker.replaceChildren(...info.cast.map((p,i) =>
        new Option(p.name + ' · ' + GhostStage.reactions[result.reactions[i].mood], i)));
      this.speaker.value = id;
      this.preview();
      this.dialog.showModal();
    }

    preview() {
      const id = Number(this.speaker.value);
      this.poster.select(id);
      const line = this.poster.reactions[id].text;
      $('feature-text').textContent = line || 'No comment.';
      this.status.textContent = '1080 × 1920 · PNG';
    }

    still() {
      const name = this.poster.info.cast[this.poster.id].name.toLowerCase();
      try {
        this.poster.canvas.toBlob(blob => {
          if (blob) file(blob,name + '.png');
          else this.status.textContent = 'Could not create this image.';
        }, 'image/png');
      } catch {
        this.status.textContent = 'The browser blocked saving. Try the local server.';
      }
    }
  }

  return { Exporter };
})();
