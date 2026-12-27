/* 注册：学号 + 姓名 + 密码 + 班级口令 */
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { sql, ensureDb, getBody, setSessionCookie, json } = require('./_db');

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') return json(res, 405, { error: '仅支持 POST' });
    try {
        await ensureDb();
        const body = await getBody(req);
        const studentId = String(body.student_id || '').trim();
        const name = String(body.name || '').trim();
        const password = String(body.password || '');
        const classKey = String(body.class_key || '');

        if (!process.env.CLASS_KEY) {
            return json(res, 503, { error: '系统暂未开放注册，请联系任课教师' });
        }
        if (classKey !== process.env.CLASS_KEY) {
            return json(res, 403, { error: '班级口令不正确' });
        }
        if (!/^[A-Za-z0-9_-]{2,32}$/.test(studentId)) {
            return json(res, 400, { error: '学号格式不正确（2~32 位字母、数字、下划线或连字符）' });
        }
        if (studentId.toLowerCase() === 'admin') {
            return json(res, 400, { error: '该学号不可注册' });
        }
        if (!name || name.length > 32) {
            return json(res, 400, { error: '请填写姓名（不超过 32 字）' });
        }
        if (password.length < 6 || password.length > 64) {
            return json(res, 400, { error: '密码长度须为 6~64 位' });
        }

        const hash = await bcrypt.hash(password, 10);
        let userRow;
        try {
            const { rows } = await sql`
                INSERT INTO users (student_id, name, password_hash)
                VALUES (${studentId}, ${name}, ${hash})
                RETURNING id, student_id, name, role`;
            userRow = rows[0];
        } catch (e) {
            if (String(e.message || '').includes('unique')) {
                return json(res, 409, { error: '该学号已注册，请直接登录' });
            }
            throw e;
        }

        /* 注册成功即自动登录 */
        const token = crypto.randomBytes(32).toString('hex');
        await sql`INSERT INTO sessions (token, user_id, expires_at)
                  VALUES (${token}, ${userRow.id}, NOW() + INTERVAL '30 days')`;
        setSessionCookie(res, token, 30 * 24 * 3600);
        return json(res, 200, { ok: true, user: { student_id: userRow.student_id, name: userRow.name, role: userRow.role } });
    } catch (e) {
        return json(res, 500, { error: '服务器错误，请稍后重试' });
    }
};
