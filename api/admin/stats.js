/* 教师看板数据：学生列表 + 全部进度 + 近期留言（仅教师） */
const { sql, getSessionUser, json } = require('../_db');

module.exports = async function handler(req, res) {
    if (req.method !== 'GET') return json(res, 405, { error: '仅支持 GET' });
    try {
        const user = await getSessionUser(req);
        if (!user) return json(res, 401, { error: '未登录' });
        if (user.role !== 'admin') return json(res, 403, { error: '仅教师账号可访问' });

        const users = await sql`
            SELECT id, student_id, name, role, created_at, term, disabled
            FROM users ORDER BY created_at ASC`;
        const progress = await sql`
            SELECT user_id, chapter, seconds, completed, updated_at
            FROM progress`;
        const comments = await sql`
            SELECT c.id, c.chapter, c.title, c.content, c.created_at, c.parent_id, c.pinned, u.name AS author
            FROM comments c JOIN users u ON u.id = c.user_id
            ORDER BY c.created_at DESC
            LIMIT 200`;
        const roster = await sql`
            SELECT student_id, name, created_at, term FROM roster ORDER BY created_at ASC`;

        const ct = await sql`SELECT COUNT(*)::int AS n FROM comments`;
        return json(res, 200, {
            comment_total: (ct.rows[0] && Number(ct.rows[0].n)) || 0,
            users: users.rows,
            progress: progress.rows,
            comments: comments.rows,
            roster: roster.rows
        });
    } catch (e) {
        return json(res, 500, { error: '服务器错误，请稍后重试' });
    }
};
