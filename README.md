# DEM Coffee — кофехана сайты (PostgreSQL + pgAdmin)

Мәзір, аймақтар, клиенттер, броньдар және алдын ала тапсырыстар **PostgreSQL** дерекқорында сақталады.
Дерекқорды **pgAdmin** арқылы көріп, өңдеуге болады.

## Жоба құрылымы
```
dem-coffee/
├── public/              ← браузерге берілетін файлдар
│   ├── index.html
│   ├── app.js           ← fetch('/api/...') арқылы серверге сұрау жібереді
│   ├── style.css
│   └── *.jpg
├── server.js            ← Node.js (Express) сервер: API + PostgreSQL-ге қосылу
├── database/schema.sql  ← 6 кесте + бастапқы деректер (pgAdmin-де іске қосылады)
├── docs/                ← ER-диаграмма және байланыс сызбасы
├── .env.example         ← дерекқорға қосылу баптаулары
└── package.json
```

## Сайт дерекқормен қалай байланысады

![Байланыс сызбасы](docs/architecture.png)

```mermaid
flowchart TB
    U["👤 Пайдаланушы<br/>сайтта бронь жасайды"]
    A["<b>1. Браузер</b><br/>public/index.html + app.js<br/>fetch('/api/bookings', POST)"]
    E["<b>2. Node.js сервер</b><br/>server.js (Express, порт 3000)<br/>деректерді тексереді"]
    P["<b>3. pg кітапханасы</b><br/>.env арқылы қосылады<br/>INSERT INTO bookings ..."]
    DB[("<b>4. PostgreSQL</b><br/>dem_coffee дерекқоры<br/>6 кесте, порт 5432")]
    G["<b>pgAdmin</b><br/>сол дерекқорды<br/>көру және өңдеу"]

    U --> A
    A -- "HTTP сұрау (JSON)" --> E
    E --> P
    P -- "SQL сұрау" --> DB
    DB -. "нәтиже" .-> P
    P -.-> E
    E -. "JSON жауап" .-> A
    G <-- "қосылады" --> DB
```

