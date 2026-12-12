// C.IQ test build – single page app, data kept in localStorage.
(function () {
  const { costPerUnit, unitFor, lineTotals, sumTotals, num, fmt } = window.Calc;

  // ---------- auth ----------
  const user = JSON.parse(localStorage.getItem('ciq.user') || 'null');
  if (!user) { location.replace('login.html'); return; }
  document.getElementById('userName').textContent = user.name;
  document.getElementById('logout').onclick = () => { localStorage.removeItem('ciq.user'); location.href = 'index.html'; };

  // ---------- store ----------
  const KEY_ING = 'ciq.ingredients', KEY_EV = 'ciq.events';
  const VAT_CODES = [{ code: 'STKVAT01', rate: 15 }, { code: 'STKVAT02', rate: 0 }];
  const TYPES = ['Food', 'Drinks', 'Cleaning', 'Disposables', 'Packaging'];
  const FREE_TYPES = ['Food', 'Drinks', 'Staffing', 'Transport', 'Equipment hire', 'Decor', 'Other'];
  const FREE_SOURCES = ['Own', 'Purchased', 'Outsourced'];

  const seed = () => window.SEED_INGREDIENTS.map(i => ({ ...i, source: /house recipe/i.test(i.item) ? 'Produced' : 'Purchased' }));
  let ingredients = JSON.parse(localStorage.getItem(KEY_ING) || 'null') || seed();
  let events = JSON.parse(localStorage.getItem(KEY_EV) || '[]');
  const saveIng = () => localStorage.setItem(KEY_ING, JSON.stringify(ingredients));
  const saveEv = () => localStorage.setItem(KEY_EV, JSON.stringify(events));
  saveIng();

  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const attrs = i => `${trimNum(i.packQty)} ${i.uom} ${i.unitType}`;
  const trimNum = n => (n == null ? '' : String(+Number(n).toFixed(3)));
  const vatOpts = sel => VAT_CODES.map(v => `<option value="${v.rate}" ${+sel === v.rate ? 'selected' : ''}>${v.rate}%</option>`).join('');
  const typeClass = t => 'tag tag-' + String(t).toLowerCase().replace(/[^a-z]/g, '');

  // ---------- router ----------
  const view = document.getElementById('view');
  // Event edits are kept in memory until "Save event" is pressed.
  let dirty = null, lastHash = location.hash; // dirty = id of event with unsaved changes
  function markDirty(ev) {
    dirty = ev.id;
    const st = document.getElementById('saveState');
    if (st) { st.textContent = 'Unsaved changes'; st.className = 'save-state unsaved'; }
  }
  function saveEvent(ev) {
    ev.savedAt = new Date().toISOString();
    saveEv(); dirty = null;
    const st = document.getElementById('saveState');
    if (st) { st.textContent = 'Saved ' + new Date(ev.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); st.className = 'save-state saved'; }
  }
  window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  function route() {
    if (dirty && location.hash !== '#/event/' + dirty) {
      const target = location.hash, id = dirty;
      history.replaceState(null, '', '#/event/' + id);
      askConfirm('This event has unsaved changes. Save them before leaving?', 'Save and leave', () => {
        saveEvent(events.find(e => e.id === id)); location.hash = target;
      }, 'Leave without saving', () => {
        events = JSON.parse(localStorage.getItem(KEY_EV) || '[]'); dirty = null; location.hash = target;
      });
      return;
    }
    lastHash = location.hash;
    const h = location.hash.replace(/^#\/?/, '') || 'events';
    const [page, id] = h.split('/');
    document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === page));
    if (page === 'admin') return renderAdmin();
    if (page === 'event' && id) return renderEvent(id);
    return renderEvents();
  }
  window.addEventListener('hashchange', route);

  // ---------- modal ----------
  const modal = document.getElementById('modal');
  const openModal = html => { document.getElementById('modalBody').innerHTML = html; modal.hidden = false; };
  const closeModal = () => { modal.hidden = true; };
  document.getElementById('modalClose').onclick = closeModal;
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  function askConfirm(msg, yes, onYes, alt, onAlt) {
    openModal(`<h2>Please confirm</h2><p>${esc(msg)}</p><div class="form-actions"><button class="btn btn-outline" id="cNo">Cancel</button>${alt ? `<button class="btn btn-outline" id="cAlt">${esc(alt)}</button>` : ''}<button class="btn btn-orange" id="cYes">${esc(yes)}</button></div>`);
    document.getElementById('cNo').onclick = closeModal;
    if (alt) document.getElementById('cAlt').onclick = () => { closeModal(); onAlt(); };
    document.getElementById('cYes').onclick = () => { closeModal(); onYes(); };
  }

  // ================= EVENTS LIST =================
  let evQ = '';
  function renderEvents() {
    const rows = events.map(ev => ({ ev, t: eventTotals(ev) })).map(r => ({ ...r, pr: profitOf(r.t) }));
    const all = sumTotals(rows.map(r => r.t)), apr = profitOf(all);
    const saved = ev => (ev.savedAt ? new Date(ev.savedAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
    const dateTxt = d => (d ? new Date(d + 'T00:00').toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
    const tile = (l, v, cls = '') => `<div class="tile ${cls}"><small>${l}</small><b>${v}</b></div>`;
    view.innerHTML = `
      <div class="page-head"><h1>Events</h1><button class="btn btn-orange" id="newEv">+ New Event</button></div>
      ${events.length ? `
      <div class="tiles">
        ${tile('Events', events.length)}${tile('Total cost (Incl. VAT)', fmt(all.totalPaid))}${tile('Total charge (Incl. VAT)', fmt(all.chargeTotal))}
        ${tile('Profit (Excl. VAT)', fmt(apr.p), apr.cls)}${tile('Profit % of net charge', pctText(apr), apr.cls)}
      </div>
      <div class="card">
        <div class="filters"><input id="evq" placeholder="🔍  Search event or client…" value="${esc(evQ)}"><span class="muted">Click an event to open it.</span></div>
        <div class="table-wrap"><table class="list ev-list"><thead><tr>
          <th>Event</th><th>Date</th><th>Client</th><th class="r">Master items</th><th class="r">Free text items</th>
          <th class="r">Total cost (Incl. VAT)</th><th class="r">Total charge (Incl. VAT)</th><th class="r">Net charge (Excl. VAT)</th>
          <th class="r">Profit (Excl. VAT)</th><th class="r">Profit %</th><th>Last saved</th><th></th></tr></thead><tbody>
          ${rows.map(({ ev, t, pr }) => `<tr class="click" data-id="${ev.id}" data-s="${esc((ev.name + ' ' + ev.client).toLowerCase())}">
            <td><a class="ev-link" href="#/event/${ev.id}">${esc(ev.name)}</a></td><td>${dateTxt(ev.date)}</td><td>${esc(ev.client) || '—'}</td>
            <td class="r">${ev.master.length}</td><td class="r">${ev.free.length}</td>
            <td class="r">${fmt(t.totalPaid)}</td><td class="r">${fmt(t.chargeTotal)}</td><td class="r">${fmt(t.netCharge)}</td>
            <td class="r">${fmt(pr.p)}</td><td class="r"><span class="profit ${pr.cls}">${pctText(pr)}</span></td><td>${saved(ev)}</td>
            <td class="r"><button class="link-btn danger" data-del="${ev.id}">Delete</button></td></tr>`).join('')}
        </tbody></table></div>
      </div>` : `<div class="card"><p class="empty">No events yet. Create your first event to start adding line items.</p></div>`}`;
    document.getElementById('newEv').onclick = newEventModal;
    const q = document.getElementById('evq');
    const filter = () => view.querySelectorAll('tr.click').forEach(tr => { tr.hidden = !!evQ && !tr.dataset.s.includes(evQ.toLowerCase()); });
    if (q) { q.oninput = () => { evQ = q.value; filter(); }; filter(); }
    view.querySelectorAll('tr.click').forEach(tr => tr.onclick = e => {
      if (e.target.dataset.del) {
        const delId = e.target.dataset.del;
        askConfirm('Delete this event?', 'Delete', () => { events = events.filter(x => x.id !== delId); saveEv(); renderEvents(); });
        return;
      }
      location.hash = '#/event/' + tr.dataset.id;
    });
  }

  function newEventModal() {
    openModal(`<h2>New Event</h2>
      <form id="evForm" class="form-grid">
        <label class="span2">Event name *<input name="name" required placeholder="e.g. Lunch buffet – Smith wedding"></label>
        <label>Date<input name="date" type="date"></label>
        <label>Client<input name="client"></label>
        <div class="span2 form-actions"><button type="button" class="btn btn-outline" id="cancel">Cancel</button><button class="btn btn-orange">Create event</button></div>
      </form>`);
    document.getElementById('cancel').onclick = closeModal;
    document.getElementById('evForm').onsubmit = e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const ev = { id: uid('ev'), name: f.name.trim(), date: f.date, client: f.client.trim(), master: [], free: [], savedAt: new Date().toISOString() };
      events.unshift(ev); saveEv(); closeModal();
      location.hash = '#/event/' + ev.id;
    };
  }

  // ================= EVENT SCREEN =================
  function masterCalc(l) {
    const cpu = costPerUnit(num(l.cost), l.snap.packQty, l.snap.uom);
    const y = l.portion ? l.snap.yields[l.portion] : null;
    const qty = num(l.qty);
    return { cpu, unit: unitFor(l.snap.uom, l.snap.unitType), portions: y != null && qty != null ? y * qty : null, ...lineTotals({ ...l, cpu }) };
  }
  const freeCalc = l => lineTotals({ ...l, cpu: num(l.cpu) });
  function eventTotals(ev) {
    return sumTotals([...ev.master.map(masterCalc), ...ev.free.map(freeCalc)]);
  }

  const openState = {}; // remembers which accordions are open per event
  function renderEvent(id) {
    const ev = events.find(e => e.id === id);
    if (!ev) { view.innerHTML = '<p class="empty">Event not found. <a href="#/events">Back to events</a></p>'; return; }
    const os = openState[id] ||= { li: true, master: true, free: true };

    view.innerHTML = `
      <div class="event-bar">
        <div class="crumbs"><a href="#/events">Events</a> › ${esc(ev.name)}</div>
        <div class="save-wrap"><span id="saveState" class="save-state ${dirty === ev.id ? 'unsaved' : 'saved'}">${dirty === ev.id ? 'Unsaved changes' : ev.savedAt ? 'Saved ' + new Date(ev.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Saved'}</span>
        <button class="btn btn-orange" id="saveEv">Save event</button></div>
      </div>
      <div class="event-head card">
        <label>Event name<input data-ev="name" value="${esc(ev.name)}"></label>
        <label>Date<input type="date" data-ev="date" value="${esc(ev.date)}"></label>
        <label>Client<input data-ev="client" value="${esc(ev.client)}"></label>
      </div>

      <section class="acc acc-l1 ${os.li ? 'open' : ''}" data-acc="li">
        <header class="acc-head"><div><h2>Line Items</h2><p>Products and services for this event.</p></div><span class="chev"></span></header>
        <div class="acc-body">

          <section class="acc acc-l2 ${os.master ? 'open' : ''}" data-acc="master">
            <header class="acc-head"><div><h3><span class="pill">#10</span> Master Line Items</h3><p>Pick line items from your Master list (Super Admin). Quantities, costs and charges are entered per line item.</p></div><span class="chev"></span></header>
            <div class="acc-body">
              <p class="disclaimer"><b>Disclaimer:</b> The user is solely responsible for ensuring that all Master Line Item information is accurate, complete and kept up to date.</p>
              <div class="smart-search">
                <input id="ms" placeholder="🔍  Smart search: type an ID or item name, e.g. hake, CAK-B, juice…" autocomplete="off">
                <ul id="msList" class="ss-list" hidden></ul>
              </div>
              <div class="table-wrap">${masterTable(ev)}</div>
              <div class="add-master" id="addMasterBox" hidden>
                <div class="smart-search">
                  <input id="ms2" placeholder="Type to find a Master line item: ID or item name…" autocomplete="off">
                  <ul id="ms2List" class="ss-list" hidden></ul>
                </div>
                <button class="btn btn-outline" id="ms2Cancel">Cancel</button>
              </div>
              <button class="btn btn-link" id="addMaster">+ Add Master Line Item</button>
            </div>
          </section>

          <section class="acc acc-l2 ${os.free ? 'open' : ''}" data-acc="free">
            <header class="acc-head"><div><h3><span class="pill">#11</span> Free Text Line Items</h3><p>Add your own items, such as staffing, transport or other costs. These stay on this event and are not added to the Master list.</p></div><span class="chev"></span></header>
            <div class="acc-body">
              <div class="table-wrap">${freeTable(ev)}</div>
              <button class="btn btn-link" id="addFree">+ Add Free Text Line Item</button>
            </div>
          </section>

        </div>
      </section>

      <div class="event-total card" id="evTotal"></div>`;

    // header fields
    view.querySelectorAll('[data-ev]').forEach(inp => inp.oninput = () => { ev[inp.dataset.ev] = inp.value; markDirty(ev); });
    // accordions
    view.querySelectorAll('.acc-head').forEach(h => h.onclick = () => {
      const sec = h.parentElement; sec.classList.toggle('open'); os[sec.dataset.acc] = sec.classList.contains('open');
    });

    document.getElementById('saveEv').onclick = () => saveEvent(ev);
    bindSmartSearch(ev, 'ms', 'msList');
    bindSmartSearch(ev, 'ms2', 'ms2List');
    document.getElementById('addMaster').onclick = () => {
      const box = document.getElementById('addMasterBox');
      box.hidden = false; document.getElementById('ms2').focus();
    };
    document.getElementById('ms2Cancel').onclick = () => { document.getElementById('addMasterBox').hidden = true; };
    bindTable(ev, 'master');
    bindTable(ev, 'free');
    document.getElementById('addFree').onclick = () => {
      ev.free.push({ id: uid('fl'), type: 'Other', source: 'Own', item: '', unit: 'each', cpu: '', qty: 1, costVat: 15, chargeVat: 15, chargeMode: 'unit', chargeUnit: '', chargeTotal: '' });
      markDirty(ev); renderEvent(id);
      const rows = view.querySelectorAll('#tbl-free tbody tr.line');
      rows[rows.length - 1]?.querySelector('[data-f="item"]')?.focus();
    };
    updateTotals(ev);
  }

  const colGroups = `
    <tr class="groups"><th colspan="4" class="g-item">ITEM</th><th colspan="4" class="g-qty">LINE ITEM QTY</th><th colspan="5" class="g-cost">COST</th><th colspan="5" class="g-charge">CHARGE · BEFORE DISCOUNT</th><th></th></tr>`;

  function masterTable(ev) {
    return `<table class="lines" id="tbl-master"><thead>${colGroups}
      <tr><th>Type<small>+ Source</small></th><th>Item</th><th>Product Attributes<small>Qty · UoM · Type</small></th><th>Portion Size<small>Size + yield from Master</small></th>
      <th>Purchase / Produced Cost (Incl. VAT)<small>from Master · editable</small></th><th>Qty<small>used – typed</small></th><th>Unit<small>from Master</small></th><th>Qty Portions<small>Yield × Qty</small></th>
      <th>Cost VAT Code</th><th>Cost per Unit (Incl. VAT)</th><th>Total Paid for all Qty (Incl. VAT)</th><th>VAT Claimable</th><th>Net Cost (Excl. VAT)</th>
      <th>Charge VAT Code</th><th>Charge per Unit (Incl. VAT)</th><th>or Total Charge for all Qty (Incl. VAT)</th><th>VAT on Charge</th><th>Net Charge (Excl. VAT)</th><th></th></tr></thead>
      <tbody>${ev.master.length ? ev.master.map(masterRow).join('') : `<tr><td colspan="19" class="empty">No master line items yet. Use the smart search above to add one.</td></tr>`}</tbody>
      <tfoot><tr><td colspan="19" class="tfoot" data-tot="master"></td></tr></tfoot></table>`;
  }

  function masterRow(l) {
    const s = l.snap, y = s.yields || {};
    const hasYield = ['Small', 'Medium', 'Large'].some(k => y[k] != null);
    const yOpts = hasYield
      ? `<option value="">— no size</option>` + ['Small', 'Medium', 'Large'].map(k => y[k] != null ? `<option value="${k}" ${l.portion === k ? 'selected' : ''}>${k} ${trimNum(y[k])}</option>` : '').join('')
      : `<option value="">— no yield</option>`;
    return `<tr class="line" data-id="${l.id}">
      <td><span class="${typeClass(s.type)}">${esc(s.type)}</span><small>${esc(s.source)}</small></td>
      <td class="item-cell"><b>${esc(s.item)}</b><small>${esc(s.id)} · from Master</small></td>
      <td><span class="ro">${esc(attrs(s))}</span></td>
      <td><select data-f="portion" ${hasYield ? '' : 'disabled'}>${yOpts}</select></td>
      <td><input class="in" type="number" step="0.01" min="0" data-f="cost" value="${esc(l.cost)}"></td>
      <td><input class="in qty" type="number" step="any" min="0" data-f="qty" value="${esc(l.qty)}"></td>
      <td><span class="ro" data-c="unit"></span></td>
      <td><span class="ro" data-c="portions"></span></td>
      <td><select data-f="costVat">${vatOpts(l.costVat)}</select></td>
      ${calcCells()}
      <td><button class="icon-btn" data-del title="Remove line">🗑</button></td></tr>`;
  }

  function freeTable(ev) {
    return `<table class="lines" id="tbl-free"><thead>${colGroups.replace('colspan="4" class="g-qty"', 'colspan="4" class="g-qty"')}
      <tr><th>Type</th><th>Item</th><th>Source</th><th>Notes</th>
      <th>Cost per Unit (Incl. VAT)<small>typed</small></th><th>Qty<small>typed</small></th><th>Unit<small>typed</small></th><th></th>
      <th>Cost VAT Code</th><th>Cost per Unit (Incl. VAT)</th><th>Total Paid for all Qty (Incl. VAT)</th><th>VAT Claimable</th><th>Net Cost (Excl. VAT)</th>
      <th>Charge VAT Code</th><th>Charge per Unit (Incl. VAT)</th><th>or Total Charge for all Qty (Incl. VAT)</th><th>VAT on Charge</th><th>Net Charge (Excl. VAT)</th><th></th></tr></thead>
      <tbody>${ev.free.length ? ev.free.map(freeRow).join('') : `<tr><td colspan="19" class="empty">No free text line items yet.</td></tr>`}</tbody>
      <tfoot><tr><td colspan="19" class="tfoot" data-tot="free"></td></tr></tfoot></table>`;
  }

  function freeRow(l) {
    const opt = (list, v) => list.map(x => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join('');
    return `<tr class="line" data-id="${l.id}">
      <td><select data-f="type">${opt(FREE_TYPES, l.type)}</select></td>
      <td><input class="in wide" data-f="item" value="${esc(l.item)}" placeholder="e.g. Waitron – 6 hrs"></td>
      <td><select data-f="source">${opt(FREE_SOURCES, l.source)}</select></td>
      <td><input class="in" data-f="notes" value="${esc(l.notes || '')}" placeholder="optional"></td>
      <td><input class="in" type="number" step="0.01" min="0" data-f="cpu" value="${esc(l.cpu)}"></td>
      <td><input class="in qty" type="number" step="any" min="0" data-f="qty" value="${esc(l.qty)}"></td>
      <td><input class="in short" data-f="unit" value="${esc(l.unit)}"></td>
      <td></td>
      <td><select data-f="costVat">${vatOpts(l.costVat)}</select></td>
      ${calcCells()}
      <td><button class="icon-btn" data-del title="Remove line">🗑</button></td></tr>`;
  }

  const calcCells = () => `
      <td><span class="ro" data-c="cpu"></span></td>
      <td><span class="ro" data-c="totalPaid"></span></td>
      <td><span class="ro vat" data-c="vatClaimable"></span></td>
      <td><span class="ro" data-c="netCost"></span></td>
      <td><select data-f="chargeVat">${vatOpts(15)}</select></td>
      <td><input class="in charge" type="number" step="0.01" min="0" data-f="chargeUnit"></td>
      <td><input class="in charge" type="number" step="0.01" min="0" data-f="chargeTotal"></td>
      <td><span class="ro vat" data-c="vatOnCharge"></span></td>
      <td><span class="ro" data-c="netCharge"></span></td>`;

  function bindTable(ev, kind) {
    const tbl = document.getElementById('tbl-' + kind);
    const list = ev[kind];
    tbl.querySelectorAll('tr.line').forEach(tr => {
      const l = list.find(x => x.id === tr.dataset.id);
      tr.querySelector('[data-f="chargeVat"]').value = String(l.chargeVat);
      paintRow(tr, l, kind, true);
      tr.querySelectorAll('[data-f]').forEach(inp => {
        const ev2 = inp.tagName === 'SELECT' ? 'change' : 'input';
        inp.addEventListener(ev2, () => {
          const f = inp.dataset.f;
          if (f === 'chargeUnit' || f === 'chargeTotal') {
            l.chargeMode = f === 'chargeUnit' ? 'unit' : 'total';
            l[f] = inp.value;
          } else if (f === 'costVat' || f === 'chargeVat') l[f] = +inp.value;
          else l[f] = inp.value;
          markDirty(ev); paintRow(tr, l, kind, false); updateTotals(ev);
        });
      });
      tr.querySelector('[data-del]').onclick = () => {
        ev[kind] = ev[kind].filter(x => x.id !== l.id); markDirty(ev); renderEvent(ev.id);
      };
    });
  }

  function paintRow(tr, l, kind, initial) {
    const c = kind === 'master' ? masterCalc(l) : { cpu: num(l.cpu), ...freeCalc(l) };
    const set = (k, v) => { const el = tr.querySelector(`[data-c="${k}"]`); if (el) el.textContent = v; };
    set('unit', c.unit ?? '');
    set('portions', c.portions != null ? trimNum(c.portions) : '—');
    ['cpu', 'totalPaid', 'vatClaimable', 'netCost', 'vatOnCharge', 'netCharge'].forEach(k => set(k, fmt(c[k])));
    // keep the "other" charge field in step with the one the user typed
    const cu = tr.querySelector('[data-f="chargeUnit"]'), ct = tr.querySelector('[data-f="chargeTotal"]');
    const unitMode = l.chargeMode !== 'total';
    if (initial || !unitMode) { if (document.activeElement !== cu) cu.value = c.chargeUnit != null ? round2(c.chargeUnit) : ''; }
    if (initial || unitMode) { if (document.activeElement !== ct) ct.value = c.chargeTotal != null ? round2(c.chargeTotal) : ''; }
    cu.classList.toggle('typed', unitMode); ct.classList.toggle('typed', !unitMode);
    const costIn = tr.querySelector('[data-f="cost"], [data-f="cpu"]');
    costIn.classList.toggle('missing', num(costIn.value) == null);
  }
  const round2 = v => (Math.round(v * 100) / 100).toFixed(2);

  // Profit = Net charge − Net cost (both Excl. VAT). Profit % = Profit ÷ Net charge.
  // Colours: green at/above Target 40%, amber at/above Minimum 25%, red below both.
  const TARGET_PROFIT = 40, MIN_PROFIT = 25;
  function profitOf(t) {
    const p = t.netCharge - t.netCost;
    const pct = t.netCharge > 0 ? p / t.netCharge * 100 : null;
    const cls = pct == null ? (p < 0 ? 'red' : '') : pct >= TARGET_PROFIT ? 'green' : pct >= MIN_PROFIT ? 'amber' : 'red';
    return { p, pct, cls };
  }
  const pctText = pr => (pr.pct == null ? '—' : pr.pct.toFixed(1) + '%');
  function totalsLine(label, t) {
    const pr = profitOf(t);
    return `<b>${label}:</b> Total cost (Incl. VAT) <b>${fmt(t.totalPaid)}</b> · VAT claimable <b>${fmt(t.vatClaimable)}</b> · Net cost (Excl. VAT) <b>${fmt(t.netCost)}</b>
      <span class="sep">|</span> Total charge (Incl. VAT) <b>${fmt(t.chargeTotal)}</b> · VAT on charge <b>${fmt(t.vatOnCharge)}</b> · Net charge (Excl. VAT) <b>${fmt(t.netCharge)}</b>
      <span class="sep">|</span> Profit (Excl. VAT) <b>${fmt(pr.p)}</b> <span class="profit ${pr.cls}">${pctText(pr)}</span>`;
  }

  function updateTotals(ev) {
    const tm = sumTotals(ev.master.map(masterCalc)), tf = sumTotals(ev.free.map(freeCalc)), all = eventTotals(ev);
    const m = view.querySelector('[data-tot="master"]'), f = view.querySelector('[data-tot="free"]');
    if (m) m.innerHTML = totalsLine('Master Line Items TOTALS', tm);
    if (f) f.innerHTML = totalsLine('Free Text Line Items TOTALS', tf);
    const box = (l, v) => `<div><small>${l}</small><b>${fmt(v)}</b></div>`;
    document.getElementById('evTotal').innerHTML = `<h3>Event total – ${esc(ev.name)}</h3><div class="tot-grid">
      ${box('Total cost (Incl. VAT)', all.totalPaid)}${box('VAT claimable', all.vatClaimable)}${box('Net cost (Excl. VAT)', all.netCost)}
      ${box('Total charge (Incl. VAT)', all.chargeTotal)}${box('VAT on charge', all.vatOnCharge)}${box('Net charge (Excl. VAT)', all.netCharge)}</div>
      <div class="profit-line ${profitOf(all).cls}"><div><small>Event profit (Excl. VAT)</small><b>${fmt(profitOf(all).p)}</b></div>
      <div><small>Profit % of net charge</small><b>${pctText(profitOf(all))}</b></div>
      <p>Profit = Net charge − Net cost. Green at or above ${TARGET_PROFIT}% target, amber at or above ${MIN_PROFIT}% minimum, red below both.</p></div>`;
  }

  // ---------- smart search ----------
  function searchIngredients(q) {
    const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];
    return ingredients
      .filter(i => i.status === 'Active')
      .map(i => {
        const hay = `${i.id} ${i.item} ${i.brand || ''} ${i.category} ${i.type}`.toLowerCase();
        if (!tokens.every(t => hay.includes(t))) return null;
        const name = i.item.toLowerCase(), id = i.id.toLowerCase();
        let score = 0;
        if (name.startsWith(tokens[0]) || id.startsWith(tokens[0])) score += 10;
        if (name.split(/[^a-z]+/).some(w => w.startsWith(tokens[0]))) score += 5;
        return { i, score };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score || a.i.item.localeCompare(b.i.item))
      .slice(0, 10).map(x => x.i);
  }

  function highlight(text, q) {
    let out = esc(text);
    q.split(/\s+/).filter(Boolean).forEach(t => {
      out = out.replace(new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>');
    });
    return out;
  }

  function bindSmartSearch(ev, inputId, listId) {
    const input = document.getElementById(inputId), list = document.getElementById(listId);
    let results = [], active = 0;
    const draw = () => {
      const q = input.value.trim();
      results = searchIngredients(q);
      active = 0;
      if (!q) { list.hidden = true; return; }
      list.innerHTML = results.length ? results.map((i, n) => `<li data-n="${n}" class="${n === active ? 'active' : ''}">
          <span class="ss-id">${highlight(i.id, q)}</span><span class="ss-item">${highlight(i.item, q)}</span>
          <span class="ss-attr">${esc(attrs(i))}</span><span class="${typeClass(i.type)}">${esc(i.type)}</span><span class="ss-cost">${fmt(i.cost)}</span></li>`).join('')
        : `<li class="none">No match in your Master list. Add it in Super Admin, or use Free Text Line Items.</li>`;
      list.hidden = false;
    };
    const pick = n => {
      const i = results[n]; if (!i) return;
      ev.master.push({ id: uid('ml'), ingId: i.id, snap: JSON.parse(JSON.stringify(i)), cost: i.cost, qty: '', portion: '', costVat: i.costVat, chargeVat: i.chargeVat, chargeMode: 'unit', chargeUnit: '', chargeTotal: '' });
      markDirty(ev); renderEvent(ev.id);
      const rows = view.querySelectorAll('#tbl-master tbody tr.line');
      rows[rows.length - 1]?.querySelector('[data-f="qty"]')?.focus();
    };
    input.oninput = draw;
    input.onkeydown = e => {
      if (list.hidden || !results.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
        list.querySelectorAll('li').forEach((li, n) => li.classList.toggle('active', n === active));
      } else if (e.key === 'Enter') { e.preventDefault(); pick(active); }
      else if (e.key === 'Escape') list.hidden = true;
    };
    list.onmousedown = e => { const li = e.target.closest('li[data-n]'); if (li) { e.preventDefault(); pick(+li.dataset.n); } };
    input.onblur = () => setTimeout(() => { list.hidden = true; }, 100);
    input.onfocus = () => { if (input.value.trim()) draw(); };
  }

  // ================= SUPER ADMIN =================
  let adminQ = '', adminType = '';
  function renderAdmin() {
    view.innerHTML = `
      <div class="page-head"><h1>Super Admin</h1></div>
      <section class="card lookup">
        <div class="lookup-head">
          <div><h2>Ingredients lookup</h2><p class="muted">The Master list that event line items are picked from. Loaded from 8.1_EXAMPLES_05Dec-A.xlsx.</p></div>
          <div class="lookup-actions"><button class="btn btn-outline" id="resetIng">Reload original list</button><button class="btn btn-orange" id="addIng">+ Add ingredient</button></div>
        </div>
        <div class="filters">
          <input id="aq" placeholder="🔍  Search ID, item, category…" value="${esc(adminQ)}">
          <select id="at"><option value="">All types</option>${TYPES.map(t => `<option ${t === adminType ? 'selected' : ''}>${t}</option>`).join('')}</select>
          <span class="muted" id="acount"></span>
        </div>
        <div class="table-wrap"><table class="list admin-list"><thead><tr>
          <th>ID</th><th>Type</th><th>Source</th><th>Category</th><th>Brand</th><th>Item</th><th>Product Attributes</th>
          <th class="r">Yield S</th><th class="r">Yield M</th><th class="r">Yield L</th><th>Storage</th><th>Product State</th><th>Cut / Form</th><th>Characteristics</th>
          <th>Cost VAT</th><th class="r">Purchase / Produced Cost (Incl. VAT)</th><th class="r">Cost per Unit (Incl. VAT)</th><th>Unit</th><th>Pricing Method</th><th>Charge VAT</th><th>Status</th><th></th>
        </tr></thead><tbody id="atbody"></tbody></table></div>
      </section>`;
    const drawRows = () => {
      const q = adminQ.toLowerCase();
      const rows = ingredients.filter(i => (!adminType || i.type === adminType) && (!q || `${i.id} ${i.item} ${i.category} ${i.brand || ''}`.toLowerCase().includes(q)));
      document.getElementById('acount').textContent = `${rows.length} of ${ingredients.length} showing`;
      const y = v => (v == null ? '—' : trimNum(v));
      document.getElementById('atbody').innerHTML = rows.map(i => `<tr class="${i.status !== 'Active' ? 'inactive' : ''}">
        <td class="mono">${esc(i.id)}</td><td><span class="${typeClass(i.type)}">${esc(i.type)}</span></td><td>${esc(i.source)}</td><td>${esc(i.category)}</td><td>${esc(i.brand || '—')}</td>
        <td><b>${esc(i.item)}</b></td><td>${esc(attrs(i))}</td>
        <td class="r">${y(i.yields.Small)}</td><td class="r">${y(i.yields.Medium)}</td><td class="r">${y(i.yields.Large)}</td>
        <td>${esc(i.storage)}</td><td>${esc(i.state)}</td><td>${esc(i.cut)}</td><td>${esc(i.characteristics || '—')}</td>
        <td>${i.costVat}%</td><td class="r">${fmt(i.cost)}</td><td class="r"><b>${fmt(costPerUnit(i.cost, i.packQty, i.uom))}</b></td><td>${esc(unitFor(i.uom, i.unitType))}</td>
        <td>${esc(i.pricingMethod)}</td><td>${i.chargeVat}%</td>
        <td><button class="status ${i.status === 'Active' ? 'on' : 'off'}" data-toggle="${esc(i.id)}" title="Click to ${i.status === 'Active' ? 'deactivate' : 'activate'}">${esc(i.status)}</button></td>
        <td><button class="link-btn" data-edit="${esc(i.id)}">Edit</button></td></tr>`).join('') || `<tr><td colspan="22" class="empty">No ingredients match.</td></tr>`;
    };
    drawRows();
    document.getElementById('aq').oninput = e => { adminQ = e.target.value; drawRows(); };
    document.getElementById('at').onchange = e => { adminType = e.target.value; drawRows(); };
    document.getElementById('atbody').onclick = e => {
      const t = e.target.dataset.toggle, ed = e.target.dataset.edit;
      if (t) { const i = ingredients.find(x => x.id === t); i.status = i.status === 'Active' ? 'Inactive' : 'Active'; saveIng(); drawRows(); }
      if (ed) ingredientModal(ingredients.find(x => x.id === ed));
    };
    document.getElementById('addIng').onclick = () => ingredientModal(null);
    document.getElementById('resetIng').onclick = () => {
      askConfirm('Reload the original 17 ingredients? Changes and added ingredients in Super Admin will be lost. Events are not affected.', 'Reload', () => { ingredients = seed(); saveIng(); renderAdmin(); });
    };
  }

  function nextId(category) {
    const prefix = (category || 'GEN').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
    const nums = ingredients.filter(i => i.id.startsWith(prefix + '-B')).map(i => +i.id.slice(5) || 0);
    return `${prefix}-B${String((Math.max(0, ...nums) + 1)).padStart(5, '0')}`;
  }

  function ingredientModal(ing) {
    const i = ing || { type: 'Food', source: 'Purchased', yields: {}, uom: 'each', costVat: 15, chargeVat: 15, pricingMethod: 'Markup 60%', status: 'Active', storage: 'Dry', state: 'Fresh', cut: 'Whole' };
    const sel = (name, list, v) => `<select name="${name}">${list.map(x => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
    openModal(`<h2>${ing ? 'Edit ingredient ' + esc(ing.id) : 'Add ingredient'}</h2>
      <form id="ingForm" class="form-grid three">
        <label>Source *${sel('source', ['Purchased', 'Produced'], i.source)}</label>
        <label>Type *${sel('type', TYPES, i.type)}</label>
        <label>Category *<input name="category" required value="${esc(i.category)}"></label>
        <label>Brand<input name="brand" value="${esc(i.brand)}"></label>
        <label class="span2">Item *<input name="item" required value="${esc(i.item)}"></label>
        <label>Purchase/Produced Unit (Qty) *<input name="packQty" type="number" step="any" min="0.001" required value="${esc(i.packQty)}"></label>
        <label>Unit of Measure *${sel('uom', ['each', 'g', 'kg', 'ml', 'L'], i.uom)}</label>
        <label>Purchase Unit Type *<input name="unitType" required value="${esc(i.unitType)}" placeholder="Bottle, Bag, Case…"></label>
        <label>Storage${sel('storage', ['Dry', 'Fridge', 'Freezer'], i.storage)}</label>
        <label>Product State<input name="state" value="${esc(i.state)}"></label>
        <label>Cut / Form<input name="cut" value="${esc(i.cut)}"></label>
        <label>Yield portion size Small<input name="ys" type="number" step="any" min="0" value="${esc(i.yields.Small)}"></label>
        <label>Yield portion size Medium<input name="ym" type="number" step="any" min="0" value="${esc(i.yields.Medium)}"></label>
        <label>Yield portion size Large<input name="yl" type="number" step="any" min="0" value="${esc(i.yields.Large)}"></label>
        <label>Purchase/Produced Cost (Incl. VAT) *<input name="cost" type="number" step="0.01" min="0.01" required value="${esc(i.cost)}"></label>
        <label>Cost VAT Code *<select name="costVat">${VAT_CODES.map(v => `<option value="${v.rate}" ${+i.costVat === v.rate ? 'selected' : ''}>${v.code} · ${v.rate}%</option>`).join('')}</select></label>
        <label>Charge VAT Code *<select name="chargeVat">${VAT_CODES.map(v => `<option value="${v.rate}" ${+i.chargeVat === v.rate ? 'selected' : ''}>${v.code} · ${v.rate}%</option>`).join('')}</select></label>
        <label>Pricing Method${sel('pricingMethod', ['Markup 60%', 'Food Cost 30%'], i.pricingMethod)}</label>
        <label class="span2">Characteristics<input name="characteristics" value="${esc(i.characteristics)}"></label>
        <div class="span3 form-actions"><span class="muted">Cost cannot be 0.00. <b id="ingErr" class="err"></b></span><button type="button" class="btn btn-outline" id="cancel">Cancel</button><button class="btn btn-orange">Save to Master</button></div>
      </form>`);
    document.getElementById('cancel').onclick = closeModal;
    document.getElementById('ingForm').onsubmit = e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const n = v => (v === '' ? null : Number(v));
      const data = {
        source: f.source, type: f.type, category: f.category.trim(), brand: f.brand.trim() || null, item: f.item.trim(),
        packQty: n(f.packQty), uom: f.uom, unitType: f.unitType.trim(), storage: f.storage, state: f.state.trim(), cut: f.cut.trim(),
        yields: { Small: n(f.ys), Medium: n(f.ym), Large: n(f.yl) }, cost: n(f.cost), costVat: +f.costVat, chargeVat: +f.chargeVat,
        pricingMethod: f.pricingMethod, characteristics: f.characteristics.trim() || null,
      };
      const dup = ingredients.find(x => x !== ing && x.item.toLowerCase() === data.item.toLowerCase() && attrs(x) === attrs(data));
      if (dup) { document.getElementById('ingErr').textContent = `This looks like a duplicate of ${dup.id} (${dup.item}, ${attrs(dup)}).`; return; }
      if (ing) Object.assign(ing, data);
      else ingredients.push({ id: nextId(data.category), status: 'Active', ...data });
      saveIng(); closeModal(); renderAdmin();
    };
  }

  route();
})();
