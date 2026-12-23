// Общие функции Robokassa. Пароли только в переменных Netlify.
import { createHash, timingSafeEqual } from 'node:crypto';

const env = k => (process.env[k] || '').trim();
export const isLive = () => env('ROBOKASSA_TEST') === '0'; // боевой режим только при явном 0
export const login = () => env('ROBOKASSA_LOGIN');
export const pass = n => env(isLive() ? `ROBOKASSA_PASS${n}` : `ROBOKASSA_TEST_PASS${n}`);
export const passName = n => isLive() ? `ROBOKASSA_PASS${n}` : `ROBOKASSA_TEST_PASS${n}`;
export const sha = s => createHash('sha256').update(s, 'utf8').digest('hex');
export const isEmail = s => /^[^\s@<>"',;:\\]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(s) && s.length <= 80;
export const toHex = s => Buffer.from(s, 'utf8').toString('hex');
export const fromHex = s => /^([0-9a-f]{2})+$/i.test(s || '') ? Buffer.from(s, 'hex').toString('utf8') : '';

// Подпись уведомления (пароль 2) или возврата покупателя (пароль 1): OutSum:InvId:пароль:Shp_*
export function verify(params, password) {
  const got = String(params.get('SignatureValue') || '').toLowerCase();
  if (!password || !/^[0-9a-f]{64}$/.test(got)) return false;
  const shp = [...params.keys()].filter(k => /^shp_/i.test(k)).sort().map(k => `${k}=${params.get(k)}`);
  const want = sha([params.get('OutSum') || '', params.get('InvId') || '', password, ...shp].join(':'));
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}