1. **Браузер** (`public/app.js`) дерекқорға тікелей қосылмайды. Ол серверге HTTP сұрау жібереді, мысалы `fetch('/api/bookings', {method: 'POST', body: ...})`.
2. **Сервер** (`server.js`) сұрауды қабылдап, деректерді тексереді: телефон пішімі, бос үстел бар-жоғы, қонақ саны.
3. Сервер **`pg`** кітапханасы арқылы PostgreSQL-ге SQL сұрау жібереді. Қосылу деректері (`PGHOST`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`) `.env` файлынан алынады.
4. **PostgreSQL** нәтижені қайтарады, сервер оны JSON-ға айналдырып браузерге жібереді, `app.js` оны бетке шығарады.
5. **pgAdmin** — сол `dem_coffee` дерекқорына қосылатын бағдарлама. Сайттан жасалған бронь pgAdmin-де бірден көрінеді, ал pgAdmin-де өзгертілген мәзір сайтта көрінеді.

### API маршруттары
| Әдіс | Жол | Не істейді | Қай кестелер |
|---|---|---|---|
| GET | `/api/menu` | Мәзір және санаттар | `menu_items`, `categories` |
| GET | `/api/zones` | Аймақтар | `zones` |
| GET | `/api/availability?date=&zone=` | Әр сағаттағы бос үстел саны | `zones`, `bookings` |
| GET | `/api/bookings?ids=` | Осы браузерден жасалған броньдар | `bookings`, `customers`, `zones`, `booking_items`, `menu_items` |
| POST | `/api/bookings` | Жаңа бронь (бір транзакцияда) | `customers`, `bookings`, `booking_items` |
| DELETE | `/api/bookings/:id` | Броньнан бас тарту | `bookings` (+ `booking_items` каскадпен) |

## ER-диаграмма

![ER-диаграмма](docs/er-diagram.png)

```mermaid
erDiagram
    categories ||--o{ menu_items : "санатқа жатады"
    customers  ||--o{ bookings : "жасайды"
    zones      ||--o{ bookings : "орналасады"
    bookings   ||--o{ booking_items : "құрамында"
    menu_items ||--o{ booking_items : "тапсырылады"

    categories {
        serial id PK
        varchar code UK "coffee, dessert"
        varchar name
        int sort_order
    }
    menu_items {
        serial id PK
        int category_id FK
        varchar name UK
        text description
        varchar image
        varchar size
        int price "теңге"
        boolean is_available
        int sort_order
    }
    zones {
        serial id PK
        varchar code UK "quiet, social"
        varchar name
        varchar description
        smallint tables_count "үстел саны"
        smallint max_guests
    }
    customers {
        serial id PK
        varchar name
        varchar phone UK
        timestamptz created_at
    }
    bookings {
        uuid id PK
        int customer_id FK
        int zone_id FK
        date date
        time time
        smallint guests
        varchar comment
        timestamptz created_at
    }
    booking_items {
        uuid booking_id PK,FK
        int menu_item_id PK,FK
        smallint quantity
        int unit_price
    }
```

### Кестелер
| Кесте | Мақсаты | Байланыстар |
|---|---|---|
| `categories` | Мәзір санаттары (Кофе, Десерттер) | 1 санатта көп тағам |
| `menu_items` | Тағамдар мен сусындар, бағасы | `category_id → categories.id` |
| `zones` | Аймақтар, үстел саны, ең көп қонақ | 1 аймақта көп бронь |
| `customers` | Клиенттер (телефон бірегей) | 1 клиентте көп бронь |
| `bookings` | Үстел броньдары | `customer_id → customers.id`, `zone_id → zones.id` |
| `booking_items` | Броньға алдын ала тапсырыс | `booking_id → bookings.id`, `menu_item_id → menu_items.id` (көп-көпке байланыс) |

### Сайт логикасы
- Мәзір, санат сүзгілері және аймақтар дерекқордан жүктеледі.
- Күн мен аймақты таңдағанда әр сағаттағы **бос үстел саны** көрсетіледі. Толған уақытты таңдауға болмайды.
- Қонақ саны аймақтың `max_guests` мәнімен шектеледі.
- Бір телефон нөмірі — бір клиент: қайта брондағанда жаңа клиент жасалмайды.
- Броньға кофе мен десертке **алдын ала тапсырыс** қосуға болады. Баға тапсырыс кезінде `unit_price` бағанына сақталады.
- Бронь бір транзакцияда жазылады, сондықтан қате шықса, жартылай дерек қалмайды.

## Іске қосу

### 1. pgAdmin-де дерекқор жасау
1. pgAdmin ашып, **Servers → PostgreSQL** серверіне қосылыңыз.
2. **Databases** үстінде тінтуірдің оң жағын басып, **Create → Database…** таңдаңыз. Атауы: `dem_coffee` → **Save**.
3. `dem_coffee` таңдап, **Tools → Query Tool** ашыңыз.
4. 📂 **Open File** арқылы `database/schema.sql` ашып, **F5** басыңыз.
5. `dem_coffee → Schemas → public → Tables` (оң жақ батырма → **Refresh**) ішінде 6 кесте пайда болады.

> Скрипт ескі кестелерді жойып, қайта жасайды. Бұрын ескі нұсқасын іске қосқан болсаңыз, жай қайта іске қосыңыз.

**pgAdmin-де ER-диаграмманы көру:** `dem_coffee` үстінде тінтуірдің оң жағын басып, **ERD For Database** таңдаңыз.

### 2. Серверді іске қосу
[Node.js](https://nodejs.org) 18+ керек.
```bash
npm install
cp .env.example .env      # Windows: copy .env.example .env
```
`.env` ішіне pgAdmin-дегі құпиясөзді жазыңыз (`PGPASSWORD=...`), содан кейін:
```bash
npm start
```
Браузерде: **http://localhost:3000**

### 3. Деректерді pgAdmin-де көру
Кесте үстінде тінтуірдің оң жағын басып, **View/Edit Data → All Rows** таңдаңыз. Барлық броньдарды бір кестеде көру үшін Query Tool-да:
```sql
SELECT b.date, b.time, c.name, c.phone, z.name AS zone, b.guests,
       COALESCE(SUM(bi.quantity * bi.unit_price), 0) AS preorder_total
FROM bookings b
JOIN customers c ON c.id = b.customer_id
JOIN zones z     ON z.id = b.zone_id
LEFT JOIN booking_items bi ON bi.booking_id = b.id
GROUP BY b.id, c.id, z.id
ORDER BY b.date, b.time;
```
