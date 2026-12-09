const PAGE_SIZE = 10;
const encoder = new TextEncoder();

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: encoder.encode(salt), iterations: 100000, hash: 'SHA-256' }, key, 256
  );
  return Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function onRequest({ request, env }) {
  const db = env.COMMENTS_DB;
  const url = new URL(request.url);
  if (request.method === 'GET') {
    const requested = Number(url.searchParams.get('page') ?? 1);
    if (!Number.isSafeInteger(requested) || requested < 1 || !Number.isSafeInteger(requested * PAGE_SIZE)) {
      return json({ error: '페이지 번호를 확인해 주세요.' }, 400);
    }
    const readPage = page => db.prepare(
      'SELECT id, display_name, body, created_at FROM guestbook_entries ORDER BY id DESC LIMIT ? OFFSET ?'
    ).bind(PAGE_SIZE, (page - 1) * PAGE_SIZE);
    const [count, rows] = await db.batch([
      db.prepare('SELECT COUNT(*) AS total FROM guestbook_entries'),
      readPage(requested)
    ]);
    const total = count.results[0].total;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(requested, pages);
    const items = requested === page ? rows.results : (await readPage(page).all()).results;
    return json({ items, total, page, pages });
  }
  if (!['POST', 'PUT', 'DELETE'].includes(request.method)) return json({ error: '지원하지 않는 요청입니다.' }, 405);
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return json({ error: 'JSON 형식이 필요합니다.' }, 415);
  }
  const data = await request.json().catch(() => null);
  const password = data?.password;
  if (typeof password !== 'string' || !password.trim() || password.length < 4 || password.length > 128) {
    return json({ error: '비밀번호는 4~128자로 입력해 주세요.' }, 400);
  }
  const body = typeof data.body === 'string' ? data.body.trim() : '';
  if (data.display_name !== undefined && (typeof data.display_name !== 'string' || data.display_name.trim().length > 40)) {
    return json({ error: '이름은 40자 이내로 입력해 주세요.' }, 400);
  }
  const name = data.display_name?.trim();
  if (request.method !== 'DELETE' && (!body || body.length > 2000)) {
    return json({ error: '내용은 1~2,000자로 입력해 주세요.' }, 400);
  }
  if (request.method === 'POST') {
    const salt = crypto.randomUUID();
    const hash = await hashPassword(password, salt);
    const item = await db.prepare(
      'INSERT INTO guestbook_entries (display_name, body, password_salt, password_hash, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id, display_name, body, created_at'
    ).bind(name ?? '', body, salt, hash, new Date().toISOString()).first();
    return json({ item }, 201);
  }
  if (!Number.isSafeInteger(data.id) || data.id < 1) return json({ error: '글 번호를 확인해 주세요.' }, 400);
  const entry = await db.prepare('SELECT password_salt, password_hash FROM guestbook_entries WHERE id = ?').bind(data.id).first();
  const missing = () => json({ error: '이미 삭제된 글입니다.' }, 404);
  if (!entry) return missing();
  const candidate = await hashPassword(password, entry.password_salt);
  if (!crypto.subtle.timingSafeEqual(encoder.encode(candidate), encoder.encode(entry.password_hash))) {
    return json({ error: '비밀번호가 맞지 않아요.' }, 403);
  }
  const result = request.method === 'PUT'
    ? await db.prepare('UPDATE guestbook_entries SET body = ?, display_name = COALESCE(?, display_name) WHERE id = ?').bind(body, name ?? null, data.id).run()
    : await db.prepare('DELETE FROM guestbook_entries WHERE id = ?').bind(data.id).run();
  return result.meta.changes ? json({ ok: true }) : missing();
}
