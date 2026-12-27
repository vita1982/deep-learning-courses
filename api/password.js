/* 学生自助修改密码：POST { old_password, new_password }（需已登录）
 * 教师（admin）账号密码由环境变量 ADMIN_PASSWORD 统一管控，不走此接口。
 * 修改成功后清除该账号全部会话（需用新密码重新登录）。 */
const bcrypt = require('bcryptjs');
const { sql, getBody, getSessionUser, clearSessionCookie, json } = require('./_db');

module.exports = async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return json(res, 405, { error: '仅支持 POST' });
    try {
        const user = await getSessionUser(req);
        if (!user) return json(res, 401, { error: '请先登录后再修改密码' });
        if (user.role === 'admin') {
            return json(res, 400, { error: '教师账号密码由后台统一设置，请通过教师后台环境变量修改' });
        }

        const body = await getBody(req);
        const oldPassword = String(body.old_password || '');
        const newPassword = String(body.new_password || '');

        if (!oldPassword) return json(res, 400, { error: '请输入当前密码' });
        if (newPassword.length < 6 || newPassword.length > 64) {
            return json(res, 400, { error: '新密码长度须为 6~64 位' });
        }
        if (oldPassword === newPassword) {
            return json(res, 400, { error: '新密码不能与当前密码相同' });
        }

        const { rows } = await sql`SELECT password_hash FROM users WHERE id = ${user.id} LIMIT 1`;
        if (!rows.length) return json(res, 404, { error: '账号不存在' });
        const ok = await bcrypt.compare(oldPassword, rows[0].password_hash);
        if (!ok) return json(res, 400, { error: '当前密码输入不正确' });

        const hash = await bcrypt.hash(newPassword, 10);
        await sql`UPDATE users SET password_hash = ${hash} WHERE id = ${user.id}`;
        await sql`DELETE FROM sessions WHERE user_id = ${user.id}`;
        clearSessionCookie(res);

        return json(res, 200, { ok: true, message: '密码修改成功，请使用新密码重新登录' });
    } catch (e) {
        return json(res, 500, { error: '服务器错误，请稍后重试' });
    }
};
