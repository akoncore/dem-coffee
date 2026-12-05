// DEM Coffee — барлық деректер PostgreSQL дерекқорынан server.js (API) арқылы келеді.
// Браузер → fetch('/api/...') → server.js → PostgreSQL → JSON жауап → бетке шығару.
let menu = [];   // menu_items + categories
let zones = [];  // zones
const key = window.demCoffeeDemo ? 'demDemoBookingIds' : 'demBookingIds'; // осы браузерде жасалған броньдардың id-лері (тек id, дерек емес)
const form = document.querySelector('#booking-form');
const message = document.querySelector('#form-message');
const list = document.querySelector('#booking-list');
const money = n => `${n.toLocaleString('ru-RU')} ₸`;

async function api(url, options = {}) {
  if (window.demCoffeeDemo) return window.demCoffeeDemo.request(url, options);
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...options });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Сервер қатесі.');
  return data;
}
function myIds() { try { const ids = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(ids) ? ids.filter(x => typeof x === 'string') : []; } catch { return []; } }
function saveIds(ids) { try { localStorage.setItem(key, JSON.stringify(ids)); } catch {} }
function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

// ---------- Мәзір (GET /api/menu) ----------
function showMenu(category = 'all') {
  const grid = document.querySelector('#menu-grid');
  grid.replaceChildren();
  menu.filter(item => category === 'all' || item.category === category).forEach(item => {
    const card = document.createElement('article'); card.className = 'menu-card';
    const img = Object.assign(document.createElement('img'), { className: 'product-photo', src: item.image, alt: item.name, loading: 'lazy' });
    const top = document.createElement('div'); top.className = 'menu-top';
    top.append(Object.assign(document.createElement('span'), { className: 'category', textContent: item.category_name.toUpperCase() }));
    const bottom = document.createElement('div'); bottom.className = 'menu-bottom';
    bottom.append(Object.assign(document.createElement('span'), { textContent: item.size }), Object.assign(document.createElement('strong'), { textContent: money(item.price) }));
    card.append(img, top, Object.assign(document.createElement('h3'), { textContent: item.name }), Object.assign(document.createElement('p'), { textContent: item.description }), bottom);
    grid.append(card);
  });
}
function setupFilters(categories) {
  const box = document.querySelector('#filters');
  categories.forEach(c => {
    const b = document.createElement('button'); b.dataset.filter = c.code; b.setAttribute('aria-pressed', 'false'); b.textContent = c.name; box.append(b);
  });
  box.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
    box.querySelectorAll('[data-filter]').forEach(b => { b.classList.toggle('active', b === button); b.setAttribute('aria-pressed', String(b === button)); });
    showMenu(button.dataset.filter);
  }));
}
function setupPreorder() {
  const box = document.querySelector('#preorder-list');
  box.replaceChildren();
  menu.forEach(item => {
    const row = document.createElement('label'); row.className = 'preorder-row';
    const qty = Object.assign(document.createElement('input'), { type: 'number', min: 0, max: 20, value: 0, name: `item-${item.id}` });
    qty.defaultValue = '0'; qty.dataset.id = item.id; qty.dataset.price = item.price;
    qty.setAttribute('aria-label', `${item.name}, саны`);
    row.append(Object.assign(document.createElement('div'), { textContent: item.name }), Object.assign(document.createElement('span'), { textContent: money(item.price) }), qty);
    box.append(row);
  });
  box.addEventListener('input', updateTotal);
}
function preorderItems() {
  return [...document.querySelectorAll('#preorder-list input')]
    .map(i => ({ id: Number(i.dataset.id), quantity: Math.min(20, Math.max(0, Math.floor(Number(i.value) || 0))), price: Number(i.dataset.price) }))
    .filter(i => i.quantity > 0);
}
function updateTotal() { document.querySelector('#preorder-total').textContent = money(preorderItems().reduce((s, i) => s + i.quantity * i.price, 0)); }
async function loadMenu() {
  try {
    const data = await api('/api/menu');
    menu = data.items; setupFilters(data.categories); showMenu(); setupPreorder();
  } catch { document.querySelector('#menu-grid').textContent = 'Мәзір жүктелмеді. Серверді және дерекқорды тексеріңіз.'; }
}

