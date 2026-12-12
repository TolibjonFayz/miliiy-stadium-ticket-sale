// Matches, pricing and translations. Demo fixtures: replace with the club/federation API.
export const MATCHES = [
  { id: 'uzb-jpn', home: "O'zbekiston", away: 'Yaponiya', homeEn: 'Uzbekistan', awayEn: 'Japan', homeRu: 'Узбекистан', awayRu: 'Япония', comp: { uz: "Do'stona o'yin", ru: 'Товарищеский матч', en: 'International friendly' }, date: '2027-03-26T19:30:00+05:00', mult: 1.0, seed: 1201 },
  { id: 'bun-pak', home: 'Bunyodkor', away: 'Paxtakor', homeEn: 'Bunyodkor', awayEn: 'Pakhtakor', homeRu: 'Бунёдкор', awayRu: 'Пахтакор', comp: { uz: 'Superliga · Toshkent derbisi', ru: 'Суперлига · Ташкентское дерби', en: 'Super League · Tashkent derby' }, date: '2027-04-10T18:00:00+05:00', mult: 0.2, seed: 3307 },
  { id: 'uzb-aus', home: "O'zbekiston", away: 'Avstraliya', homeEn: 'Uzbekistan', awayEn: 'Australia', homeRu: 'Узбекистан', awayRu: 'Австралия', comp: { uz: "Do'stona o'yin", ru: 'Товарищеский матч', en: 'International friendly' }, date: '2027-06-08T20:00:00+05:00', mult: 0.9, seed: 5519 },
];

export const T = {
  uz: {
    tickets: 'Chiptalar', choose: 'Joy tanlash', allSections: 'Barcha sektorlar', section: 'Sektor', row: 'Qator', seat: "O'rin",
    seatsFrom: (n, p) => `${n} ta bo'sh joy · ${p} dan`, pickFree: "Bo'sh joyni tanlang", buy: 'Shu joyni olish', addCart: "Savatga qo'shish",
    viewFrom: "Joydan ko'rinish", back: 'Orqaga', cart: 'Savat', checkout: "To'lovga o'tish", total: 'Jami', empty: "Savat bo'sh",
    name: 'Ism familiya', phone: 'Telefon', pay: "To'lash", paying: "To'lov amalga oshirilmoqda…", paid: "To'lov qabul qilindi!", ticketsReady: 'Chiptalaringiz tayyor',
    lower: 'Pastki yarus', upper: 'Yuqori yarus', sold: 'Sotilgan', free: "Bo'sh", yours: 'Tanlangan', hint: 'Sektorni tanlash uchun bosing',
    demo: "Demo rejim: to'lov haqiqiy emas", roof: 'Tom', heat: 'Narxlar', heroSub: "Toshkent · 34 000 o'rin", explore: 'Stadionni aylanish',
    remove: "O'chirish", close: 'Yopish', seatsSelected: (n) => `${n} ta joy`, download: 'Chiptani saqlash', matchday: "O'yin kuni", gate: 'Kirish',
    loading: 'Stadion yuklanmoqda', method: "To'lov usuli", watch: "O'yinni tomosha qilish", install: "Ilovani o'rnatish", iosInstall: "Ulashish ⎋ tugmasini bosing, so'ng «Uy ekraniga qo'shish»ni tanlang", replay: 'TAKROR', exitTv: 'Chiqish', day: 'Kunduz', night: 'Tun', sunset: 'Kechqurun', drag: "Atrofga qarash uchun torting",
  },
  ru: {
    tickets: 'Билеты', choose: 'Выбрать место', allSections: 'Все секторы', section: 'Сектор', row: 'Ряд', seat: 'Место',
    seatsFrom: (n, p) => `${n} свободных · от ${p}`, pickFree: 'Выберите свободное место', buy: 'Купить это место', addCart: 'В корзину',
    viewFrom: 'Вид с места', back: 'Назад', cart: 'Корзина', checkout: 'К оплате', total: 'Итого', empty: 'Корзина пуста',
    name: 'Имя и фамилия', phone: 'Телефон', pay: 'Оплатить', paying: 'Проводим оплату…', paid: 'Оплата прошла!', ticketsReady: 'Ваши билеты готовы',
    lower: 'Нижний ярус', upper: 'Верхний ярус', sold: 'Продано', free: 'Свободно', yours: 'Выбрано', hint: 'Нажмите, чтобы выбрать сектор',
    demo: 'Демо-режим: оплата не настоящая', roof: 'Крыша', heat: 'Цены', heroSub: 'Ташкент · 34 000 мест', explore: 'Осмотреть стадион',
    remove: 'Удалить', close: 'Закрыть', seatsSelected: (n) => `${n} мест`, download: 'Сохранить билет', matchday: 'День матча', gate: 'Вход',
    loading: 'Загружаем стадион', method: 'Способ оплаты', watch: 'Смотреть матч', install: 'Установить приложение', iosInstall: 'Нажмите «Поделиться» ⎋, затем «На экран «Домой»»', replay: 'ПОВТОР', exitTv: 'Выйти', day: 'День', night: 'Ночь', sunset: 'Закат', drag: 'Потяните, чтобы осмотреться',
  },
  en: {
    tickets: 'Tickets', choose: 'Choose a seat', allSections: 'All sections', section: 'Section', row: 'Row', seat: 'Seat',
    seatsFrom: (n, p) => `${n} seats free · from ${p}`, pickFree: 'Pick a free seat', buy: 'Buy this seat', addCart: 'Add to cart',
    viewFrom: 'View from seat', back: 'Back', cart: 'Cart', checkout: 'Checkout', total: 'Total', empty: 'Your cart is empty',
    name: 'Full name', phone: 'Phone', pay: 'Pay', paying: 'Processing payment…', paid: 'Payment received!', ticketsReady: 'Your tickets are ready',
    lower: 'Lower tier', upper: 'Upper tier', sold: 'Sold', free: 'Free', yours: 'Selected', hint: 'Click a section to choose',
    demo: 'Demo mode: no real payment', roof: 'Roof', heat: 'Prices', heroSub: 'Tashkent · 34,000 seats', explore: 'Explore the stadium',
    remove: 'Remove', close: 'Close', seatsSelected: (n) => `${n} seats`, download: 'Save ticket', matchday: 'Matchday', gate: 'Gate',
    loading: 'Loading the stadium', method: 'Payment method', watch: 'Watch the match', install: 'Install the app', iosInstall: 'Tap Share ⎋, then “Add to Home Screen”', replay: 'REPLAY', exitTv: 'Exit', day: 'Day', night: 'Night', sunset: 'Sunset', drag: 'Drag to look around',
  },
};

