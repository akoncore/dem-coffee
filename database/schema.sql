-- =====================================================================
-- DEM Coffee дерекқоры (PostgreSQL)
-- pgAdmin: dem_coffee дерекқорын таңдап, Tools → Query Tool ашып,
-- осы файлды толық іске қосыңыз (F5).
--
-- НАЗАР АУДАРЫҢЫЗ: скрипт ескі кестелерді жойып, қайта жасайды
-- (бұрынғы броньдар өшеді).
-- =====================================================================

DROP TABLE IF EXISTS booking_items, bookings, customers, zones, menu_items, categories CASCADE;

-- 1. Мәзір санаттары (кофе, десерт, ...)
CREATE TABLE categories (
  id         SERIAL PRIMARY KEY,
  code       VARCHAR(20) NOT NULL UNIQUE,      -- сайттағы сүзгі коды: coffee, dessert
  name       VARCHAR(50) NOT NULL,             -- көрсетілетін атауы
  sort_order INTEGER     NOT NULL DEFAULT 0
);

-- 2. Мәзірдегі тағамдар мен сусындар
CREATE TABLE menu_items (
  id           SERIAL PRIMARY KEY,
  category_id  INTEGER      NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  name         VARCHAR(100) NOT NULL UNIQUE,
  description  TEXT         NOT NULL,
  image        VARCHAR(255) NOT NULL,
  size         VARCHAR(30)  NOT NULL,
  price        INTEGER      NOT NULL CHECK (price > 0),   -- теңгемен
  is_available BOOLEAN      NOT NULL DEFAULT TRUE,        -- FALSE болса, сайтта көрсетілмейді
  sort_order   INTEGER      NOT NULL DEFAULT 0
);

-- 3. Кофехана аймақтары және ондағы үстел саны
CREATE TABLE zones (
  id           SERIAL PRIMARY KEY,
  code         VARCHAR(20)  NOT NULL UNIQUE,   -- quiet, social
  name         VARCHAR(50)  NOT NULL,
  description  VARCHAR(200) NOT NULL,
  tables_count SMALLINT     NOT NULL CHECK (tables_count > 0),        -- бір уақытта неше бронь қабылдайды
  max_guests   SMALLINT     NOT NULL CHECK (max_guests BETWEEN 1 AND 20) -- бір үстелдегі ең көп қонақ
);

-- 4. Клиенттер (телефон нөмірі бойынша бірегей)
CREATE TABLE customers (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(60) NOT NULL CHECK (char_length(name) >= 2),
  phone      VARCHAR(11) NOT NULL UNIQUE CHECK (phone ~ '^[78][0-9]{10}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Үстел броньдары
CREATE TABLE bookings (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id INTEGER     NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  zone_id     INTEGER     NOT NULL REFERENCES zones(id) ON DELETE RESTRICT,
  date        DATE        NOT NULL,
  time        TIME        NOT NULL CHECK (time BETWEEN '09:00' AND '20:00'),
  guests      SMALLINT    NOT NULL CHECK (guests >= 1),
  comment     VARCHAR(200),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX bookings_slot_idx ON bookings (zone_id, date, time);
CREATE INDEX bookings_customer_idx ON bookings (customer_id);

-- 6. Броньға алдын ала тапсырыс (қандай тағам, неше дана)
CREATE TABLE booking_items (
  booking_id   UUID     NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  menu_item_id INTEGER  NOT NULL REFERENCES menu_items(id) ON DELETE RESTRICT,
  quantity     SMALLINT NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  unit_price   INTEGER  NOT NULL CHECK (unit_price > 0),  -- тапсырыс кезіндегі баға
  PRIMARY KEY (booking_id, menu_item_id)
);

-- ---------------------------------------------------------------------
-- Бастапқы деректер
-- ---------------------------------------------------------------------
INSERT INTO categories (code, name, sort_order) VALUES
  ('coffee',  'Кофе',     1),
  ('dessert', 'Десерттер', 2);

INSERT INTO menu_items (category_id, name, description, image, size, price, sort_order) VALUES
  ((SELECT id FROM categories WHERE code='coffee'),  'Флэт уайт',           'Қос эспрессо мен жылы сүт. Кофенің қанық дәмін ұнататындарға.', 'photo-4.jpg', '200 мл',  1400, 1),
  ((SELECT id FROM categories WHERE code='dessert'), 'Құлпынайлы чизкейк',  'Нәзік ірімшік кремі, құлпынай және жидек тұздығы.',            'photo-1.jpg', '1 тілім', 2000, 2),
  ((SELECT id FROM categories WHERE code='coffee'),  'Капучино',            'Эспрессо, жылы сүт және қою, жұмсақ көбік.',                   'photo-4.jpg', '300 мл',  1300, 3),
  ((SELECT id FROM categories WHERE code='coffee'),  'Латте',               'Сүті мол, дәмі нәзік кофе. Асықпай ішетін сусын.',             'photo-5.jpg', '350 мл',  1500, 4),
  ((SELECT id FROM categories WHERE code='dessert'), 'Круассан',            'Құлпынай мен крем қосылған қытырлақ круассан.',                'photo-3.jpg', '1 дана',  1100, 5),
  ((SELECT id FROM categories WHERE code='dessert'), 'Классикалық чизкейк', 'Кілегейлі ірімшік пен жұқа печенье негізіндегі десерт.',       'photo-2.jpg', '1 тілім', 1800, 6);

INSERT INTO zones (code, name, description, tables_count, max_guests) VALUES
  ('quiet',  'Тыныш аймақ', 'Жеке жұмыс пен оқуға.',  3, 4),
  ('social', 'Ортақ аймақ', 'Достармен кездесуге.',   2, 6);

-- ---------------------------------------------------------------------
-- Пайдалы сұраулар (pgAdmin-де бөлек іске қосып көруге болады)
-- ---------------------------------------------------------------------
-- Барлық броньдар клиент және аймақ атауымен, тапсырыс сомасымен:
-- SELECT b.date, b.time, c.name, c.phone, z.name AS zone, b.guests,
--        COALESCE(SUM(bi.quantity * bi.unit_price), 0) AS preorder_total
-- FROM bookings b
-- JOIN customers c ON c.id = b.customer_id
-- JOIN zones z     ON z.id = b.zone_id
-- LEFT JOIN booking_items bi ON bi.booking_id = b.id
-- GROUP BY b.id, c.id, z.id
-- ORDER BY b.date, b.time;
