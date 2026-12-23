// ResultURL: Robokassa сообщает об успешной оплате. Проверяем подпись, шлём доступ к курсу и уведомление преподавателю.
import nodemailer from 'nodemailer';
import { verify, pass, isLive, fromHex, isEmail } from '../lib/robokassa.mjs';

const OWNER = 'lyubov.kisselyova@gmail.com';
const text = (t, status = 200) => new Response(t, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

export default async req => {
  const p = req.method === 'POST' ? new URLSearchParams(await req.text()) : new URL(req.url).searchParams;
  if (!verify(p, pass(2))) return text('bad sign', 400);

  const item = p.get('Shp_item') || '', inv = p.get('InvId'), sum = Number(p.get('OutSum')).toLocaleString('ru-RU') + ' ₸';
  const course = (process.env.COURSE_URL || '').trim(), chat = (process.env.COURSE_CHAT_URL || '').trim();
  const key = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s/g, '');
  if (!key) { console.error('Не заполнена GMAIL_APP_PASSWORD, платёж', inv); return text('mail not configured', 500); }
  const mail = nodemailer.createTransport(process.env.SMTP_URL || { service: 'gmail', auth: { user: OWNER, pass: key } });
  const from = { name: 'Lyubov Hillman · English with Lyubov', address: OWNER };
  const test = isLive() ? '' : '[ТЕСТ] ';

  let note = '';
  const email = fromHex(p.get('Shp_email'));
  if (item === 'gerund') {
    if (!course || !isEmail(email)) note = 'Письмо с доступом НЕ отправлено, отправьте ссылку вручную.';
    else try {
      await mail.sendMail({
        from, to: email, subject: test + 'Доступ к курсу «Герундий»',
        text: `Здравствуйте!\n\nСпасибо за оплату курса «Герундий» (${sum}).\n\nСсылка на курс: ${course}\n\nПри первом входе введите имя. В следующий раз вводите его точно так же: по нему сохраняются ваш прогресс и словарь.\n${chat ? `\nTelegram-чат курса: ${chat}\n` : ''}\nДоступ без ограничения по времени. Пожалуйста, не пересылайте ссылку другим.\n\nЕсли что-то не открывается, ответьте на это письмо или напишите в Telegram: https://t.me/eng_withlove\n\nЛюбовь Хиллман`,
      });
      note = 'Письмо с доступом отправлено покупателю.';
    } catch (e) { console.error('Письмо покупателю, платёж', inv, e.message); note = 'Письмо с доступом НЕ отправилось, отправьте ссылку вручную.'; }
  }
  const what = item === 'gerund' ? 'Курс «Герундий»' : item === 'club' ? 'Разговорный клуб, 1 месяц' : /^lessons_\d+$/.test(item) ? `Индивидуальные уроки: ${item.slice(8)}` : 'Оплата';
  try {
    await mail.sendMail({ from, to: OWNER, subject: `${test}Оплата ${sum}: ${what}`,
      text: `${what}\nСумма: ${sum}\nКонтакт: ${email || p.get('Shp_contact') || 'не указан'}\nНомер платежа: ${inv}\n${note}` });
  } catch (e) { console.error('Уведомление, платёж', inv, e.message); return text('mail error', 500); }
  return text('OK' + inv);
};