// ---------- Аймақтар мен бос уақыт (GET /api/zones, GET /api/availability) ----------
function fillGuests() {
  const zone = zones.find(z => z.code === form.elements.zone.value);
  const sel = form.elements.guests; const prev = Number(sel.value) || 2;
  sel.replaceChildren();
  for (let n = 1; n <= (zone ? zone.max_guests : 1); n++) sel.add(new Option(`${n} қонақ`, n, false, n === Math.min(prev, zone.max_guests)));
}
let timesRequest = 0;
async function updateTimes() {
  const sel = form.elements.time; const date = form.elements.date.value; const prev = sel.value;
  const request = ++timesRequest;
  let slots = [];
  for (let h = 9; h <= 20; h++) slots.push({ time: `${String(h).padStart(2, '0')}:00`, free: null });
  if (date && form.elements.zone.value) {
    try { slots = await api(`/api/availability?date=${date}&zone=${form.elements.zone.value}`); } catch {}
  }
  if (request !== timesRequest) return; // жаңарақ сұрау бар — ескі жауапты елемейміз
  sel.replaceChildren(new Option('Уақытты таңдаңыз', ''));
  const now = new Date();
  slots.forEach(s => {
    const past = date && new Date(`${date}T${s.time}`) <= now;
    const full = s.free !== null && s.free <= 0;
    const label = s.free === null ? s.time : `${s.time} — ${full ? 'бос емес' : `бос үстел: ${s.free}`}`;
    const opt = new Option(past ? `${s.time} — өтіп кетті` : label, s.time);
    opt.disabled = Boolean(past || full);
    sel.add(opt);
  });
  if ([...sel.options].some(o => o.value === prev && !o.disabled)) sel.value = prev;
}
async function loadZones() {
  try {
    zones = await api('/api/zones');
    zones.forEach(z => form.elements.zone.add(new Option(`${z.name} (${z.tables_count} үстел)`, z.code)));
    fillGuests();
  } catch { message.textContent = 'Аймақтар жүктелмеді. Серверді және дерекқорды тексеріңіз.'; }
  await updateTimes();
}
form.elements.date.min = today();
form.elements.date.addEventListener('change', updateTimes);
form.elements.zone.addEventListener('change', () => { fillGuests(); updateTimes(); });

// ---------- Менің броньдарым (GET/DELETE /api/bookings) ----------
async function renderBookings() {
  let bookings;
  try {
    const ids = myIds();
    bookings = (window.demCoffeeDemo || ids.length) ? await api('/api/bookings?ids=' + encodeURIComponent(ids.join(','))) : [];
    saveIds(bookings.map(b => b.id)); // дерекқордан өшірілгендерін тазалаймыз
  } catch { list.replaceChildren(); list.textContent = 'Броньдар жүктелмеді. Серверді және дерекқорды тексеріңіз.'; return; }
  list.replaceChildren();
  if (!bookings.length) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = 'Әзірге бронь жоқ. Жоғарыдағы формамен алғашқы броньды жасаңыз.'; list.append(p); return; }
  bookings.forEach(b => {
    const row = document.createElement('article'); row.className = 'booking';
    const info = document.createElement('div');
    const title = document.createElement('strong'); title.textContent = `${b.date.split('-').reverse().join('.')} · ${b.time} · ${b.zone_name}`;
    const details = document.createElement('p'); details.textContent = `${b.name} · ${b.guests} қонақ${b.comment ? ' · ' + b.comment : ''}`;
    info.append(title, details);
    if (b.items.length) {
      const items = document.createElement('p'); items.className = 'booking-items';
      items.textContent = `Тапсырыс: ${b.items.map(i => `${i.name} × ${i.quantity}`).join(', ')} — ${money(b.total)}`;
      info.append(items);
    }
    const button = document.createElement('button'); button.type = 'button'; button.className = 'cancel'; button.textContent = 'Бас тарту';
    button.setAttribute('aria-label', `${b.date} ${b.time} бронінен бас тарту`);
    button.addEventListener('click', async () => {
      if (!confirm('Осы броньдан бас тартасыз ба?')) return;
      try { await api('/api/bookings/' + b.id, { method: 'DELETE' }); saveIds(myIds().filter(x => x !== b.id)); await renderBookings(); await updateTimes(); message.textContent = 'Бронь жойылды.'; }
      catch (e) { message.textContent = e.message || 'Броньды жою мүмкін болмады.'; }
    });
    row.append(info, button); list.append(row);
  });
}

// ---------- Жаңа бронь (POST /api/bookings) ----------
form.addEventListener('submit', async event => {
  event.preventDefault(); message.textContent = '';
  const f = form.elements;
  const phone = f.phone.value.replace(/\D/g, '');
  if (f.name.value.trim().length < 2) { message.textContent = 'Аты-жөніңіз кемінде 2 таңбадан тұрсын.'; return; }
  if (!/^[78]\d{10}$/.test(phone)) { message.textContent = 'Телефон нөмірін +7 немесе 8-ден басталатын 11 цифрмен енгізіңіз.'; return; }
  if (f.date.value < today() || new Date(`${f.date.value}T${f.time.value}`) <= new Date()) { message.textContent = 'Алдағы күн мен уақытты таңдаңыз.'; return; }
  const submit = form.querySelector('[type=submit]'); submit.disabled = true;
  try {
    const booking = await api('/api/bookings', { method: 'POST', body: JSON.stringify({
      name: f.name.value.trim(), phone, date: f.date.value, time: f.time.value, guests: Number(f.guests.value),
      zone: f.zone.value, comment: f.comment.value.trim(), items: preorderItems().map(({ id, quantity }) => ({ id, quantity }))
    }) });
    saveIds([...myIds(), booking.id]);
    message.textContent = `Бронь сақталды: ${booking.date.split('-').reverse().join('.')}, ${booking.time}${booking.total ? `, тапсырыс ${money(booking.total)}` : ''}. Оны төменнен көре аласыз.`;
    const zone = f.zone.value; form.reset(); f.zone.value = zone; f.date.min = today(); fillGuests(); updateTotal();
    await Promise.all([renderBookings(), updateTimes()]);
  } catch (e) { message.textContent = e.message || 'Сақтау мүмкін болмады.'; await updateTimes(); }
  finally { submit.disabled = false; }
});
document.querySelector('#print').addEventListener('click', () => window.print());
loadMenu(); loadZones(); renderBookings();
