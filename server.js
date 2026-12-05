require('dotenv').config();
const express = require('express');
const path = require('path');
const { Pool } = require('pg');

// Қосылу деректері .env файлынан алынады (PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD)
const pool = new Pool();
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^(09|1\d|20):00$/;

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

// Броньды клиент, аймақ және алдын ала тапсырыспен бірге оқу
const BOOKING_SELECT = `
  SELECT b.id, to_char(b.date, 'YYYY-MM-DD') AS date, to_char(b.time, 'HH24:MI') AS time,
         b.guests, b.comment, c.name, z.code AS zone, z.name AS zone_name,
         COALESCE(json_agg(json_build_object('name', m.name, 'quantity', bi.quantity, 'price', bi.unit_price)
                  ORDER BY m.sort_order) FILTER (WHERE bi.menu_item_id IS NOT NULL), '[]') AS items,
         COALESCE(SUM(bi.quantity * bi.unit_price), 0)::int AS total
  FROM bookings b
  JOIN customers c ON c.id = b.customer_id
  JOIN zones z     ON z.id = b.zone_id
  LEFT JOIN booking_items bi ON bi.booking_id = b.id
  LEFT JOIN menu_items m     ON m.id = bi.menu_item_id`;
const BOOKING_GROUP = 'GROUP BY b.id, c.id, z.id';

// GET /api/menu — санаттар және қолжетімді тағамдар
app.get('/api/menu', async (req, res, next) => {
  try {
    const categories = await pool.query('SELECT code, name FROM categories ORDER BY sort_order, id');
    const items = await pool.query(`
      SELECT m.id, m.name, m.description, m.image, m.size, m.price, c.code AS category, c.name AS category_name
      FROM menu_items m JOIN categories c ON c.id = m.category_id
      WHERE m.is_available
      ORDER BY m.sort_order, m.id`);
    res.json({ categories: categories.rows, items: items.rows });
  } catch (err) { next(err); }
});

// GET /api/zones — аймақтар
app.get('/api/zones', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT code, name, description, tables_count, max_guests FROM zones ORDER BY id');
    res.json(rows);
  } catch (err) { next(err); }
});

// GET /api/availability?date=YYYY-MM-DD&zone=quiet — әр сағаттағы бос үстел саны
app.get('/api/availability', async (req, res, next) => {
  try {
    const { date, zone } = req.query;
    if (!DATE_RE.test(date || '')) throw new HttpError(400, 'Күнді таңдаңыз.');
    const { rows } = await pool.query(`
      SELECT to_char(t.slot, 'HH24:MI') AS time, z.tables_count - COUNT(b.id)::int AS free
      FROM zones z
      CROSS JOIN LATERAL (SELECT make_time(h, 0, 0) AS slot FROM generate_series(9, 20) AS h) AS t
      LEFT JOIN bookings b ON b.zone_id = z.id AND b.date = $1 AND b.time = t.slot
      WHERE z.code = $2
      GROUP BY t.slot, z.tables_count
      ORDER BY t.slot`, [date, zone]);
    if (!rows.length) throw new HttpError(400, 'Аймақ табылмады.');
    res.json(rows);
  } catch (err) { next(err); }
});

// GET /api/bookings?ids=... — осы браузерден жасалған броньдар
app.get('/api/bookings', async (req, res, next) => {
  try {
    const ids = String(req.query.ids || '').split(',').filter(id => UUID_RE.test(id));
    if (!ids.length) return res.json([]);
    const { rows } = await pool.query(
      `${BOOKING_SELECT} WHERE b.id = ANY($1::uuid[]) ${BOOKING_GROUP} ORDER BY b.date, b.time`, [ids]);
    res.json(rows);
  } catch (err) { next(err); }
});