export const fmtUZS = (n) => `${Math.round(n / 1000) * 1000}`.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + " so'm";

export function matchLabel(m, lang) {
  const h = lang === 'en' ? m.homeEn : lang === 'ru' ? m.homeRu : m.home;
  const a = lang === 'en' ? m.awayEn : lang === 'ru' ? m.awayRu : m.away;
  return { home: h, away: a, comp: m.comp[lang] };
}

export function matchWhen(m, lang) {
  const d = new Date(m.date);
  if (lang === 'uz') {
    const tz = new Date(d.getTime() + 5 * 3600e3); // Asia/Tashkent, UTC+5 (no DST)
    const W = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
    const M = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
    const hh = String(tz.getUTCHours()).padStart(2, '0'), mm = String(tz.getUTCMinutes()).padStart(2, '0');
    return `${W[tz.getUTCDay()]}, ${tz.getUTCDate()}-${M[tz.getUTCMonth()]} ${tz.getUTCFullYear()} · ${hh}:${mm}`;
  }
  const loc = lang === 'ru' ? 'ru-RU' : 'en-GB';
  try {
    return d.toLocaleString(loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tashkent' });
  } catch { return d.toISOString().slice(0, 16).replace('T', ' '); }
}

export const priceOf = (section, match) => Math.round((section.price * match.mult) / 5000) * 5000;

export const GATES = { W: 1, N: 2, E: 3, S: 4 }; // entrances 1–4 as on the stadium plan

// Kit colours per match (shirt / shorts / socks / goalkeeper)
const UZB = { shirt: '#f4f6f8', shorts: '#1e3a8a', socks: '#f4f6f8', gk: '#16a34a' };
export const KITS = {
  'uzb-jpn': { home: UZB, away: { shirt: '#1d3f9e', shorts: '#ffffff', socks: '#1d3f9e', gk: '#f59e0b' } },
  'bun-pak': { home: { shirt: '#f6c915', shorts: '#1e40af', socks: '#f6c915', gk: '#111827' }, away: { shirt: '#0f8a3c', shorts: '#ffffff', socks: '#0f8a3c', gk: '#f97316' } },
  'uzb-aus': { home: UZB, away: { shirt: '#f3c623', shorts: '#0b6b3a', socks: '#f3c623', gk: '#7c3aed' } },
};

// three-letter codes for the TV score bug
export const SHORT = { Uzbekistan: 'UZB', Japan: 'JPN', Australia: 'AUS', Bunyodkor: 'BUN', Pakhtakor: 'PAK' };
