// Создаёт подписанный платёж Robokassa. Цены считаются здесь, пароли берутся из переменных Netlify.
import { isLive, login, pass, passName, sha, isEmail, toHex } from '../lib/robokassa.mjs';

const LESSON = 12000, CLUB = 30000, MAX_LESSONS = 12;
const GERUND_MIN = 2000, GERUND_MAX = 500000; // курс «Герундий»: сумму выбирает покупатель
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});
const word = n => n === 1 ? 'урок' : n < 5 ? 'урока' : 'уроков';

function settings() {
  // missing: только названия незаполненных переменных, без значений
  const missing = [!login() && 'ROBOKASSA_LOGIN', !pass(1) && passName(1)].filter(Boolean);
  return { live: isLive(), missing, ready: !missing.length };
}

export default async req => {
  const s = settings();
  if (req.method === 'GET') return json({ ready: s.ready, test: !s.live, missing: s.missing });
  if (req.method !== 'POST') return json({ error: 'Метод не поддерживается' }, 405);
  if (!s.ready) return json({ error: 'Оплата картой пока не настроена' }, 503);

  let b;
  try { b = await req.json(); } catch { b = null; }
  if (!b || typeof b !== 'object') return json({ error: 'Неверный запрос' }, 400);
  if (b.agree !== true) return json({ error: 'Нужно согласие с офертой' }, 400);
  // В тестовом режиме платёж открывается только со специальной ссылки
  if (!s.live && b.test !== true) return json({ error: 'Оплата картой пока не настроена' }, 503);

  const name = String(b.name || '').replace(/[^\p{L}\p{N} -]/gu, '').trim().slice(0, 40);
  // Только латиница и цифры: значение входит в подпись
  const contact = String(b.contact || '').trim().replace(/^@/, '').replace(/@/g, '_at_').replace(/\./g, '_').replace(/[^A-Za-z0-9_]/g, '').slice(0, 60);
  if (!name) return json({ error: 'Укажите имя' }, 400);
  if (contact.length < 4) return json({ error: 'Укажите ник в Telegram, номер телефона или email' }, 400);

  let sum, item, title;
  if (b.item === 'club') { sum = CLUB; item = 'club'; title = 'Разговорный клуб, 1 месяц'; }
  else if (b.item === 'lessons' && Number.isInteger(b.lessons) && b.lessons >= 1 && b.lessons <= MAX_LESSONS) {
    sum = LESSON * b.lessons; item = 'lessons_' + b.lessons; title = `Английский, ${b.lessons} ${word(b.lessons)}`;
  } else if (b.item === 'gerund') {
    if (!Number.isInteger(b.amount) || b.amount < GERUND_MIN || b.amount > GERUND_MAX) return json({ error: 'Укажите сумму целым числом от 2 000 ₸ до 500 000 ₸' }, 400);
    sum = b.amount; item = 'gerund'; title = 'Онлайн-курс Герундий';
  } else return json({ error: 'Выберите от 1 до 12 уроков' }, 400);

  // Для курса нужен email: на него уходит ссылка. В подписи он в hex, чтобы не зависеть от кодирования @ и точек
  const email = String(b.contact || '').trim();
  if (item === 'gerund' && !isEmail(email)) return json({ error: 'Укажите email: на него придёт доступ к курсу' }, 400);
  const shp = { Shp_contact: contact, ...(item === 'gerund' && { Shp_email: toHex(email) }), Shp_item: item };

  const outSum = sum.toFixed(2);
  // InvId не передаём (пустое место в подписи): номер присваивает Robokassa
  const base = [login(), outSum, '', pass(1), ...Object.entries(shp).map(([k, v]) => `${k}=${v}`)].join(':');
  const fields = {
    MerchantLogin: login(), OutSum: outSum, Description: `${title}, ${name}`.slice(0, 100),
    SignatureValue: sha(base),
    Culture: 'ru', Encoding: 'utf-8', ...(isEmail(email) && { Email: email }), ...shp,
  };
  if (!s.live) fields.IsTest = '1';
  return json({ url: 'https://auth.robokassa.kz/Merchant/Index.aspx', fields });
};
