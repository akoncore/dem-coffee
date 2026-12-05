-- DEM Coffee дерекқоры
-- pgAdmin: dem_coffee дерекқорын таңдап, Query Tool ашып, осы файлды толық іске қосыңыз (F5).

CREATE TABLE IF NOT EXISTS menu_items (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(100) NOT NULL UNIQUE,
  category    VARCHAR(20)  NOT NULL CHECK (category IN ('coffee', 'dessert')),
  image       VARCHAR(255) NOT NULL,
  description TEXT         NOT NULL,
  size        VARCHAR(30)  NOT NULL,
  price       INTEGER      NOT NULL CHECK (price > 0),
  sort_order  INTEGER      NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS bookings (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       VARCHAR(60) NOT NULL CHECK (char_length(name) >= 2),
  phone      VARCHAR(11) NOT NULL CHECK (phone ~ '^[78][0-9]{10}$'),
  date       DATE        NOT NULL,
  time       TIME        NOT NULL,
  guests     SMALLINT    NOT NULL CHECK (guests BETWEEN 1 AND 6),
  zone       VARCHAR(10) NOT NULL CHECK (zone IN ('quiet', 'social')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Бір аймақта бір уақытта бір ғана бронь
  CONSTRAINT bookings_slot_unique UNIQUE (date, time, zone)
);

INSERT INTO menu_items (name, category, image, description, size, price, sort_order) VALUES
  ('Флэт уайт',           'coffee',  'photo-4.jpg', 'Қос эспрессо мен жылы сүт. Кофенің қанық дәмін ұнататындарға.', '200 мл',  1400, 1),
  ('Құлпынайлы чизкейк',  'dessert', 'photo-1.jpg', 'Нәзік ірімшік кремі, құлпынай және жидек тұздығы.',            '1 тілім', 2000, 2),
  ('Капучино',            'coffee',  'photo-4.jpg', 'Эспрессо, жылы сүт және қою, жұмсақ көбік.',                   '300 мл',  1300, 3),
  ('Латте',               'coffee',  'photo-5.jpg', 'Сүті мол, дәмі нәзік кофе. Асықпай ішетін сусын.',             '350 мл',  1500, 4),
  ('Круассан',            'dessert', 'photo-3.jpg', 'Құлпынай мен крем қосылған қытырлақ круассан.',                '1 дана',  1100, 5),
  ('Классикалық чизкейк', 'dessert', 'photo-2.jpg', 'Кілегейлі ірімшік пен жұқа печенье негізіндегі десерт.',       '1 тілім', 1800, 6)
ON CONFLICT (name) DO NOTHING;
