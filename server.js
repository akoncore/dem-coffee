require('dotenv').config();
const express = require('express');
const path = require('path');
const { Pool } = require('pg');

// Қосылу деректері .env файлынан алынады (PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD)
const pool = new Pool();
const app = express();
app.use(express.json());
app.use(express.static(__dirname, { index: 'index.html' }));

const ZONES = ['quiet', 'social'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BOOKING_FIELDS = `id, name, to_char(date, 'YYYY-MM-DD') AS date, to_char(time, 'HH24:MI') AS time, guests, zone`;

app.get('/api/menu', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT name, category, image, description, size, price FROM menu_items ORDER BY sort_order, id'
    );
    res.json(rows);
  } catch (err) { next(err); }
});

// Тек осы браузерде жасалған броньдар (id тізімі бойынша) қайтарылады
app.get('/api/bookings', async (req, res, next) => {
  try {
    const ids = String(req.query.ids || '').split(',').filter(id => UUID_RE.test(id));
    if (!ids.length) return res.json([]);
    const { rows } = await pool.query(
      `SELECT ${BOOKING_FIELDS} FROM bookings WHERE id = ANY($1::uuid[]) ORDER BY date, time`,
      [ids]
    );
    res.json(rows);
  } catch (err) { next(err); }
});

app.post('/api/bookings', async (req, res, next) => {
  try {
    const { name, phone, date, time, guests, zone } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    const g = Number(guests);
    if (cleanName.length < 2 || cleanName.length > 60) return res.status(400).json({ error: 'Аты-жөніңіз 2–60 таңбадан тұрсын.' });
    if (!/^[78]\d{10}$/.test(cleanPhone)) return res.status(400).json({ error: 'Телефон нөмірін +7 немесе 8-ден басталатын 11 цифрмен енгізіңіз.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !/^(09|1\d|20):00$/.test(time || '')) return res.status(400).json({ error: 'Күн мен уақытты дұрыс таңдаңыз.' });
    if (!Number.isInteger(g) || g < 1 || g > 6) return res.status(400).json({ error: 'Қонақ саны 1–6 болсын.' });
    if (!ZONES.includes(zone)) return res.status(400).json({ error: 'Аймақты таңдаңыз.' });

    const { rows } = await pool.query(
      `INSERT INTO bookings (name, phone, date, time, guests, zone)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${BOOKING_FIELDS}`,
      [cleanName, cleanPhone, date, time, g, zone]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Бұл аймақ осы уақытта бос емес. Басқа уақыт немесе аймақ таңдаңыз.' });
    if (err.code === '22007' || err.code === '22008' || err.code === '23514') return res.status(400).json({ error: 'Деректер дұрыс емес.' });
    next(err);
  }
});

app.delete('/api/bookings/:id', async (req, res, next) => {
  try {
    if (!UUID_RE.test(req.params.id)) return res.status(400).json({ error: 'Бронь табылмады.' });
    const { rowCount } = await pool.query('DELETE FROM bookings WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Бронь табылмады.' });
    res.status(204).end();
  } catch (err) { next(err); }
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Сервер қатесі. Дерекқорға қосылуды тексеріңіз.' });
});

const port = Number(process.env.PORT) || 3000;
pool.query('SELECT 1')
  .then(() => console.log('PostgreSQL-ге қосылды:', process.env.PGDATABASE))
  .catch(err => console.error('PostgreSQL-ге қосылу мүмкін болмады:', err.message));
app.listen(port, () => console.log(`DEM Coffee: http://localhost:${port}`));
