/* =========================================================
   Portafolio 3D — lógica principal
   ========================================================= */
(function () {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (sel, ctx = document) => ctx.querySelector(sel);

  /* ---------------- Navegación ---------------- */
  const nav = $('#nav');
  const navToggle = $('#navToggle');
  const navLinks = $('#navLinks');

  const heroEl = document.getElementById('inicio');
  // la barra se vuelve sólida al salir del hero
  const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > heroEl.offsetHeight - nav.offsetHeight - 10);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  const setMenu = (open) => {
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    navLinks.classList.toggle('is-open', open);
    nav.classList.toggle('menu-open', open);
  };
  navToggle.addEventListener('click', () => setMenu(navToggle.getAttribute('aria-expanded') !== 'true'));
  navLinks.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });

  /* ---------------- Nombre gigante: se ajusta al ancho ---------------- */
  // En pantallas anchas va en una línea; en pantallas angostas (celular)
  // cada palabra va en su propia línea para que se vea grande.
  (function fitName() {
    const el = document.getElementById('heroName');
    if (!el) return;
    const words = el.textContent.trim().split(/\s+/);
    let stacked = null;

    const render = (stack) => {
      if (stack === stacked) return;
      stacked = stack;
      el.classList.toggle('is-stacked', stack);
      el.innerHTML = stack
        ? words.map((w) => `<span>${w}</span>`).join('')
        : `<span>${words.join(' ')}</span>`;
    };

    const fit = () => {
      const w = el.parentElement.clientWidth;
      const h = el.parentElement.clientHeight;
      render(w / h < 0.8 && words.length > 1);
      el.style.fontSize = '100px';
      const widest = Math.max(...[...el.children].map((s) => s.getBoundingClientRect().width));
      const target = w * (stacked ? 0.9 : 0.94);
      const max = stacked ? h * 0.19 : 320;
      el.style.fontSize = Math.min(max, (100 * target) / widest).toFixed(1) + 'px';
    };

    fit();
    window.addEventListener('resize', fit);
    if (document.fonts) document.fonts.ready.then(fit); // re-ajustar cuando cargue la tipografía
  })();

  /* ---------------- Galería ---------------- */
  const projects = window.PROJECTS || [];
  const categories = window.CATEGORIES || {};
  const grid = $('#grid');

  // Recuadro gris mientras un proyecto todavía no tiene foto
  function photoPlaceholder() {
    const ph = document.createElement('div');
    ph.className = 'photo-placeholder';
    ph.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/></svg><span class="mono">foto pendiente</span>';
    return ph;
  }

  function buildCard(p, i) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'card reveal' + (p.wide ? ' card--wide' : '');
    card.dataset.category = p.category;
    card.dataset.index = i;
    card.setAttribute('aria-label', `Ver proyecto: ${p.title}`);

    const media = document.createElement('div');
    media.className = 'card__media';
    card.appendChild(media);

    const thumb = p.thumb || p.cover;   // la miniatura puede ser distinta de la portada del pop-up
    if (thumb) {
      const img = new Image();
      img.src = thumb;
      img.alt = p.title;
      img.loading = 'lazy';
      img.decoding = 'async';
      if (p.coverFocus) img.style.objectPosition = p.coverFocus;
      img.onerror = () => media.replaceChildren(photoPlaceholder()); // si la foto no existe
      media.appendChild(img);
    } else {
      media.appendChild(photoPlaceholder());
    }

    // recuadro con el tipo de proyecto (Videojuego / Modelado 3D personal)
    if (categories[p.category]) {
      const type = document.createElement('span');
      type.className = `card__type card__type--${p.category}`;
      type.textContent = categories[p.category];
      card.appendChild(type);
    }

    const info = document.createElement('div');
    info.className = 'card__info';
    info.innerHTML = `
      <span class="card__cat"></span>
      <h3 class="card__title"></h3>
      <span class="card__year"></span>`;
    info.querySelector('.card__cat').textContent = categories[p.category] || p.category;
    info.querySelector('.card__title').textContent = p.title;
    info.querySelector('.card__year').textContent = p.year || '';
    card.appendChild(info);

    card.addEventListener('click', () => openProject(i));
    return card;
  }

  // todos los proyectos juntos (el recuadro de arriba a la derecha dice de qué tipo es)
  projects.forEach((p, i) => grid.appendChild(buildCard(p, i)));

  /* ---------------- Lightbox / visor de proyecto ---------------- */
  const lb = $('#lightbox');
  const lbMedia = $('#lbMedia');
  const lbThumbs = $('#lbThumbs');
  const lbTitle = $('#lbTitle');
  const lbMeta = $('#lbMeta');
  const lbDesc = $('#lbDesc');
  const lbTools = $('#lbTools');
  const lbCredits = $('#lbCredits');
  let current = -1;
  let lastFocus = null;


  // id de un enlace de YouTube (watch?v=, youtu.be/, shorts/, embed/ o el id solo)
  function youtubeId(url) {
    const m = String(url).match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/) || String(url).match(/^([\w-]{11})$/);
    return m ? m[1] : null;
  }

  // modelos 3D del proyecto: "models" (lista) y/o "model" (uno solo)
  function modelList(p) {
    const list = (p.models || []).map((m) => (typeof m === 'string' ? { src: m } : m));
    if (p.model) list.unshift({ src: p.model });
    return list.filter((m) => m && m.src);
  }

  // íconos para los "links" de cada proyecto
  const LINK_ICONS = {
    instagram: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="17.3" cy="6.7" r="1.2" fill="currentColor"/></svg>'
  };

  // convierte una entrada de "media" (ruta u objeto) en un elemento del visor
  function toItem(m) {
    if (!m) return null;
    if (typeof m === 'string') return /\.(mp4|mkv|webm|mov)$/i.test(m) ? { type: 'video', src: m } : { type: 'image', src: m };
    if (m.youtube) { const id = youtubeId(m.youtube); return id ? { type: 'youtube', id } : null; }
    // animation: true (la primera) o el nombre de la animación; rotate: giro inicial [x, y, z] en grados
    if (m.model) return { type: 'model', src: m.model, name: m.name, animation: m.animation, rotate: m.rotate };
    if (m.src) {
      const it = toItem(m.src);
      if (it && m.speed) it.speed = m.speed;     // { src: 'video.mp4', speed: 2 } → se reproduce al doble
      if (it && m.poster) it.poster = m.poster;  // imagen que se ve mientras el video carga
      if (it && m.bg) it.bg = m.bg;              // color de las barras a los lados (el del fondo del video)
      if (it && m.note) it.note = m.note;        // letrero que sale al primer clic (easter egg)
      return it;
    }
    return null;
  }
  // velocidad del video (defaultPlaybackRate sobrevive a que el navegador lo vuelva a cargar)
  function setSpeed(v, item) {
    if (!item.speed) return;
    v.defaultPlaybackRate = item.speed;
    v.playbackRate = item.speed;
  }
  const itemKey = (it) => it.type + ':' + (it.src || it.id);

  // las "láminas" del proyecto; sin "sections" se arman con images/videos/models/youtube
  function sectionsOf(p) {
    if (p.sections && p.sections.length) {
      return p.sections.map((s) => ({ ...s, items: (s.media || []).map(toItem).filter(Boolean) })).filter((s) => s.items.length);
    }
    const out = [];
    const imgs = (p.images || []).filter((src) => src !== p.cover).map((src) => ({ type: 'image', src }));
    if (imgs.length) out.push({ title: 'Galería', layout: 'collage', items: imgs });
    const vids = (p.videos || []).map((src) => ({ type: 'video', src }));
    if (vids.length) out.push({ title: 'Videos', layout: 'grande', items: vids });
    const mods = modelList(p).map((m) => ({ type: 'model', src: m.src, name: m.name }));
    if (mods.length) out.push({ title: 'Modelo 3D', layout: 'grande', items: mods });
    const yts = (p.youtube || []).map((url) => ({ type: 'youtube', id: youtubeId(url) })).filter((x) => x.id);
    if (yts.length) out.push({ title: 'Video', layout: 'grande', items: yts });
    return out;
  }

  // todo lo que se puede ver en grande con las flechas: portada + láminas (sin repetir)
  function mediaItems(p) {
    const items = [];
    const seen = new Set();
    const add = (it) => { if (it && !seen.has(itemKey(it))) { seen.add(itemKey(it)); items.push(it); } };
    if (p.cover) add({ type: 'image', src: p.cover });
    sectionsOf(p).forEach((s) => s.items.forEach(add));
    if (!items.length) items.push({ type: 'placeholder' });
    return items;
  }

  let viewer = null; // visor 3D abierto (se libera al cambiar de elemento o cerrar)
  function clearMedia() {
    if (viewer) { viewer.dispose(); viewer = null; }
    lbMedia.innerHTML = '';
  }

  function showItem(p, item) {
    clearMedia();

    if (item.type === 'model') {
      // visor propio (js/visor3d.js): FBX/GLB, con vista Sólido / Wireframe / Ambos
      if (window.Visor3D) viewer = window.Visor3D.mount(lbMedia, item.src, { name: item.name, animation: item.animation, rotate: item.rotate });
      else lbMedia.textContent = 'el visor 3D no se pudo cargar';
    } else if (item.type === 'image') {
      const img = new Image();
      img.src = item.src;
      img.alt = p.title;
      lbMedia.appendChild(img);
    } else if (item.type === 'youtube') {
      // youtube-nocookie: no guarda cookies hasta que el visitante le da play
      const frame = document.createElement('iframe');
      frame.src = `https://www.youtube-nocookie.com/embed/${item.id}?rel=0&modestbranding=1&playsinline=1`;
      frame.title = `Gameplay de ${p.title} en YouTube`;
      frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      lbMedia.appendChild(frame);
    } else if (item.type === 'video') {
      const video = document.createElement('video');
      video.src = item.src;
      video.controls = true;
      video.autoplay = true;
      video.muted = true;        // sin sonido para que el navegador permita la reproducción automática
      video.loop = true;
      video.playsInline = true;
      video.setAttribute('aria-label', `Video de ${p.title}`);
      if (item.poster) video.poster = item.poster;
      setSpeed(video, item);
      lbMedia.appendChild(video);
    } else {
      lbMedia.appendChild(photoPlaceholder());
    }
  }

  function renderProject(i, start = 0) {
    const p = projects[i];
    current = i;
    const items = mediaItems(p);

    lbTitle.textContent = p.title;
    lbMeta.textContent = [categories[p.category] || p.category, p.year].filter(Boolean).join(' · ');
    lbDesc.textContent = p.description || '';
    lbCredits.innerHTML = '';
    lbCredits.hidden = !(p.credits && p.credits.length);
    lbCredits.previousElementSibling.hidden = lbCredits.hidden; // título "Créditos"
    (p.credits || []).forEach((c) => {
      const li = document.createElement('li');
      li.innerHTML = '<span class="credits__name"></span><span class="credits__role mono"></span>';
      li.querySelector('.credits__name').textContent = c.name;
      li.querySelector('.credits__role').textContent = c.role || '';
      lbCredits.appendChild(li);
    });
    lbTools.innerHTML = '';
    (p.software || []).forEach((s) => {
      const li = document.createElement('li');
      li.textContent = s;
      lbTools.appendChild(li);
    });

    lbThumbs.innerHTML = '';
    if (items.length > 1) {
      items.forEach((item, n) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = n === 0 ? 'is-active' : '';
        const nth = items.slice(0, n + 1).filter((x) => x.type === item.type).length; // 1.ª imagen, 2.º video…
        b.setAttribute('aria-label', item.type === 'youtube' ? `Ver video de YouTube ${nth}` : item.type === 'model' ? `Ver modelo 3D${item.name ? ': ' + item.name : ''}` : item.type === 'video' ? `Ver video ${nth}` : `Ver imagen ${nth}`);
        if (item.type === 'image') {
          const img = new Image();
          img.src = item.src;
          img.alt = '';
          b.appendChild(img);
        } else if (item.type === 'youtube') {
          const img = new Image();
          img.src = `https://i.ytimg.com/vi/${item.id}/mqdefault.jpg`;
          img.alt = '';
          b.appendChild(img);
          b.insertAdjacentHTML('beforeend', '<span class="lb-play" aria-hidden="true">▶</span>');
        } else if (item.type === 'video' && item.poster) {
          // miniatura: la portada del video, con un ícono de "play" encima
          const img = new Image();
          img.src = item.poster;
          img.alt = '';
          b.appendChild(img);
          b.insertAdjacentHTML('beforeend', '<span class="lb-play" aria-hidden="true">▶</span>');
        } else if (item.type === 'video') {
          // miniatura: el primer cuadro del video, con un ícono de "play" encima
          const v = document.createElement('video');
          v.src = item.src + '#t=0.1';
          v.muted = true;
          v.preload = 'metadata';
          v.setAttribute('aria-hidden', 'true');
          b.appendChild(v);
          b.insertAdjacentHTML('beforeend', '<span class="lb-play" aria-hidden="true">▶</span>');
        } else {
          b.classList.add('lb-model');
          b.innerHTML = '<span class="lb-model__tag mono">3D</span><span class="lb-model__name"></span>';
          b.querySelector('.lb-model__name').textContent = item.name || 'modelo';
          b.title = item.name || 'Modelo 3D';
        }
        b.addEventListener('click', () => showIndex(n));
        lbThumbs.appendChild(b);
      });
    }
    curItems = items;
    showIndex(start);

    // las flechas recorren las fotos/videos/modelos de ESTE proyecto
    const multiple = items.length > 1;
    $('#lbPrev').hidden = !multiple;
    $('#lbNext').hidden = !multiple;
  }

  // muestra el elemento n del proyecto abierto y marca su miniatura
  let curItems = [];
  let curIndex = 0;
  function showIndex(n) {
    if (!curItems.length) return;
    curIndex = (n + curItems.length) % curItems.length; // da la vuelta al llegar al final
    const thumbs = [...lbThumbs.querySelectorAll('button')];
    thumbs.forEach((x, k) => x.classList.toggle('is-active', k === curIndex));
    if (thumbs[curIndex]) thumbs[curIndex].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    showItem(projects[current], curItems[curIndex]);
  }

  // visor en grande: se abre encima del pop-up, empezando en la foto que se tocó
  function openLightbox(i, start = 0) {
    lastFocus = document.activeElement;
    renderProject(i, start);
    lb.hidden = false;
    document.body.classList.add('is-locked');
    $('.lightbox__close', lb).focus();
  }

  function closeLightbox() {
    lb.hidden = true;
    clearMedia();
    if (pj.hidden) document.body.classList.remove('is-locked');
    current = -1;
    if (lastFocus) lastFocus.focus();
  }

  /* ---------------- Pop-up del proyecto (estilo presentación) ---------------- */
  const pj = $('#project');
  const pjSheet = $('#pjSheet');
  const pjBody = $('#pjBody');
  let pjIndex = -1;
  let pjFocus = null;
  let pjViewers = [];   // visores 3D abiertos dentro del pop-up
  let pjObserver = null;

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  // Posiciones del collage en una cuadrícula de 12 columnas: [columna, ancho, fila, alto].
  // Las fotos se enciman un poco, como en una lámina de Canva.
  const COLLAGE = {
    1: [[1, 12, 1, 7]],
    2: [[1, 7, 1, 4], [6, 7, 3, 4]],
    3: [[1, 5, 1, 3], [8, 5, 1, 3], [4, 6, 3, 4]],
    4: [[1, 4, 1, 3], [5, 4, 1, 3], [9, 4, 1, 3], [3, 8, 3, 5]]
  };
  // grupos de 3-4 fotos; si son muchas se arman varias láminas seguidas
  function chunk(items) {
    const groups = [];
    let rest = items.slice();
    while (rest.length) {
      const n = rest.length <= 4 ? rest.length : rest.length === 5 ? 3 : rest.length === 6 ? 3 : 4;
      groups.push(rest.slice(0, n));
      rest = rest.slice(n);
    }
    return groups;
  }

  function tileFor(p, item, index, opts = {}) {
    if (item.type === 'image') {
      const b = el('button', 'tile tile--img');
      b.type = 'button';
      b.setAttribute('aria-label', `Ver en grande: ${p.title}`);
      const img = new Image();
      img.src = item.src;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      if (opts.focus) img.style.objectPosition = opts.focus;
      b.appendChild(img);
      if (item.note) {
        // easter egg: el primer clic muestra un letrero; los siguientes abren la imagen en grande
        let shown = false;
        b.addEventListener('click', (e) => {
          if (shown) return openLightbox(pjIndex, index);
          shown = true;
          const sign = el('span', 'tile__note', item.note);
          sign.setAttribute('role', 'status');
          b.appendChild(sign);
          b.classList.add('is-shaking');   // pequeña sacudida de la foto
          b.addEventListener('animationend', () => b.classList.remove('is-shaking'), { once: true });
          setTimeout(() => sign.remove(), 3000);
        });
      } else {
        b.addEventListener('click', () => openLightbox(pjIndex, index));
      }
      return b;
    }
    if (item.type === 'video') {
      const box = el('div', 'tile tile--video');
      if (item.bg) box.style.background = item.bg;
      const v = document.createElement('video');
      v.src = item.src;
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.controls = true;
      // con portada no descarga nada hasta que se ve; sin portada baja sólo el principio
      v.preload = item.poster ? 'none' : 'metadata';
      if (item.poster) v.poster = item.poster;
      v.setAttribute('aria-label', `Video de ${p.title}`);
      v.dataset.autoplay = '1';   // se reproduce sólo mientras se ve en pantalla
      setSpeed(v, item);
      box.appendChild(v);
      return box;
    }
    if (item.type === 'youtube') {
      const box = el('div', 'tile tile--frame');
      const frame = document.createElement('iframe');
      frame.src = `https://www.youtube-nocookie.com/embed/${item.id}?rel=0&modestbranding=1&playsinline=1`;
      frame.title = `Video de ${p.title} en YouTube`;
      frame.loading = 'lazy';
      frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      box.appendChild(frame);
      return box;
    }
    if (item.type === 'model') {
      // el visor 3D se carga hasta que el visitante lo pide (pesa y usa la tarjeta de video)
      const box = el('div', 'tile tile--model');
      const start = el('button', 'tile__start');
      start.type = 'button';
      start.innerHTML = '<span class="tile__tag mono">3D</span><strong></strong><span class="mono">clic para cargar · sólido / wireframe</span>';
      start.querySelector('strong').textContent = item.name || 'Modelo 3D';
      start.addEventListener('click', () => {
        start.remove();
        if (window.Visor3D) pjViewers.push(window.Visor3D.mount(box, item.src, { name: item.name, animation: item.animation, rotate: item.rotate }));
        else box.textContent = 'el visor 3D no se pudo cargar';
      });
      box.appendChild(start);
      return box;
    }
    const ph = el('div', 'tile');
    ph.appendChild(photoPlaceholder());
    return ph;
  }

  function buildProject(i) {
    const p = projects[i];
    const items = mediaItems(p);
    const indexOf = (it) => Math.max(0, items.findIndex((x) => itemKey(x) === itemKey(it)));
    const sections = sectionsOf(p);
    const frag = document.createDocumentFragment();

    // ---- portada ----
    const intro = el('header', 'slide pj-intro');
    const top = el('div', 'pj-top mono');
    top.append(el('span', '', categories[p.category] || p.category), el('span', '', p.year || ''));
    const title = el('h2', 'pj-title', p.title);
    title.id = 'pjTitle';
    // el tamaño depende de la palabra más larga, para que nunca se parta a la mitad
    title.style.setProperty('--len', Math.max(6, ...p.title.split(/\s+/).map((w) => w.length)));
    intro.append(top, title);
    if (p.subtitle) intro.appendChild(el('p', 'pj-subtitle', p.subtitle));

    const grid = el('div', 'pj-intro__grid');
    const cover = p.cover ? tileFor(p, { type: 'image', src: p.cover, note: p.coverNote }, 0) : tileFor(p, { type: 'placeholder' }, 0);
    cover.classList.add('pj-cover');
    const info = el('div', 'pj-info');
    if (p.description) info.appendChild(el('p', 'pj-desc', p.description));
    if (p.software && p.software.length) {
      info.appendChild(el('h4', 'pj-label mono', 'Software'));
      const ul = el('ul', 'pj-chips');
      p.software.forEach((s) => ul.appendChild(el('li', '', s)));
      info.appendChild(ul);
    }
    if (p.links && p.links.length) {
      info.appendChild(el('h4', 'pj-label mono', 'Redes del proyecto'));
      const ul = el('ul', 'pj-links');
      p.links.forEach((l) => {
        const a = el('a', '');
        a.href = l.url;
        a.target = '_blank';
        a.rel = 'noopener';
        if (LINK_ICONS[l.icon]) a.insertAdjacentHTML('afterbegin', LINK_ICONS[l.icon]);
        a.appendChild(el('span', '', l.label || l.url));
        const li = el('li');
        li.appendChild(a);
        ul.appendChild(li);
      });
      info.appendChild(ul);
    }
    grid.append(cover, info);
    intro.appendChild(grid);
    frag.appendChild(intro);

    // ---- láminas ----
    sections.forEach((s, n) => {
      const layout = s.layout || 'collage';
      const slide = el('section', `slide slide--${layout}`);
      if (s.personaje) slide.dataset.personaje = '1';   // aquí entra Silentema (js/popup-character.js)
      const head = el('div', 'slide__head');
      head.appendChild(el('h3', 'slide__title', s.title || ''));
      slide.appendChild(head);

      const body = el('div', 'slide__body');
      if (s.text) body.appendChild(el('p', 'slide__text', s.text));

      if (layout === 'collage') {
        chunk(s.items).forEach((group, g) => {
          const c = el('div', 'collage');
          const pos = COLLAGE[group.length];
          group.forEach((it, k) => {
            let [col, w, row, h] = pos[k];
            if (g % 2 === 1) col = 14 - col - w; // una sí y una no, en espejo
            const t = tileFor(p, it, indexOf(it));
            t.style.setProperty('--c', `${col} / span ${w}`);
            t.style.setProperty('--r', `${row} / span ${h}`);
            t.style.zIndex = k + 1;
            c.appendChild(t);
          });
          body.appendChild(c);
        });
      } else {
        const wrap = el('div', `slide__media slide__media--${layout}`);
        s.items.forEach((it) => wrap.appendChild(tileFor(p, it, indexOf(it))));
        body.appendChild(wrap);
      }
      slide.appendChild(body);
      frag.appendChild(slide);
    });

    // ---- cierre: texto final y créditos, después de la última lámina ----
    const hasCredits = p.credits && p.credits.length;
    if (p.closing || hasCredits) {
      const outro = el('section', 'slide pj-outro');
      if (p.closing) outro.appendChild(el('p', 'pj-outro__text', p.closing));
      if (hasCredits) {
        const box = el('div', 'pj-outro__credits');
        box.appendChild(el('h4', 'pj-label mono', 'Créditos'));
        const ul = el('ul', 'pj-credits');
        p.credits.forEach((c) => {
          const li = el('li');
          li.append(el('span', '', c.name), el('span', 'mono', c.role || ''));
          ul.appendChild(li);
        });
        box.appendChild(ul);
        outro.appendChild(box);
      }
      frag.appendChild(outro);
    }

    // ---- siguiente proyecto ----
    const next = (i + 1) % projects.length;
    if (projects.length > 1) {
      const foot = el('button', 'slide pj-next');
      foot.type = 'button';
      foot.append(el('span', 'mono', 'siguiente proyecto →'), el('strong', '', projects[next].title));
      foot.addEventListener('click', () => openProject(next));
      frag.appendChild(foot);
    }
    return frag;
  }

  function clearProject() {
    pjViewers.forEach((v) => v && v.dispose && v.dispose());
    pjViewers = [];
    if (pjObserver) { pjObserver.disconnect(); pjObserver = null; }
    pjBody.querySelectorAll('video').forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); });
    pjBody.innerHTML = '';
  }

  function openProject(i) {
    if (pj.hidden) pjFocus = document.activeElement;
    clearProject();
    pjIndex = i;
    pjBody.appendChild(buildProject(i));
    pj.hidden = false;
    pj.scrollTop = 0;
    document.body.classList.add('is-locked');

    // las láminas aparecen al llegar a ellas; los videos se reproducen sólo mientras se ven
    pjObserver = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        const t = e.target;
        if (t.tagName === 'VIDEO') {
          if (e.isIntersecting) t.play().catch(() => {}); else t.pause();
        } else if (e.isIntersecting) {
          t.classList.add('is-in');
        }
      });
    }, { root: pj, threshold: 0.15 });
    pjBody.querySelectorAll('.slide, video[data-autoplay]').forEach((x) => pjObserver.observe(x));
    if (reduceMotion) pjBody.querySelectorAll('.slide').forEach((x) => x.classList.add('is-in'));

    $('.project__close', pj).focus({ preventScroll: true });
    if (window.PopupCharacter) window.PopupCharacter.open(pjBody);
  }

  function closeProject() {
    if (window.PopupCharacter) window.PopupCharacter.close();
    pj.hidden = true;
    clearProject();
    pjIndex = -1;
    document.body.classList.remove('is-locked');
    if (pjFocus) pjFocus.focus();
  }

  pj.addEventListener('click', (e) => { if (e.target.closest('[data-pclose]')) closeProject(); });
  document.addEventListener('keydown', (e) => {
    if (pj.hidden || !lb.hidden || e.defaultPrevented) return; // con el visor en grande abierto, el teclado es suyo
    if (e.key === 'Escape') closeProject();
    else if (e.key === 'Tab') { // mantener el foco dentro del pop-up
      const focusables = [...pj.querySelectorAll('button, [href], video, iframe')].filter((x) => x.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0], lastEl = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    }
  });

  function step(dir) {
    showIndex(curIndex + dir);
  }

  lb.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeLightbox(); });
  $('#lbPrev').addEventListener('click', () => step(-1));
  $('#lbNext').addEventListener('click', () => step(1));

  document.addEventListener('keydown', (e) => {
    if (lb.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closeLightbox(); } // sólo cierra la foto, no el pop-up
    else if (e.key === 'ArrowRight' && e.target.tagName !== 'VIDEO') step(1); // en un video, las flechas adelantan/atrasan
    else if (e.key === 'ArrowLeft' && e.target.tagName !== 'VIDEO') step(-1);
    else if (e.key === 'Tab') { // mantener el foco dentro del visor
      const focusables = [...lb.querySelectorAll('button:not([hidden]), [href]')];
      if (!focusables.length) return;
      const first = focusables[0], lastEl = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---------------- Aparición al hacer scroll ---------------- */
  document.querySelectorAll('.section__head, .about__photo, .about__text, .contact > *').forEach((el) => el.classList.add('reveal'));

  const revealer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      // pequeño escalonado entre elementos hermanos
      const siblings = [...el.parentElement.children].filter((c) => c.classList.contains('reveal'));
      el.style.transitionDelay = `${Math.min(siblings.indexOf(el), 5) * 70}ms`;
      el.classList.add('is-visible');
      revealer.unobserve(el);
      // al terminar, quitamos la clase para no interferir con los efectos hover
      setTimeout(() => { el.classList.remove('reveal', 'is-visible'); el.style.transitionDelay = ''; }, 1400);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.reveal').forEach((el) => revealer.observe(el));

  /* ---------------- Año en el pie ---------------- */
  $('#year').textContent = new Date().getFullYear();
})();
