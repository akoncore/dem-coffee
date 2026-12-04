// Мәзірді өзгерту үшін осы массивтегі атау мен бағаны өңдеңіз.
const menu = [
  {name:'Флэт уайт', category:'coffee', image:'photo-4.jpg', description:'Қос эспрессо мен жылы сүт. Кофенің қанық дәмін ұнататындарға.', size:'200 мл', price:1400},
  {name:'Құлпынайлы чизкейк', category:'dessert', image:'photo-1.jpg', description:'Нәзік ірімшік кремі, құлпынай және жидек тұздығы.', size:'1 тілім', price:2000},
  {name:'Капучино', category:'coffee', image:'photo-4.jpg', description:'Эспрессо, жылы сүт және қою, жұмсақ көбік.', size:'300 мл', price:1300},
  {name:'Латте', category:'coffee', image:'photo-5.jpg', description:'Сүті мол, дәмі нәзік кофе. Асықпай ішетін сусын.', size:'350 мл', price:1500},
  {name:'Круассан', category:'dessert', image:'photo-3.jpg', description:'Құлпынай мен крем қосылған қытырлақ круассан.', size:'1 дана', price:1100},
  {name:'Классикалық чизкейк', category:'dessert', image:'photo-2.jpg', description:'Кілегейлі ірімшік пен жұқа печенье негізіндегі десерт.', size:'1 тілім', price:1800}
];
const key = 'demBookings';
const form = document.querySelector('#booking-form');
const message = document.querySelector('#form-message');
const list = document.querySelector('#booking-list');
const zones = {quiet:'Тыныш аймақ', social:'Ортақ аймақ'};
function showMenu(category='all') {
  const grid = document.querySelector('#menu-grid');
  grid.replaceChildren();
  menu.filter(item=>category==='all'||item.category===category).forEach(item=>{
    const card = document.createElement('article'); card.className='menu-card';
    card.innerHTML=`<img class="product-photo" src="${item.image}" alt="${item.name}" loading="lazy"><div class="menu-top"><span class="category">${item.category==='coffee'?'КОФЕ':'ДЕСЕРТ'}</span></div><h3>${item.name}</h3><p>${item.description}</p><div class="menu-bottom"><span>${item.size}</span><strong>${item.price.toLocaleString('ru-RU')} ₸</strong></div>`;
    grid.append(card);
  });
}
document.querySelectorAll('[data-filter]').forEach(button=>button.addEventListener('click',()=>{
  document.querySelectorAll('[data-filter]').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',String(b===button));});
  showMenu(button.dataset.filter);
}));
// Жергілікті күн: UTC-ге ауыстырмаймыз.
function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
form.elements.date.min=today();
for(let h=9;h<=20;h++){const time=`${String(h).padStart(2,'0')}:00`;form.elements.time.add(new Option(time,time));}
function readBookings(){
  const data=JSON.parse(localStorage.getItem(key)||'[]');
  if(!Array.isArray(data)||!data.every(b=>b&&typeof b.id==='string'&&typeof b.name==='string'&&typeof b.date==='string'&&typeof b.time==='string'&&zones[b.zone]&&Number.isInteger(b.guests)))throw new Error('Сақталған дерек оқылмады.');
  return data;
}
function renderBookings(){
  list.replaceChildren();
  let bookings;
  try{bookings=readBookings();}catch{list.textContent='Броньдар оқылмады. Браузердің сақтау рұқсатын және деректерін тексеріңіз.';return;}
  if(!bookings.length){const p=document.createElement('p');p.className='empty';p.textContent='Әзірге бронь жоқ. Жоғарыдағы формамен алғашқы броньды жасаңыз.';list.append(p);return;}
  bookings.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).forEach(b=>{
    const row=document.createElement('article');row.className='booking';
    const info=document.createElement('div');const title=document.createElement('strong');title.textContent=`${b.date.split('-').reverse().join('.')} · ${b.time} · ${zones[b.zone]}`;
    const details=document.createElement('p');details.textContent=`${b.name} · ${b.guests} қонақ`;
    info.append(title,details);const button=document.createElement('button');button.type='button';button.className='cancel';button.textContent='Бас тарту';button.setAttribute('aria-label',`${b.date} ${b.time} бронінен бас тарту`);
    button.addEventListener('click',()=>{
      if(!confirm('Осы броньдан бас тартасыз ба?'))return;
      try{localStorage.setItem(key,JSON.stringify(readBookings().filter(x=>x.id!==b.id)));renderBookings();message.textContent='Бронь жойылды.';}catch{message.textContent='Броньды жою мүмкін болмады.';}
    });row.append(info,button);list.append(row);
  });
}
form.addEventListener('submit',event=>{
  event.preventDefault();message.textContent='';
  const f=form.elements;
  const phone=f.phone.value.replace(/\D/g,'');
  if(f.name.value.trim().length<2){message.textContent='Аты-жөніңіз кемінде 2 таңбадан тұрсын.';return;}
  if(!/^[78]\d{10}$/.test(phone)){message.textContent='Телефон нөмірін +7 немесе 8-ден басталатын 11 цифрмен енгізіңіз.';return;}
  if(f.date.value<today()||new Date(`${f.date.value}T${f.time.value}`)<=new Date()){message.textContent='Алдағы күн мен уақытты таңдаңыз.';return;}
  try{
    const bookings=readBookings();
    if(bookings.some(b=>b.date===f.date.value&&b.time===f.time.value&&b.zone===f.zone.value)){message.textContent='Бұл аймақ осы уақытта бос емес. Басқа уақыт немесе аймақ таңдаңыз.';return;}
    const booking={id:crypto.randomUUID(),name:f.name.value.trim(),phone,date:f.date.value,time:f.time.value,guests:Number(f.guests.value),zone:f.zone.value};
    bookings.push(booking);localStorage.setItem(key,JSON.stringify(bookings));
    message.textContent=`Бронь сақталды: ${booking.date.split('-').reverse().join('.')}, ${booking.time}. Оны төменнен көре аласыз.`;
    form.reset();form.elements.date.min=today();renderBookings();
  }catch{message.textContent='Сақтау мүмкін болмады. Браузерде жергілікті сақтауға рұқсат берілгенін тексеріңіз.';}
});
document.querySelector('#print').addEventListener('click',()=>window.print());
window.addEventListener('storage',event=>{if(event.key===key)renderBookings();});
showMenu();renderBookings();

