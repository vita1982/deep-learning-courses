/* 公共模块：数据库连接、建表、会话工具 */
const { sql } = require('@vercel/postgres');
const bcrypt = require('bcryptjs');

const CHAPTERS = ['intro', 'dl-basics', 'dnn', 'cnn', 'rnn', 'attention'];
const BOARDS = ['general'].concat(CHAPTERS);

let initPromise = null;

async function init() {
    await sql`CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        student_id TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'student',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
    await sql`CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ NOT NULL
    )`;
    await sql`CREATE TABLE IF NOT EXISTS progress (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        chapter TEXT NOT NULL,
        seconds INTEGER NOT NULL DEFAULT 0,
        completed BOOLEAN NOT NULL DEFAULT FALSE,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, chapter)
    )`;
    await sql`CREATE TABLE IF NOT EXISTS comments (
        id SERIAL PRIMARY KEY,
        chapter TEXT NOT NULL,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
    await sql`CREATE TABLE IF NOT EXISTS roster (
        student_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
    /* 讨论区扩展字段：主题标题、楼中楼回复父帖、置顶（旧数据默认 NULL/FALSE，完全兼容） */
    await sql`ALTER TABLE comments ADD COLUMN IF NOT EXISTS title TEXT`;
    await sql`ALTER TABLE comments ADD COLUMN IF NOT EXISTS parent_id INTEGER REFERENCES comments(id) ON DELETE CASCADE`;
    await sql`ALTER TABLE comments ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT FALSE`;
    await sql`CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments (parent_id, created_at)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_comments_chapter ON comments (chapter, created_at)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at)`;
    /* 学期分组与账号停用：term 为空表示未分组；disabled 保留学习数据、禁止登录 */
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS term TEXT`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS disabled BOOLEAN NOT NULL DEFAULT FALSE`;
    await sql`ALTER TABLE roster ADD COLUMN IF NOT EXISTS term TEXT`;
    /* 教师账号：以 ADMIN_PASSWORD 环境变量为准，不存在则创建、不一致则同步 */
    const adminPass = process.env.ADMIN_PASSWORD;
    if (adminPass) {
        const { rows } = await sql`SELECT id, password_hash FROM users WHERE role = 'admin' LIMIT 1`;
        if (rows.length === 0) {
            const hash = await bcrypt.hash(adminPass, 10);
            await sql`INSERT INTO users (student_id, name, password_hash, role)
                      VALUES ('admin', '教师', ${hash}, 'admin')
                      ON CONFLICT (student_id) DO NOTHING`;
        } else {
            const match = await bcrypt.compare(adminPass, rows[0].password_hash);
            if (!match) {
                const hash = await bcrypt.hash(adminPass, 10);
                await sql`UPDATE users SET password_hash = ${hash} WHERE id = ${rows[0].id}`;
            }
        }
    }
}

function ensureDb() {
    if (!initPromise) {
        initPromise = init().catch(function (e) { initPromise = null; throw e; });
    }
    return initPromise;
}

/* 读取 JSON 请求体（兼容 Vercel 自动解析与原始流） */
async function getBody(req) {
    if (req.body && typeof req.body === 'object') return req.body;
    if (typeof req.body === 'string') {
        try { return JSON.parse(req.body); } catch (e) { return {}; }
    }
    return new Promise((resolve, reject) => {
        let data = '';
        req.on('data', (c) => { data += c; if (data.length > 100000) req.destroy(); });
        req.on('end', () => {
            if (!data) return resolve({});
            try { resolve(JSON.parse(data)); } catch (e) { reject(new Error('请求体不是合法 JSON')); }
        });
        req.on('error', reject);
    });
}

function setSessionCookie(res, token, maxAgeSec) {
    res.setHeader('Set-Cookie',
        `dl_session=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}`);
}

function clearSessionCookie(res) {
    res.setHeader('Set-Cookie',
        'dl_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0');
}

function getTokenFromReq(req) {
    const cookie = req.headers.cookie || '';
    const m = cookie.match(/(?:^|;\s*)dl_session=([a-f0-9]{64})/);
    return m ? m[1] : null;
}

async function getSessionUser(req) {
    await ensureDb();
    const token = getTokenFromReq(req);
    if (!token) return null;
    const { rows } = await sql`
        SELECT u.id, u.student_id, u.name, u.role, u.term
        FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token = ${token} AND s.expires_at > NOW() AND u.disabled = FALSE
        LIMIT 1`;
    return rows[0] || null;
}

function json(res, status, obj) {
    res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(obj));
}

module.exports = {
    sql, CHAPTERS, BOARDS, ensureDb, getBody,
    setSessionCookie, clearSessionCookie, getTokenFromReq, getSessionUser, json
};
