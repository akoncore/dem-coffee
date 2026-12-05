# DEM Coffee — PostgreSQL (pgAdmin) қосу

Сайт енді мәзір мен броньдарды PostgreSQL дерекқорында сақтайды:
браузер → `server.js` (Node.js + Express) → PostgreSQL.

## 1. pgAdmin-де дерекқор жасау
1. pgAdmin ашып, сол жақтағы **Servers → PostgreSQL** серверіне қосылыңыз (орнату кезіндегі құпиясөз).
2. **Databases** → тінтуірдің оң жағы → **Create → Database…** → атауы: `dem_coffee` → **Save**.
3. `dem_coffee` таңдап, **Tools → Query Tool** ашыңыз.
4. **Open File** батырмасымен `database/schema.sql` файлын ашып, **Execute (F5)** басыңыз.
5. Тексеру: `dem_coffee → Schemas → public → Tables` ішінде `menu_items` (6 жол) және `bookings` кестелері пайда болады.

## 2. Серверді іске қосу
[Node.js](https://nodejs.org) (18+) орнатылған болуы керек.

```bash
npm install
cp .env.example .env      # Windows: copy .env.example .env
```
`.env` ішіне pgAdmin-дегі пайдаланушы мен құпиясөзді жазыңыз (`PGUSER`, `PGPASSWORD`).

```bash
npm start
```
Браузерде: http://localhost:3000 (index.html-ді тікелей ашпаңыз — сервер арқылы ашу керек).

## 3. Деректерді pgAdmin-де көру
`bookings` кестесі → оң жақ батырма → **View/Edit Data → All Rows**.
Мәзірді өзгерту үшін `menu_items` кестесіндегі атау/бағаны өңдеп, сақтаңыз (F6) — сайтты жаңартсаңыз, өзгеріс көрінеді.

## API
| Әдіс | Жол | Сипаттама |
|---|---|---|
| GET | `/api/menu` | Мәзір |
| GET | `/api/bookings?ids=…` | Осы браузерден жасалған броньдар |
| POST | `/api/bookings` | Жаңа бронь |
| DELETE | `/api/bookings/:id` | Броньнан бас тарту |
