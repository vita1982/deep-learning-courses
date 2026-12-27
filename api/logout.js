/* 退出登录：删除服务端会话并清除 Cookie */
const { sql, ensureDb, getTokenFromReq, clearSessionCookie, json } = require('./_db');

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') return json(res, 405, { error: '仅支持 POST' });
    try {
        await ensureDb();
        const token = getTokenFromReq(req);
        if (token) await sql`DELETE FROM sessions WHERE token = ${token}`;
        clearSessionCookie(res);
        return json(res, 200, { ok: true });
    } catch (e) {
        return json(res, 500, { error: '服务器错误，请稍后重试' });
    }
};
