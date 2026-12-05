// Мәзір мен броньдар PostgreSQL дерекқорынан (server.js арқылы) алынады.
// Мәзірді өзгерту үшін pgAdmin-де menu_items кестесін өңдеңіз.
let menu = [];
const key = 'demBookingIds'; // осы браузерде жасалған броньдардың id-лері
const form = document.querySelector('#booking-form');
const message = document.querySelector('#form-message');
const list = document.querySelector('#booking-list');
const zones = {quiet:'Тыныш аймақ', social:'Ортақ аймақ'};

async function api(url, options={}){
  const res = await fetch(url, {headers:{'Content-Type':'application/json'}, ...options});
  if(res.status===204) return null;
  const data = await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error || 'Сервер қатесі.');
  return data;
}
function myIds(){try{const ids=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(ids)?ids.filter(x=>typeof x==='string'):[];}catch{return [];}}
function saveIds(ids){try{localStorage.setItem(key,JSON.stringify(ids));}catch{}}

function showMenu(category='all') {
  const grid = document.querySelector('#menu-grid');
  grid.replaceChildren();
  menu.filter(item=>category==='all'||item.category===category).forEach(item=>{
    const card = document.createElement('article'); card.className='menu-card';
    card.innerHTML=`<img class="product-photo" src="${item.image}" alt="${item.name}" loading="lazy"><div class="menu-top"><span class="category">${item.category==='coffee'?'КОФЕ':'ДЕСЕРТ'}</span></div><h3>${item.name}</h3><p>${item.description}</p><div class="menu-bottom"><span>${item.size}</span><strong>${item.price.toLocaleString('ru-RU')} ₸</strong></div>`;
    grid.append(card);
  });
}
async function loadMenu(){
  try{menu=await api('/api/menu');showMenu(document.querySelector('[data-filter].active')?.dataset.filter||'all');}
  catch{document.querySelector('#menu-grid').textContent='Мәзір жүктелмеді. Серверді және дерекқорды тексеріңіз.';}
}
document.querySelectorAll('[data-filter]').forEach(button=>button.addEventListener('click',()=>{
  document.querySelectorAll('[data-filter]').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',String(b===button));});
  showMenu(button.dataset.filter);
}));
// Жергілікті күн: UTC-ге ауыстырмаймыз.
function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
form.elements.date.min=today();
for(let h=9;h<=20;h++){const time=`${String(h).padStart(2,'0')}:00`;form.elements.time.add(new Option(time,time));}

async function renderBookings(){
  let bookings;
  try{
    const ids=myIds();
    bookings=ids.length?await api('/api/bookings?ids='+encodeURIComponent(ids.join(','))):[];
    // Дерекқордан жойылған броньдардың id-лерін тазалаймыз
    saveIds(bookings.map(b=>b.id));
  }catch{list.replaceChildren();list.textContent='Броньдар жүктелмеді. Серверді және дерекқорды тексеріңіз.';return;}
  list.replaceChildren();
  if(!bookings.length){const p=document.createElement('p');p.className='empty';p.textContent='Әзірге бронь жоқ. Жоғарыдағы формамен алғашқы броньды жасаңыз.';list.append(p);return;}
  bookings.forEach(b=>{
    const row=document.createElement('article');row.className='booking';
    const info=document.createElement('div');const title=document.createElement('strong');title.textContent=`${b.date.split('-').reverse().join('.')} · ${b.time} · ${zones[b.zone]}`;
    const details=document.createElement('p');details.textContent=`${b.name} · ${b.guests} қонақ`;
    info.append(title,details);const button=document.createElement('button');button.type='button';button.className='cancel';button.textContent='Бас тарту';button.setAttribute('aria-label',`${b.date} ${b.time} бронінен бас тарту`);
    button.addEventListener('click',async()=>{
      if(!confirm('Осы броньдан бас тартасыз ба?'))return;
      try{await api('/api/bookings/'+b.id,{method:'DELETE'});saveIds(myIds().filter(x=>x!==b.id));await renderBookings();message.textContent='Бронь жойылды.';}
      catch(e){message.textContent=e.message||'Броньды жою мүмкін болмады.';}
    });row.append(info,button);list.append(row);
  });
}
form.addEventListener('submit',async event=>{
  event.preventDefault();message.textContent='';
  const f=form.elements;
  const phone=f.phone.value.replace(/\D/g,'');
  if(f.name.value.trim().length<2){message.textContent='Аты-жөніңіз кемінде 2 таңбадан тұрсын.';return;}
  if(!/^[78]\d{10}$/.test(phone)){message.textContent='Телефон нөмірін +7 немесе 8-ден басталатын 11 цифрмен енгізіңіз.';return;}
  if(f.date.value<today()||new Date(`${f.date.value}T${f.time.value}`)<=new Date()){message.textContent='Алдағы күн мен уақытты таңдаңыз.';return;}
  const submit=form.querySelector('[type=submit]');submit.disabled=true;
  try{
    const booking=await api('/api/bookings',{method:'POST',body:JSON.stringify({name:f.name.value.trim(),phone,date:f.date.value,time:f.time.value,guests:Number(f.guests.value),zone:f.zone.value})});
    saveIds([...myIds(),booking.id]);
    message.textContent=`Бронь сақталды: ${booking.date.split('-').reverse().join('.')}, ${booking.time}. Оны төменнен көре аласыз.`;
    form.reset();form.elements.date.min=today();await renderBookings();
  }catch(e){message.textContent=e.message||'Сақтау мүмкін болмады.';}
  finally{submit.disabled=false;}
});
document.querySelector('#print').addEventListener('click',()=>window.print());
loadMenu();renderBookings();
