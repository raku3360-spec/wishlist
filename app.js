(() => {
  'use strict';
  const KEY = 'wishlist.v1';
  const $ = s => document.querySelector(s);
  const yen = n => Number(n || 0).toLocaleString('ja-JP');
  const ICON = {
    check: '<svg viewBox="0 0 24 24"><path d="M4.500 12.500l5 5 10-11"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 7L4.500 11.500 9 16M5 11.500h9a5 5 0 0 1 0 10h-2"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20.500C5 15.500 3 12 3 9a4.500 4.500 0 0 1 9-1.200A4.500 4.500 0 0 1 21 9c0 3-2 6.500-9 11.500z"/></svg>'
  };

  let state = { items: [], mode: 0 };
  try { Object.assign(state, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
  let tab = 'want', editId = null, lv = 2, lastMoved = null, toastTimer;

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const inMode = it => state.mode === 0 || (state.mode === 1 ? it.level >= 2 : it.level === 3);
  const stars = n => '★'.repeat(n);
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- 描画 ---------- */
  function render() {
    const want = tab === 'want';
    const items = state.items.filter(i => i.done === !want);
    if (!want) items.sort((a, b) => (b.at || 0) - (a.at || 0));
    const sumTarget = want ? items.filter(inMode) : items;
    $('#sum').textContent = yen(sumTarget.reduce((s, i) => s + i.price, 0));
    document.querySelectorAll('#mode i').forEach((el, k) => {
      const lvl = k + 1;
      const on = !want || state.mode === 0 || (state.mode === 1 ? lvl >= 2 : lvl === 3);
      el.classList.toggle('off', !on);
    });
    document.body.className = 'tab-' + tab;
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));

    const list = $('#list');
    if (!items.length) { list.innerHTML = '<div class="empty">' + ICON[want ? 'heart' : 'check'] + '</div>'; return; }
    list.innerHTML = items.map(it => `
      <div class="row ${want ? '' : 'done'} ${want && !inMode(it) ? 'dim' : ''}" data-id="${it.id}">
        ${want ? '<div class="bg">' + ICON.check + '</div>' : ''}
        <div class="card hand">
          <div class="name">${esc(it.name)}</div>
          <div class="meta"><div class="price">¥${yen(it.price)}</div><div class="stars">${stars(it.level)}</div></div>
          ${want ? '' : `<div class="done-actions"><button data-act="restore" aria-label="戻す">${ICON.undo}</button><button data-act="remove" aria-label="削除">${ICON.trash}</button></div>`}
        </div>
      </div>`).join('');
  }

  /* ---------- 合計タップでモード切替 ---------- */
  $('#total').addEventListener('click', () => {
    if (tab !== 'want') return;
    state.mode = (state.mode + 1) % 3; save(); render();
  });

  /* ---------- タブ ---------- */
  $('#tabs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    tab = b.dataset.tab; $('#list').scrollTop = 0; render();
  });

  /* ---------- モーダル ---------- */
  function setLv(n) { lv = n; document.querySelectorAll('#levels button').forEach(b => b.classList.toggle('on', +b.dataset.lv === n)); }
  function openSheet(id) {
    editId = id || null;
    const it = state.items.find(i => i.id === id);
    $('#fName').value = it ? it.name : '';
    $('#fPrice').value = it ? it.price : '';
    setLv(it ? it.level : 2);
    document.querySelector('.actions').classList.toggle('new', !it);
    $('#sheetWrap').hidden = false;
    if (!it) setTimeout(() => $('#fName').focus(), 260);
  }
  const closeSheet = () => { $('#sheetWrap').hidden = true; document.activeElement && document.activeElement.blur(); };
  $('#fab').addEventListener('click', () => openSheet());
  $('#scrim').addEventListener('click', closeSheet);
  $('#levels').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setLv(+b.dataset.lv); });
  $('#sheet').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('#fName').value.trim();
    if (!name) { $('#fName').focus(); return; }
    const price = Math.max(0, Math.round(+$('#fPrice').value || 0));
    if (editId) Object.assign(state.items.find(i => i.id === editId), { name, price, level: lv });
    else state.items.unshift({ id: uid(), name, price, level: lv, done: false });
    save(); closeSheet(); render();
  });
  $('#del').addEventListener('click', () => {
    state.items = state.items.filter(i => i.id !== editId); save(); closeSheet(); render();
  });

  /* ---------- トースト ---------- */
  function toast(html, ms = 4000) {
    $('#toastMsg').innerHTML = html; $('#toast').hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('#toast').hidden = true; lastMoved = null; }, ms);
  }
  $('#undo').addEventListener('click', () => {
    const it = state.items.find(i => i.id === lastMoved);
    if (it) { it.done = false; delete it.at; save(); render(); }
    $('#toast').hidden = true; lastMoved = null;
  });

  /* ---------- スワイプ & タップ ---------- */
  const list = $('#list');
  let drag = null;
  const THRESH = 90;

  list.addEventListener('pointerdown', e => {
    const card = e.target.closest('.row:not(.done) .card'); if (!card) return;
    drag = { card, row: card.parentElement, x: e.clientX, y: e.clientY, dx: 0, active: false, id: e.pointerId };
  });
  list.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.active) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
      if (dx > 8 && Math.abs(dx) > Math.abs(dy)) { drag.active = true; drag.card.classList.remove('snap'); try { drag.card.setPointerCapture(e.pointerId); } catch (_) {} }
      else return;
    }
    drag.dx = Math.max(0, dx);
    drag.card.style.transform = `translateX(${drag.dx}px)`;
    drag.row.classList.toggle('ready', drag.dx >= THRESH);
  });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.active) {
      if (e.type === 'pointerup' && Math.abs(e.clientX - d.x) < 8 && Math.abs(e.clientY - d.y) < 8) openSheet(d.row.dataset.id);
      return;
    }
    d.card.classList.add('snap');
    if (e.type === 'pointerup' && d.dx >= THRESH) {
      d.card.style.transform = 'translateX(110%)'; d.card.style.opacity = 0;
      const id = d.row.dataset.id;
      setTimeout(() => d.row.classList.add('gone'), 120);
      setTimeout(() => {
        const it = state.items.find(i => i.id === id);
        it.done = true; it.at = Date.now(); lastMoved = id; save(); render();
        toast(esc(it.name));
      }, 400);
      if (navigator.vibrate) navigator.vibrate(12);
    } else { d.card.style.transform = ''; d.row.classList.remove('ready'); }
  };
  list.addEventListener('pointerup', end);
  list.addEventListener('pointercancel', end);

  /* ---------- 購入済みの操作 ---------- */
  list.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const id = b.closest('.row').dataset.id;
    if (b.dataset.act === 'restore') { const it = state.items.find(i => i.id === id); it.done = false; delete it.at; }
    else state.items = state.items.filter(i => i.id !== id);
    save(); render();
  });

  render();
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js'));
})();
