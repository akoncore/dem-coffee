// Standalone demo adapter. The Express version continues using its real API.
(() => {
  if (!(location.hostname.endsWith('.github.io') || new URLSearchParams(location.search).get('demo') === '1' || document.documentElement.dataset.demo === 'true')) return;
  const storageKey = 'demCoffeeDemoBookings-v1';
  const categories = [{code:'coffee',name:'Кофе'},{code:'dessert',name:'Десерттер'}];
  const items = [
    [1,'Флэт уайт','Қос эспрессо мен жылы сүт.','photo-4.jpg','200 мл',1400,'coffee'],
    [2,'Құлпынайлы чизкейк','Нәзік ірімшік кремі, құлпынай және жидек тұздығы.','photo-1.jpg','1 тілім',2000,'dessert'],
    [3,'Капучино','Эспрессо, жылы сүт және жұмсақ көбік.','photo-4.jpg','300 мл',1300,'coffee'],
    [4,'Латте','Сүті мол, дәмі нәзік кофе.','photo-5.jpg','350 мл',1500,'coffee'],
    [5,'Круассан','Құлпынай мен крем қосылған қытырлақ круассан.','photo-3.jpg','1 дана',1100,'dessert'],
    [6,'Классикалық чизкейк','Кілегейлі ірімшік пен жұқа печенье негізіндегі десерт.','photo-2.jpg','1 тілім',1800,'dessert']
  ].map(([id,name,description,image,size,price,category]) => ({id,name,description,image:document.documentElement.dataset.demo === 'true' ? 'public/'+image : image,size,price,category,category_name:categories.find(c=>c.code===category).name}));
  const zones = [
    {code:'quiet',name:'Тыныш аймақ',description:'Жеке жұмыс пен оқуға.',tables_count:3,max_guests:4},
    {code:'social',name:'Ортақ аймақ',description:'Достармен кездесуге.',tables_count:2,max_guests:6}
  ];
  function read() {
    try { const value = JSON.parse(localStorage.getItem(storageKey) || '[]'); return Array.isArray(value) ? value : []; }
    catch { return []; }
  }
  function write(bookings) {
    try { localStorage.setItem(storageKey, JSON.stringify(bookings)); }
    catch { throw new Error('Браузерде сақтау қолжетімсіз. Сайтқа жергілікті сақтау рұқсатын беріңіз.'); }
  }
  function free(bookings, zone, date, time) {
    return Math.max(0, zone.tables_count - bookings.filter(b=>b.zone===zone.code && b.date===date && b.time===time).length);
  }
  window.demCoffeeDemo = {
    async request(path, options = {}) {
      const url = new URL(path, location.origin);
      const method = options.method || 'GET';
      const bookings = read();
      if (url.pathname === '/api/menu') return {categories,items};
      if (url.pathname === '/api/zones') return zones;
      if (url.pathname === '/api/availability') {
        const zone = zones.find(z=>z.code===url.searchParams.get('zone'));
        if (!zone) throw new Error('Аймақты таңдаңыз.');
        return Array.from({length:12}, (_,i)=>{
          const time = String(i+9).padStart(2,'0')+':00';
          return {time,free:free(bookings,zone,url.searchParams.get('date'),time)};
        });
      }
      if (url.pathname === '/api/bookings' && method === 'GET') {
        return bookings.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
      }
      if (url.pathname === '/api/bookings' && method === 'POST') {
        const b = JSON.parse(options.body);
        const zone = zones.find(z=>z.code===b.zone);
        if (!zone || !Number.isInteger(b.guests) || b.guests<1 || b.guests>zone.max_guests) throw new Error('Аймақ пен қонақ санын дұрыс таңдаңыз.');
        if (typeof b.name !== 'string' || b.name.trim().length<2 || b.name.length>60) throw new Error('Аты-жөніңіз 2–60 таңбадан тұрсын.');
        if (!/^[78]\d{10}$/.test(String(b.phone).replace(/\D/g,''))) throw new Error('Телефон нөмірін дұрыс енгізіңіз.');
        const date = new Date(b.date+'T'+b.time);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date) || !/^(09|1\d|20):00$/.test(b.time) || !Number.isFinite(date.getTime()) || date <= new Date()) throw new Error('Алдағы күн мен уақытты таңдаңыз.');
        if (!free(bookings,zone,b.date,b.time)) throw new Error('Бұл уақытқа бос үстел қалмады. Басқа уақытты таңдаңыз.');
        const order = (b.items || []).map(i=>{
          const item = items.find(m=>m.id===i.id);
          if (!item || !Number.isInteger(i.quantity) || i.quantity<1 || i.quantity>20) throw new Error('Тапсырыс санын тексеріңіз.');
          return {name:item.name,quantity:i.quantity,price:item.price};
        });
        // Phone is validated but never retained in the demo.
        const booking = {id:crypto.randomUUID(),name:b.name.trim(),date:b.date,time:b.time,guests:b.guests,zone:zone.code,zone_name:zone.name,comment:String(b.comment || '').slice(0,200),items:order,total:order.reduce((s,i)=>s+i.price*i.quantity,0)};
        write([...bookings,booking]);
        return booking;
      }
      if (url.pathname.startsWith('/api/bookings/') && method === 'DELETE') {
        write(bookings.filter(b=>b.id!==url.pathname.split('/').pop()));
        return null;
      }
      throw new Error('Демо сұрау табылмады.');
    }
  };
  const notice = document.createElement('p');
  notice.className = 'caption';
  notice.style.cssText = 'margin:0;padding:12px 24px;text-align:center;background:#f4ebdd;color:#513c2e';
  notice.textContent = 'Демо нұсқа · Броньдар тек осы браузерде сақталады және кофеханаға жіберілмейді.';
  document.querySelector('header').after(notice);
  document.querySelector('.reserve > div > p:not(.eyebrow)').textContent = 'Күнді, уақытты және аймақты таңдаңыз. Демо үстелді брондап, кофе мен десертке алдын ала тапсырыс беріп көріңіз. Бір бронь — 1 сағат.';
  document.querySelector('.reserve-note p').textContent = 'Броньдар осы браузерде ғана сақталады. Сынақ аты мен телефон нөмірін қолданыңыз. Телефон нөмірі сақталмайды.';
  document.querySelector('.check').lastChild.textContent = ' Демо броньның осы браузерде сақталуына келісемін.';
})();
