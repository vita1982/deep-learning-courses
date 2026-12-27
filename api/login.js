/* 登录：学号 + 密码 */
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { sql, ensureDb, getBody, setSessionCookie, json } = require('./_db');

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') return json(res, 405, { error: '仅支持 POST' });
    try {
        await ensureDb();
        const body = await getBody(req);
        const studentId = String(body.student_id || '').trim();
        const password = String(body.password || '');
        if (!studentId || !password) {
            return json(res, 400, { error: '请填写学号和密码' });
        }
        const { rows } = await sql`
            SELECT id, student_id, name, role, password_hash, disabled
            FROM users WHERE student_id = ${studentId} LIMIT 1`;
        const user = rows[0];
        if (!user) return json(res, 401, { error: '学号或密码不正确' });
        const ok = await bcrypt.compare(password, user.password_hash);
        if (!ok) return json(res, 401, { error: '学号或密码不正确' });
        if (user.disabled) {
            return json(res, 403, { error: '该账号已停用（所属学期课程已结束），如需恢复请联系任课教师' });
        }

        /* 顺手清理过期会话 */
        await sql`DELETE FROM sessions WHERE expires_at < NOW()`;

        const token = crypto.randomBytes(32).toString('hex');
        await sql`INSERT INTO sessions (token, user_id, expires_at)
                  VALUES (${token}, ${user.id}, NOW() + INTERVAL '30 days')`;
        setSessionCookie(res, token, 30 * 24 * 3600);
        return json(res, 200, { ok: true, user: { student_id: user.student_id, name: user.name, role: user.role } });
    } catch (e) {
        return json(res, 500, { error: '服务器错误，请稍后重试' });
    }
};