// POST /api/bookings — жаңа бронь (бір транзакцияда 3 кестеге жазылады)
app.post('/api/bookings', async (req, res, next) => {
  const { name, phone, date, time, guests, zone, comment, items } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanPhone = String(phone || '').replace(/\D/g, '');
  const cleanComment = String(comment || '').trim().slice(0, 200) || null;
  const g = Number(guests);
  const order = Array.isArray(items) ? items
    .map(i => ({ id: Number(i && i.id), quantity: Number(i && i.quantity) }))
    .filter(i => Number.isInteger(i.id) && Number.isInteger(i.quantity) && i.quantity > 0) : [];

  const client = await pool.connect();
  try {
    if (cleanName.length < 2 || cleanName.length > 60) throw new HttpError(400, 'Аты-жөніңіз 2–60 таңбадан тұрсын.');
    if (!/^[78]\d{10}$/.test(cleanPhone)) throw new HttpError(400, 'Телефон нөмірін +7 немесе 8-ден басталатын 11 цифрмен енгізіңіз.');
    if (!DATE_RE.test(date || '') || !TIME_RE.test(time || '')) throw new HttpError(400, 'Күн мен уақытты дұрыс таңдаңыз.');
    if (!Number.isInteger(g) || g < 1) throw new HttpError(400, 'Қонақ санын таңдаңыз.');
    if (order.some(i => i.quantity > 20)) throw new HttpError(400, 'Бір тағамнан 20 данадан артық тапсыруға болмайды.');

    await client.query('BEGIN');
    // Аймақ жолын құлыптаймыз: бір уақытта екі адам соңғы үстелді ала алмайды
    const z = await client.query('SELECT id, name, tables_count, max_guests FROM zones WHERE code = $1 FOR UPDATE', [zone]);
    if (!z.rowCount) throw new HttpError(400, 'Аймақты таңдаңыз.');
    const zoneRow = z.rows[0];
    if (g > zoneRow.max_guests) throw new HttpError(400, `${zoneRow.name}: бір үстелге ең көбі ${zoneRow.max_guests} қонақ.`);

    const past = await client.query(`SELECT ($1::date + $2::time) <= (now() AT TIME ZONE 'Asia/Almaty') AS past`, [date, time]);
    if (past.rows[0].past) throw new HttpError(400, 'Алдағы күн мен уақытты таңдаңыз.');

    const busy = await client.query('SELECT COUNT(*)::int AS n FROM bookings WHERE zone_id = $1 AND date = $2 AND time = $3', [zoneRow.id, date, time]);
    if (busy.rows[0].n >= zoneRow.tables_count) throw new HttpError(409, 'Бұл аймақта осы уақытқа бос үстел қалмады. Басқа уақыт немесе аймақ таңдаңыз.');

    // Клиент: телефон бар болса — атын жаңартамыз, жоқ болса — қосамыз
    const c = await client.query(`
      INSERT INTO customers (name, phone) VALUES ($1, $2)
      ON CONFLICT (phone) DO UPDATE SET name = EXCLUDED.name
      RETURNING id`, [cleanName, cleanPhone]);

    const b = await client.query(`
      INSERT INTO bookings (customer_id, zone_id, date, time, guests, comment)
      VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [c.rows[0].id, zoneRow.id, date, time, g, cleanComment]);
    const bookingId = b.rows[0].id;

    // Алдын ала тапсырыс: бағаны menu_items кестесінен аламыз
    for (const item of order) {
      const r = await client.query(`
        INSERT INTO booking_items (booking_id, menu_item_id, quantity, unit_price)
        SELECT $1, id, $3, price FROM menu_items WHERE id = $2 AND is_available
        ON CONFLICT (booking_id, menu_item_id) DO UPDATE SET quantity = LEAST(booking_items.quantity + EXCLUDED.quantity, 20)`,
        [bookingId, item.id, item.quantity]);
      if (!r.rowCount) throw new HttpError(400, 'Мәзірдегі тағамдардың бірі қолжетімсіз.');
    }
    await client.query('COMMIT');

    const { rows } = await pool.query(`${BOOKING_SELECT} WHERE b.id = $1 ${BOOKING_GROUP}`, [bookingId]);
    res.status(201).json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (['22007', '22008', '23514'].includes(err.code)) return next(new HttpError(400, 'Деректер дұрыс емес.'));
    next(err);
  } finally {
    client.release();
  }
});

// DELETE /api/bookings/:id — броньнан бас тарту (booking_items автоматты түрде өшеді)
app.delete('/api/bookings/:id', async (req, res, next) => {
  try {
    if (!UUID_RE.test(req.params.id)) throw new HttpError(400, 'Бронь табылмады.');
    const { rowCount } = await pool.query('DELETE FROM bookings WHERE id = $1', [req.params.id]);
    if (!rowCount) throw new HttpError(404, 'Бронь табылмады.');
    res.status(204).end();
  } catch (err) { next(err); }
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Мұндай API жоқ.' }));
app.use((err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Сервер қатесі. Дерекқорға қосылуды тексеріңіз.' });
});

const port = Number(process.env.PORT) || 3000;
pool.query('SELECT 1')
  .then(() => console.log('PostgreSQL-ге қосылды:', process.env.PGDATABASE))
  .catch(err => console.error('PostgreSQL-ге қосылу мүмкін болмады:', err.message));
app.listen(port, () => console.log(`DEM Coffee: http://localhost:${port}`));
