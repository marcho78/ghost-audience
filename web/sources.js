'use strict';

// External requests are explicit, credential-free and restricted to these
// public APIs. A pasted draft or an arbitrary URL never becomes a request.
window.GhostSources = (() => {
  const nasa = 'https://www.nasa.gov/wp-json/wp/v2/posts?per_page=8&_fields=title,link,excerpt,date_gmt';
  const hn = 'https://hacker-news.firebaseio.com/v0/';
  const $ = id => document.getElementById(id);

  function get(url, signal) {
    return fetch(url, {signal, credentials:'omit', redirect:'error', referrerPolicy:'no-referrer'})
      .then(response => {
        if (!response.ok) throw Error('The source is unavailable. Try again or paste the text.');
        return response.json();
      });
  }

  // NASA excerpts and HN self-posts can include HTML. Read only the text.
  function plain(value) {
    const entities = {amp:'&', quot:'"', lt:'<', gt:'>', apos:"'", nbsp:' ', hellip:'…'};
    return String(value || '').replace(/<[^>]*>/g,' ')
      .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (raw, name) => {
        if (!name.startsWith('#')) return Object.hasOwn(entities, name) ? entities[name] : raw;
        const n = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2),16) : Number(name.slice(1));
        return n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : '';
      }).replace(/\s+/g,' ').trim();
  }

  function date(time) {
    const d = new Date(time);
    return isNaN(d) ? '' : d.toLocaleDateString(undefined, {month:'short',day:'numeric',year:'numeric'});
  }

  async function reports(signal) {
    const data = await get(nasa,signal);
    return data.filter(a => /^https:\/\/(?:www\.|science\.)?nasa\.gov\//i.test(a.link)).map(a => ({
      kind:'nasa', label:'NASA', date:date(a.date_gmt + 'Z'), url:a.link,
      post:plain(a.title?.rendered), context:plain(a.excerpt?.rendered)
    }));
  }

  async function launches(signal) {
    const ids = (await get(hn + 'showstories.json',signal)).filter(Number.isSafeInteger).slice(0,8);
    const items = await Promise.all(ids.map(id => get(hn + 'item/' + id + '.json',signal).catch(()=>null)));
    return items.filter(a => a?.type === 'story' && Number.isSafeInteger(a.id) && !a.deleted && !a.dead)
      .map(a => ({
        kind:'hn', label:'Show HN', date:date(a.time * 1000), url:'https://news.ycombinator.com/item?id=' + a.id,
        post:plain(a.title), context:plain(a.text)
      }));
  }

  function postId(url) {
    return /^https:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/(?:[a-z0-9_]{1,15}|i\/web)\/status\/([1-9][0-9]{0,19})(?:\/(?:photo|video)\/[1-4])?\/?(?:[?#]\S*)?$/i.exec(url.trim())?.[1];
  }

  async function publicPost(url,signal) {
    const id = postId(url);
    if (!id) throw Error('Use a public https://x.com/username/status/… link.');
    // Retain only the post ID from share links. No profile, tracking parameters,
    // draft, authentication cookies or user-supplied destination are sent.
    const canonical = 'https://x.com/i/status/' + id;
    const query = new URLSearchParams({url:canonical, omit_script:'1', hide_thread:'true', dnt:'true'});
    const data = await get('https://publish.x.com/oembed?' + query, signal).catch(() => {
      throw Error('X couldn’t return public text for this link. Paste the text directly or try a different post.');
    });
    // Extract plain text without rendering the embed or loading a widget.
    const markup = String(data.html || '');
    const caption = plain(markup.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1]);
    // Keep linked names in sentences. Show a detached credit list and X's
    // attachment pointer separately so the model doesn't mistake them for prose.
    const text = caption.replace(/(?:^|\s)(?:https?:\/\/)?pic\.twitter\.com\/\w+$/i,'').trim();
    const post = text.replace(/([.!?])(?:\s+@\w{1,15}){2,}$/,'$1');
    const credits = text.slice(post.length).trim();
    const by = /^https:\/\/(?:x|twitter)\.com\/([a-z0-9_]{1,15})\/?$/i.exec(data.author_url || '')?.[1];
    const published = plain(markup.match(/<a\b[^>]*>([^<>]+)<\/a>\s*<\/blockquote>/i)?.[1]);
    if (!post || /^(?:@\w{1,15}\s*)+$/.test(post)) {
      throw Error('No public caption was available. Use Paste text to describe the media.');
    }
    return {
      kind:'x', label:'X', by:by ? '@' + by : '', date:published,
      url:by ? 'https://x.com/' + by + '/status/' + id : canonical,
      post, context:'', credits
    };
  }

  return class Sources {
    static isPostLink(text) { return !!postId(text); }

    constructor(info, accept) {
      this.info = info;
      this.dialog = $('picker');
      this.tabs = [...this.dialog.querySelectorAll('[data-source]')];
      this.tabs.forEach(button => button.addEventListener('click', () => this.choose(button.dataset.source)));
      this.dialog.addEventListener('close', () => this.cancel());
      $('x-form').addEventListener('submit', event => {
        event.preventDefault();
        this.choose('x', $('x-url').value);
      });
      $('source-form').addEventListener('input', () => this.validate());
      $('source-form').addEventListener('submit', event => {
        event.preventDefault();
        if (!this.validate()) return;
        if (this.pastedLink()) return this.openLink($('headline').value);
        this.dialog.close();
        accept({...this.selected, post:$('headline').value, context:$('context').value.trim()});
      });
    }

    cancel() {
      this.pending?.abort();
      clearTimeout(this.timer);
      this.pending = null;
    }

    open(current) {
      this.dialog.showModal();
      this.choose(current?.kind || 'paste', '', current);
    }

    openLink(url) {
      if (!this.dialog.open) this.dialog.showModal();
      $('x-url').value = url.trim();
      this.choose('x', url);
    }

    pastedLink() {
      return this.selected?.kind === 'paste' && !$('context').value.trim() && postId($('headline').value);
    }

    validate() {
      const n = [...$('headline').value].length;
      const c = [...$('context').value].length;
      const count = (id,actual,max) => {
        $(id).textContent = actual + ' / ' + max;
        $(id).classList.toggle('over',actual > max);
      };
      count('headline-count',n,this.info.limit);
      count('context-count',c,this.info.context_limit);
      $('source-apply').textContent = this.pastedLink() ? 'Load X post' : 'Get reactions';
      $('source-apply').disabled = !$('headline').value.trim() || n > this.info.limit || c > this.info.context_limit;
      return !$('source-apply').disabled;
    }

    show(source) {
      const {limit, context_limit} = this.info;
      const remote = !!source.url;
      const clip = (text, max) => [...text].length <= max ? text : [...text].slice(0,max-1).join('') + '…';
      const chars = [...source.post];
      let post = source.post, rest = '';
      if (chars.length > limit) {
        let at = chars.lastIndexOf(' ', limit-1);
        if (at < limit/2) at = limit-1;
        post = chars.slice(0,at).join('') + '…';
        rest = chars.slice(at).join('').trim();
      }
      const context = clip([rest,source.context].filter(Boolean).join('\n'), context_limit);
      this.selected = source;
      $('source-origin').hidden = !remote;
      $('source-link').href = source.url || '';
      $('source-date').textContent = [source.label, source.by, source.date].filter(Boolean).join(' · ');
      $('headline').readOnly = $('context').readOnly = remote;
      $('headline').value = post;
      $('context').value = context;
      $('context-field').hidden = remote && !context;
      $('source-preview').textContent = source.kind === 'x' ?
        'The ghosts read this text only. Images, videos and replies aren’t included.' +
          (source.credits ? ' Tagged at the end · ' + source.credits : '') : remote ?
        'Only the text shown here goes to the model. Editing the post on stage removes the source.' :
        'The headline appears on stage. Extra context goes to the ghosts only.';
      $('stories').replaceChildren();
      $('x-form').hidden = true;
      $('source-form').hidden = false;
      this.validate();
      if (!remote) $('headline').focus();
      else $('source-apply').focus({preventScroll:true});
    }

    async choose(kind,link = '',current = null) {
      this.cancel();
      for (const tab of this.tabs) tab.setAttribute('aria-pressed', String(tab.dataset.source === kind));
      $('source-status').hidden = $('source-form').hidden = true;
      $('stories').replaceChildren();
      $('x-form').hidden = kind !== 'x';
      if (current) return this.show(current);
      if (kind === 'paste') return this.show({kind, label:'Pasted text', post:'', context:''});
      if (kind === 'x' && !link) { $('x-url').focus(); return; }
      const status = $('source-status');
      status.hidden = false;
      status.textContent = kind === 'x' ? 'Loading public post…' : 'Loading recent stories…';
      const request = this.pending = new AbortController();
      this.timer = setTimeout(() => request.abort(), 10000);
      try {
        const list = kind === 'nasa' ? await reports(request.signal) : kind === 'hn' ?
          await launches(request.signal) : [await publicPost(link,request.signal)];
        if (this.pending !== request) return;
        if (!list.length) throw Error('No public posts available. Try a different source.');
        status.hidden = true;
        if (kind === 'x') return this.show(list[0]);
        for (const story of list) {
          const button = document.createElement('button');
          const when = document.createElement('span');
          when.textContent = story.date;
          button.type = 'button';
          button.append(when,story.post);
          button.addEventListener('click', () => this.show(story));
          $('stories').append(button);
        }
      } catch (error) {
        if (this.pending !== request) return;
        status.textContent = error instanceof TypeError || request.signal.aborted ?
          'Couldn’t reach this source. Try again or paste the text.' : error.message;
      } finally {
        if (this.pending === request) this.cancel();
      }
    }
  };
})();
