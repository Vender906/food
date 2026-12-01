/**
 * Допоміжний сервер лише для розробки (`npm run dev`): /api/fetch завантажує сторінку чи картинку
 * за посиланням для імпорту рецептів (браузер сам не може через CORS).
 * На опублікованому сайті (GitHub Pages) цього сервера немає — там імпорт іде через публічних посередників.
 */
import type { Plugin, Connect } from 'vite';

const MAX_FETCH = 8 * 1024 * 1024;

function send(res: import('node:http').ServerResponse, code: number, body: unknown) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

async function fetchRemote(url: string, asImage: boolean) {
  const u = new URL(url);
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Підтримуються лише http/https посилання');
  const r = await fetch(u, {
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36',
      'Accept-Language': 'uk,ru;q=0.8,en;q=0.6',
      Accept: asImage ? 'image/*' : 'text/html,application/xhtml+xml',
    },
  });
  if (!r.ok) throw new Error(`Сайт відповів ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX_FETCH) throw new Error('Завеликий файл');
  const type = r.headers.get('content-type') ?? '';
  if (asImage) {
    if (!type.startsWith('image/')) throw new Error('Це не зображення');
    return { dataUrl: `data:${type.split(';')[0]};base64,${buf.toString('base64')}` };
  }
  return { url: r.url, html: buf.toString('utf8') };
}

function handler(): Connect.NextHandleFunction {
  return async (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const at = url.pathname.indexOf('/api/fetch');
    if (at < 0 || req.method !== 'GET') return next();
    try {
      const target = url.searchParams.get('url');
      if (!target) return send(res, 400, { error: 'Немає посилання' });
      return send(res, 200, await fetchRemote(target, url.searchParams.get('image') === '1'));
    } catch (e) {
      return send(res, 500, { error: (e as Error).message });
    }
  };
}

export function devFetchPlugin(): Plugin {
  return {
    name: 'food-dev-fetch',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(handler());
    },
  };
}
