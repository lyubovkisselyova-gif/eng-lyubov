// Страница «Спасибо»: отдаёт ссылку на курс, только если Robokassa вернула покупателя с верной подписью.
import { verify, pass } from '../lib/robokassa.mjs';
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
export default async req => {
  if (req.method !== 'POST') return json({}, 405);
  const p = new URLSearchParams(await req.text());
  if (p.get('Shp_item') !== 'gerund' || !verify(p, pass(1))) return json({}, 403);
  const url = (process.env.COURSE_URL || '').trim();
  return url ? json({ url, chat: (process.env.COURSE_CHAT_URL || '').trim() }) : json({}, 404);
};
