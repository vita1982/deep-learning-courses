/* 章节留言板：GET 列表（需登录）；POST 发表（需登录）；DELETE 删除（仅教师） */
const { sql, CHAPTERS, getBody, getSessionUser, json } = require('./_db');

module.exports = async function handler(req, res) {
    try {
        const user = await getSessionUser(req);
        if (!user) return json(res, 401, { error: '未登录' });

        if (req.method === 'GET') {
            const chapter = String((req.query && req.query.chapter) || '');
            if (!CHAPTERS.includes(chapter)) {
                return json(res, 400, { error: '章节参数不正确' });
            }
            const { rows } = await sql`
                SELECT c.id, c.content, c.created_at, u.name AS author, u.role AS author_role
                FROM comments c JOIN users u ON u.id = c.user_id
                WHERE c.chapter = ${chapter}
                ORDER BY c.created_at ASC
                LIMIT 300`;
            return json(res, 200, { comments: rows });
        }

        if (req.method === 'POST') {
            const body = await getBody(req);
            const chapter = String(body.chapter || '');
            const content = String(body.content || '').trim();
            if (!CHAPTERS.includes(chapter)) {
                return json(res, 400, { error: '章节参数不正确' });
            }
            if (!content) return json(res, 400, { error: '留言内容不能为空' });
            if (content.length > 500) return json(res, 400, { error: '留言不能超过 500 字' });
            const { rows } = await sql`
                INSERT INTO comments (chapter, user_id, content)
                VALUES (${chapter}, ${user.id}, ${content})
                RETURNING id, content, created_at`;
            return json(res, 200, {
                ok: true,
                comment: { ...rows[0], author: user.name, author_role: user.role }
            });
        }

        if (req.method === 'DELETE') {
            if (user.role !== 'admin') return json(res, 403, { error: '仅教师可删除留言' });
            const body = await getBody(req);
            const id = parseInt(body.id, 10);
            if (!Number.isFinite(id)) return json(res, 400, { error: '参数不正确' });
            await sql`DELETE FROM comments WHERE id = ${id}`;
            return json(res, 200, { ok: true });
        }

        return json(res, 405, { error: '仅支持 GET/POST/DELETE' });
    } catch (e) {
        return json(res, 500, { error: '服务器错误，请稍后重试' });
    }
};
