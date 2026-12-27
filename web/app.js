'use strict';

(async function main() {
  const $ = id => document.getElementById(id);
  const ui = Object.fromEntries(['post', 'send', 'example', 'counter', 'model', 'lines',
    'counts', 'total', 'composer', 'stats', 'demo', 'hint', 'notice', 'expand', 'details',
    'about', 'announce', 'sources', 'save'].map(id => [id, $(id)]));
  const labels = { love:'Love', laugh:'Laugh', unsure:'Unsure', boo:'Boo', leave:'Left' };
  const { colors, icon, avatar, Stage } = GhostStage;
  const tape = window.GHOST_REPLAY;
  const stage = new Stage($('stage'), pick);
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const liveHint = 'Edit the post to see 16 AI ghosts react. Pick a ghost to read its reply.';
  let online = false, active = false, composing = false, info, result, filter = '', selected = -1;
  let autoTimer, messageTimer, draftVersion = 0, requestPending = false;
  let demo = null, scene = 0, votes = [], resultPost = '';
  let source = null, resultSource = null, picker, exporter;
  const countButtons = new Map();
  const xLink = () => picker && !source && GhostSources.isPostLink(ui.post.value);

  function message(text) {
    ui.notice.textContent = text;
    ui.notice.hidden = false;
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => { ui.notice.hidden = true; }, 6200);
  }

  function fitText() {
    const length = Array.from(ui.post.value).length;
    ui.counter.textContent = length + ' / ' + info.limit;
    ui.post.classList.remove('long', 'medium');
    stage.fitCaption(ui.post);
    if (ui.post.scrollHeight > ui.post.clientHeight + 3) ui.post.classList.add('medium');
    if (ui.post.scrollHeight > ui.post.clientHeight + 3) ui.post.classList.add('long');
    if (!length || length > info.limit || !ui.post.value.trim()) {
      ui.send.disabled = true;
      ui.post.setCustomValidity(length > info.limit ? 'Trim your post to 280 characters.' : 'Write a post.');
    } else {
      ui.post.setCustomValidity('');
      ui.send.disabled = active || !!demo;
    }
    ui.counter.style.color = length > info.limit ? '#b7243b' : '';
    const upToDate = result && resultPost === ui.post.value && resultSource === source;
    ui.save.disabled = active || !!demo || !upToDate;
    $('send-label').textContent = active ? 'Reading…' : demo ? 'On stage' :
      !online ? 'Replay' : xLink() ? 'Load X post' : upToDate ? 'New reactions' : 'Get reactions';
  }

  function setSource(next) {
    source = next;
    const review = $('source-review');
    review.hidden = !source;
    $('draft-label').parentElement.hidden = !!source;
    if (source) review.textContent = source.label + ' ↗';
    if (online && !demo) ui.hint.textContent = source ?
      'Select the source to review what the ghosts read. Editing the post detaches it.' : liveHint;
  }

  function controls() {
    ui.example.disabled = active || !!demo;
    ui.sources.disabled = $('source-review').disabled = active || !!demo;
    ui.demo.disabled = active && !demo;
    ui.demo.setAttribute('aria-label', demo ? 'Stop demo' : 'Play demo');
    ui.post.readOnly = !online || !!demo;
    $('demo-text').textContent = demo ? 'Stop demo' : 'Play demo';
    document.body.classList.toggle('busy', active);
    document.body.classList.toggle('playing', !!demo);
    ui.lines.setAttribute('aria-busy', String(active));
    fitText();
  }

  function badge(kind, size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    c.setAttribute('aria-hidden', 'true');
    icon(c.getContext('2d'), kind, size/2, size/2, size);
    return c;
  }

  function createMeter() {
    for (const [mood,label] of Object.entries(labels)) {
      const el = document.createElement('button');
      el.type = 'button';
      el.append(badge(mood, 12), document.createElement('strong'), document.createElement('span'));
      el.lastChild.textContent = label;
      el.addEventListener('click', () => {
        if (!result || active || demo) return;
        filter = filter === mood ? '' : mood;
        selected = stage.selected = -1;
        renderLines();
      });
      ui.counts.append(el);
      countButtons.set(mood, el);
    }
    updateCounts([]);
  }

  function updateCounts(next) {
    votes = next;
    for (const [key, el] of countButtons) {
      const n = votes.filter(v => v === key).length;
      el.querySelector('strong').textContent = votes.length ? n : '–';
      el.setAttribute('aria-label', labels[key] + ': ' + n + '. Filter replies.');
      el.setAttribute('aria-pressed', String(filter === key));
      el.disabled = !n || active || !!demo;
    }
  }

  function showSelection(scroll) {
    stage.selected = selected;
    stage.say(selected, result?.reactions[selected]?.text);
    for (const el of ui.lines.children) {
      const on = Number(el.dataset.ghost) === selected;
      el.setAttribute('aria-pressed', String(on));
      if (on && scroll) {
        const top = el.getBoundingClientRect().top - ui.lines.getBoundingClientRect().top + ui.lines.scrollTop;
        ui.lines.scrollTop = top - 4;
      }
    }
    for (const [i,el] of stage.targets.entries()) el.setAttribute('aria-pressed', String(i === selected));
  }

  function pick(i) {
    if (active || !result || demo) return;
    if (filter && result.reactions[i].mood !== filter) { filter = ''; renderLines(); }
    selected = selected === i ? -1 : i;
    showSelection(true);
    if (selected >= 0) {
      ui.announce.textContent = info.cast[i].name + '. ' + result.reactions[i].text;
    }
  }

  function renderLines() {
    if (!result) return;
    updateCounts(votes);
    $('clear-filter').hidden = !filter;
    $('chat-title').textContent = filter ? labels[filter] + ' replies' : 'Audience replies';
    const replies = result.reactions.filter(r => !filter || r.mood === filter);
    ui.total.textContent = replies.length;
    const fragment = document.createDocumentFragment();
    for (const {id,mood,text} of replies) {
      const p = info.cast[id];
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'reply';
      el.dataset.ghost = id;
      el.style.setProperty('--speaker', colors[id]);
      el.setAttribute('aria-label', p.name + ', ' + GhostStage.reactions[mood] + '. ' + text);
      const bubble = document.createElement('span');
      const header = document.createElement('span');
      header.className = 'who';
      const reaction = document.createElement('span');
      reaction.className = 'reaction';
      reaction.textContent = GhostStage.reactions[mood];
      const emote = badge(mood, 12);
      emote.title = labels[mood];
      header.append(p.name, reaction, emote);
      const quote = document.createElement('span');
      quote.className = text ? 'quote' : 'quote quiet';
      // Posts and generated text are always plain text, never markup.
      quote.textContent = text || 'No comment.';
      bubble.append(header, quote);
      el.append(avatar(id), bubble);
      el.addEventListener('click', () => {
        if (active || demo) return;
        selected = selected === id ? -1 : id;
        showSelection(false);
      });
      el.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') stage.focus(id); });
      el.addEventListener('pointerleave', () => stage.focus(-1));
      fragment.append(el);
    }
    ui.lines.replaceChildren(fragment);
    ui.lines.scrollTop = 0;
    showSelection(false);
  }

  function ballot(next) {
    if (next.length !== info.cast.length || !next.every(m => Object.hasOwn(labels, m))) throw Error('Invalid ballot.');
    stage.react(next);
    updateCounts(next);
    ui.stats.textContent = 'All 16 ghosts have reacted';
  }

  // A line boundary may fall inside an HTTP chunk, even inside a UTF-8 character.
  async function generate(post, context, seed, current) {
    const response = await fetch('/api/react', {
      method:'POST', headers:{ 'Content-Type':'application/json' },
      body:JSON.stringify({post, context, seed}), signal:AbortSignal.timeout(90000)
    });
    if (!response.ok) {
      const reason = await response.json().catch(() => ({}));
      throw Error(reason.error || 'The audience could not read this post. Retry in a moment.');
    }
    let buffer = '', final, first;
    const stream = response.body.pipeThrough(new TextDecoderStream()).getReader();
    for (;;) {
      const {done, value} = await stream.read();
      if (done) break;
      buffer += value;
      let end;
      while ((end = buffer.indexOf('\n')) !== -1) {
        const item = JSON.parse(buffer.slice(0,end));
        buffer = buffer.slice(end+1);
        if (item.error) throw Error(item.error);
        if (item.votes) {
          first = item.votes;
          if (current()) ballot(first);
        }
        if (item.reactions) final = item;
      }
    }
    if (!first || !final || final.reactions.length !== first.length ||
        final.reactions.some((r, id) => r.id !== id || first[id] !== r.mood)) {
      throw Error('The room disconnected before every ghost replied.');
    }
    return final;
  }

  function summarize() {
    if (!result) return;
    const seconds = (result.elapsed_ms/1000).toFixed(2);
    ui.stats.textContent = online
      ? '16 ghosts · ' + result.generated_tokens + ' tokens · ' + seconds + 's'
      : 'Recorded round · 16 AI ghosts';
    $('round-info').textContent = 'Last round · ' + result.shared_tokens + ' shared tokens · ' +
      result.generated_tokens + ' model tokens · ' + seconds + 's · seed ' + result.seed;
    ui.announce.textContent = '16 replies. ' + [...countButtons].map(([k,el]) => labels[k] + ' ' + el.querySelector('strong').textContent).join('. ');
  }

  async function run(example) {
    clearTimeout(autoTimer);
    if (xLink()) return;
    if (!ui.post.value.trim() || Array.from(ui.post.value).length > info.limit || composing) return;
    if (active) { requestPending = true; return; }
    const version = draftVersion;
    const current = () => version === draftVersion;
    const post = ui.post.value;
    const inputSource = source;
    active = true;
    ui.notice.hidden = true;
    selected = stage.selected = -1;
    filter = '';
    stage.focus(-1);
    stage.thinking();
    controls();
    updateCounts([]);
    ui.lines.replaceChildren();
    ui.total.textContent = '…';
    $('chat-title').textContent = 'Audience replies';
    $('clear-filter').hidden = true;
    ui.stats.textContent = online ? '16 ghosts are reading…' : 'Playing saved reactions…';
    try {
      const event = example || tape.scenes[scene];
      let next;
      // Only the guided three-scene performance has a fixed seed in live mode.
      if (online) next = await generate(post, inputSource?.context, demo ? example?.seed : undefined, current);
      else {
        if (event.post !== post) throw Error('Live drafts need the Blood server. Run ./ghost run to start it.');
        await sleep(Math.min(event.elapsed_ms * .6, 520));
        if (current()) ballot(event.reactions.map(r => r.mood));
        await sleep(Math.min(event.elapsed_ms * .4, 380));
        next = event;
      }
      if (current()) {
        result = next;
        resultPost = post;
        resultSource = inputSource;
        renderLines();
        summarize();
      }
    } catch (err) {
      if (current()) {
        result = null;
        stage.react(Array(16).fill('idle'), true);
        updateCounts([]);
        ui.stats.textContent = 'Round failed · Retry to reconnect';
        ui.total.textContent = '0';
        message(err instanceof TypeError ? 'Lost the local server. Start ./ghost run and retry.' : err.message);
        if (demo) stopDemo(false);
      }
    } finally {
      active = false;
      controls();
      if (!current() && !requestPending) resetRound();
      if (requestPending) {
        requestPending = false;
        if (!demo) run();
      }
      updateCounts(votes);
    }
  }

  function resetRound() {
    result = null;
    resultSource = null;
    selected = stage.selected = -1;
    stage.say(-1);
    filter = '';
    $('clear-filter').hidden = true;
    $('chat-title').textContent = 'Audience replies';
    votes = [];
    stage.react(Array(16).fill('idle'), true);
    ui.lines.replaceChildren();
    ui.stats.textContent = 'Waiting for your post';
    ui.total.textContent = '0';
    updateCounts([]);
  }

  function loadScene(index) {
    scene = index % tape.scenes.length;
    const event = tape.scenes[scene];
    draftVersion++;
    setSource(null);
    ui.post.value = event.post;
    ui.post.scrollTop = 0;
    fitText();
    return run(event);
  }

  function edited(withSource = null) {
    clearTimeout(autoTimer);
    setSource(withSource);
    draftVersion++;
    requestPending = false;
    stage.say(-1);
    fitText();
    if (xLink()) {
      if (!active) resetRound();
      ui.hint.textContent = 'Select Load X post to fetch the public text from X and review it first.';
      return;
    }
    if (!ui.post.value.trim() || Array.from(ui.post.value).length > info.limit) {
      if (!active) resetRound();
      return;
    }
    if (!composing) autoTimer = setTimeout(() => run(), 900);
  }

  function stopDemo(restore) {
    if (!demo) return;
    const previous = demo.previous;
    demo = null;
    ui.hint.textContent = online ? liveHint : 'Recorded preview. Run ./ghost run for live drafts.';
    controls();
    stage.say(-1);
    stage.focus(-1);
    selected = -1;
    showSelection(false);
    ui.post.blur();
    if (restore && previous !== null) {
      ui.post.value = previous.post;
      edited(previous.source);
    } else {
      // If stopped mid-typing, restore the text that the visible votes refer to.
      if (!active && result) ui.post.value = resultPost;
      controls();
      updateCounts(votes);
    }
  }

  async function playDemo() {
    if (demo) { stopDemo(true); return; }
    clearTimeout(autoTimer);
    const custom = source || !tape.scenes.some(s => s.post === ui.post.value);
    const own = demo = {previous: online && custom ? {post:ui.post.value,source} : null};
    controls();
    ui.hint.textContent = 'One code editor, three drafts. Watch who stays.';
    for (let i = 0; i < 3; i++) {
      if (own !== demo) return;
      if (i) {
        selected = -1;
        showSelection(false);
        stage.focus(-1);
        const text = tape.scenes[i].post;
        const common = i === 1 ? 'I built a ' : 'I built a code editor. ';
        const slow = !matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (slow) {
          ui.post.focus({preventScroll:true});
          ui.post.setSelectionRange(common.length, ui.post.value.length);
          await sleep(290);
          if (own !== demo) return;
          for (let n=common.length; n<=text.length; n++) {
            if (own !== demo) return;
            ui.post.value = text.slice(0,n);
            fitText();
            await sleep(27);
          }
          ui.post.blur();
        }
      }
      await loadScene(i);
      if (own !== demo) return;
      // Highlight one actual response after the actions become visible.
      await sleep(i === 2 ? 1720 : 830);
      if (own !== demo) return;
      selected = tape.featured[i];
      showSelection(true);
      await sleep(i === 2 ? 2650 : 2220);
    }
    if (own === demo) stopDemo(true);
  }

  ui.demo.addEventListener('click', playDemo);
  ui.post.parentElement.addEventListener('click', () => { if (!demo) ui.post.focus(); });
  ui.example.addEventListener('click', () => loadScene(scene+1));
  function submitDraft() {
    if (demo || active || composing) return;
    if (xLink()) picker.openLink(ui.post.value);
    else run();
  }
  ui.composer.addEventListener('submit', e => { e.preventDefault(); submitDraft(); });
  ui.post.addEventListener('input', () => edited());
  ui.post.addEventListener('compositionstart', () => { composing = true; clearTimeout(autoTimer); });
  ui.post.addEventListener('compositionend', () => { composing = false; edited(); });
  ui.post.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !demo) {
      e.preventDefault();
      submitDraft();
    }
  });
  $('clear-filter').addEventListener('click', () => { filter = ''; renderLines(); });
  ui.about.addEventListener('click', () => ui.details.showModal());
  ui.sources.addEventListener('click', () => picker.open());
  $('source-review').addEventListener('click', () => picker.open(source));
  ui.save.addEventListener('click', () => {
    if (!ui.save.disabled) {
      const id = selected >= 0 ? selected : Number(ui.lines.firstElementChild.dataset.ghost);
      exporter.open(info, resultPost, result, id, resultSource);
    }
  });
  if (!document.fullscreenEnabled) ui.expand.hidden = true;
  ui.expand.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { message('Full screen is unavailable in this browser.'); }
  });
  document.addEventListener('fullscreenchange', () => {
    ui.expand.title = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
    ui.expand.setAttribute('aria-label',ui.expand.title);
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    if (demo) stopDemo(true);
    else { selected = -1; filter = ''; stage.focus(-1); renderLines(); }
  });

  try {
    await Promise.all([GhostStage.ready(), document.fonts.ready]);
    if (!document.documentElement.hasAttribute('data-replay-only') &&
        (location.protocol === 'http:' || location.protocol === 'https:')) {
      const res = await fetch('/api/room', {signal:AbortSignal.timeout(3500)}).catch(() => null);
      if (res?.ok && res.headers.get('content-type')?.includes('application/json')) {
        info = await res.json();
        online = Array.isArray(info.cast) && info.cast.length === 16;
      }
    }
    if (!online) info = tape;
    document.body.classList.toggle('replay',!online);
    if (online && info.context_limit) {
      picker = new GhostSources(info, next => {
        setSource(next);
        ui.post.value = next.post;
        ui.post.scrollTop = 0;
        draftVersion++;
        run();
      });
      ui.sources.hidden = false;
    }
    // Separate files on file:// can taint a canvas. The portable single-file
    // preview embeds its sprite sheet and can save, as can the local server.
    if (location.protocol !== 'file:' || document.querySelector('h1 img').src.startsWith('data:')) {
      if (window.GhostShare) exporter = new GhostShare.Exporter();
    }
    ui.save.hidden = !exporter;
    stage.setCast(info.cast);
    createMeter();
    const model = info.model.replace(/-Instruct.*|\.gguf$/g,'').replaceAll('-', ' ');
    ui.model.textContent = online ? model + ' · Local' : 'Recorded preview';
    $('draft-label').textContent = online ? 'YOUR POST' : 'RECORDED POST';
    $('mode-info').textContent = online ?
      'Live mode. Each edit runs locally after a short pause. Enter runs it immediately. Shift + Enter adds a line. A second run samples new replies.' :
      'Replay mode. These eight rounds were recorded from the real model. For custom drafts, start the local server with ./ghost run and open the address it prints.';
    $('engine-info').textContent = (info.model.toLowerCase().includes('llama') ? 'Built with Llama · ' : '') + 'llama.blood · ' + info.model;
    ui.hint.textContent = online ? liveHint : 'Recorded preview. Run ./ghost run for live drafts.';
    ui.post.disabled = false;
    new ResizeObserver(fitText).observe(ui.composer);
    await loadScene(0);
  } catch (err) {
    message('Could not start the theater. Check the web files and reload.');
    console.error(err);
  }
})();
