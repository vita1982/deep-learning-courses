/* 学习进度：GET 查询本人进度；POST 心跳累加时长 / 标记已读 */
const { sql, CHAPTERS, getBody, getSessionUser, json } = require('./_db');

module.exports = async function handler(req, res) {
    try {
        const user = await getSessionUser(req);
        if (!user) return json(res, 401, { error: '未登录' });

        if (req.method === 'GET') {
            const { rows } = await sql`
                SELECT chapter, seconds, completed, updated_at
                FROM progress WHERE user_id = ${user.id}`;
            return json(res, 200, { progress: rows });
        }

        if (req.method === 'POST') {
            const body = await getBody(req);
            const chapter = String(body.chapter || '');
            if (!CHAPTERS.includes(chapter)) {
                return json(res, 400, { error: '章节参数不正确' });
            }
            let seconds = parseInt(body.seconds, 10);
            if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
            if (seconds > 120) seconds = 120; /* 单次心跳上限，防刷 */
            const completed = body.completed === true;

            const { rows } = await sql`
                INSERT INTO progress (user_id, chapter, seconds, completed)
                VALUES (${user.id}, ${chapter}, ${seconds}, ${completed})
                ON CONFLICT (user_id, chapter)
                DO UPDATE SET
                    seconds = progress.seconds + EXCLUDED.seconds,
                    completed = progress.completed OR EXCLUDED.completed,
                    updated_at = NOW()
                RETURNING chapter, seconds, completed`;
            return json(res, 200, { ok: true, progress: rows[0] });
        }

        return json(res, 405, { error: '仅支持 GET/POST' });
    } catch (e) {
        return json(res, 500, { error: '服务器错误，请稍后重试' });
    }
};
