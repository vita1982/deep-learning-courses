/* 课程讨论区：
 * GET    /api/comments?board=<板块>（或兼容旧参数 chapter=<章键>）：返回该板块主题帖（含嵌套回复）与各板块主题数
 * POST   发表主题帖或回复：{ board|chapter, content, title?, parent_id?, pinned? }（pinned 仅教师可用）
 * PATCH  置顶/取消置顶（仅教师）：{ id, pinned }
 * DELETE 删除帖子或回复（教师可删任意，学生可删本人所发，删除主题帖级联删除其回复）：{ id }
 */
const { sql, BOARDS, getBody, getSessionUser, json } = require('./_db');

function cleanText(v) {
    return String(v == null ? '' : v).replace(/\r\n/g, '\n').trim();
}

module.exports = async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    try {
        const user = await getSessionUser(req);
        if (!user) return json(res, 401, { error: '请先登录后再参与讨论' });
        const isAdmin = user.role === 'admin';

        if (req.method === 'GET') {
            const q = req.query || {};
            let key = cleanText(q.board || q.chapter);
            if (!key) key = 'general';
            if (!BOARDS.includes(key)) {
                return json(res, 400, { error: '讨论板块参数不正确' });
            }

            const PAGE_SIZE = 50;
            let offset = parseInt(q.offset, 10);
            if (!Number.isFinite(offset) || offset < 0) offset = 0;
            if (offset > 10000) offset = 10000;

            const tops = await sql`
                SELECT c.id, c.title, c.content, c.pinned, c.created_at, c.user_id,
                       u.name AS author, u.role AS author_role
                FROM comments c JOIN users u ON u.id = c.user_id
                WHERE c.chapter = ${key} AND c.parent_id IS NULL
                ORDER BY c.pinned DESC, c.created_at DESC
                LIMIT ${PAGE_SIZE} OFFSET ${offset}`;

            const hasMore = tops.rows.length === PAGE_SIZE;
            const topIds = tops.rows.map(t => t.id);
            let reps = { rows: [] };
            if (topIds.length > 0) {
                reps = await sql`
                    SELECT c.id, c.parent_id, c.content, c.created_at, c.user_id,
                           u.name AS author, u.role AS author_role
                    FROM comments c JOIN users u ON u.id = c.user_id
                    WHERE c.parent_id = ANY(${topIds})
                    ORDER BY c.created_at ASC
                    LIMIT 10000`;
            }

            const replyMap = {};
            for (const r of reps.rows) {
                const pid = r.parent_id;
                if (!replyMap[pid]) replyMap[pid] = [];
                replyMap[pid].push({
                    id: r.id,
                    content: r.content,
                    created_at: r.created_at,
                    author: r.author,
                    author_role: r.author_role,
                    mine: r.user_id === user.id
                });
            }

            const comments = tops.rows.map(t => ({
                id: t.id,
                title: t.title || '',
                content: t.content,
                pinned: !!t.pinned,
                created_at: t.created_at,
                author: t.author,
                author_role: t.author_role,
                mine: t.user_id === user.id,
                replies: replyMap[t.id] || []
            }));

            const cntRows = await sql`
                SELECT chapter, COUNT(*)::int AS n
                FROM comments
                WHERE parent_id IS NULL
                GROUP BY chapter`;
            const counts = {};
            for (const b of BOARDS) counts[b] = 0;
            for (const r of cntRows.rows) {
                if (BOARDS.includes(r.chapter)) counts[r.chapter] = Number(r.n) || 0;
            }

            return json(res, 200, { board: key, comments, counts, has_more: hasMore, offset: offset, is_admin: isAdmin, user_id: user.id });
        }

        if (req.method === 'POST') {
            const body = await getBody(req);
            let content = cleanText(body.content);
            if (!content) return json(res, 400, { error: '内容不能为空' });
            if (content.length > 1000) return json(res, 400, { error: '内容不能超过 1000 字' });

            /* 防刷屏：10 秒内最多发 3 条 */
            const recent = await sql`
                SELECT COUNT(*)::int AS n FROM comments
                WHERE user_id = ${user.id} AND created_at > NOW() - INTERVAL '10 seconds'`;
            if (recent.rows[0] && Number(recent.rows[0].n) >= 3) {
                return json(res, 429, { error: '发表太频繁啦，请稍等几秒再试' });
            }

            let chapter = cleanText(body.board || body.chapter);
            let title = cleanText(body.title).slice(0, 60) || null;
            let parentId = parseInt(body.parent_id, 10);
            let hasParent = Number.isFinite(parentId) && parentId > 0;
            let pinned = isAdmin && body.pinned === true;

            if (hasParent) {
                const pRes = await sql`SELECT id, chapter, parent_id FROM comments WHERE id = ${parentId} LIMIT 1`;
                if (!pRes.rows.length) return json(res, 404, { error: '原帖不存在或已被删除' });
                let prow = pRes.rows[0];
                /* 仅做一层楼中楼：回复"回复"时归到其所属主题帖下 */
                if (prow.parent_id) {
                    parentId = prow.parent_id;
                }
                chapter = prow.chapter;
                title = null;
                pinned = false;
            } else {
                if (!chapter) chapter = 'general';
                if (!BOARDS.includes(chapter)) return json(res, 400, { error: '讨论板块不正确' });
                parentId = null;
            }

            const { rows } = await sql`
                INSERT INTO comments (chapter, user_id, content, title, parent_id, pinned)
                VALUES (${chapter}, ${user.id}, ${content}, ${title}, ${parentId}, ${pinned})
                RETURNING id, content, title, parent_id, pinned, created_at`;
            const r0 = rows[0];
            return json(res, 200, {
                ok: true,
                comment: {
                    ...r0,
                    replies: [],
                    author: user.name,
                    author_role: user.role,
                    mine: true
                }
            });
        }

        if (req.method === 'PATCH') {
            if (!isAdmin) return json(res, 403, { error: '仅教师可设置置顶' });
            const body = await getBody(req);
            const id = parseInt(body.id, 10);
            if (!Number.isFinite(id)) return json(res, 400, { error: '参数不正确' });
            const up = await sql`UPDATE comments SET pinned = ${body.pinned === true} WHERE id = ${id} AND parent_id IS NULL`;
            if (!up.rowCount) return json(res, 404, { error: '帖子不存在' });
            return json(res, 200, { ok: true });
        }

        if (req.method === 'DELETE') {
            const body = await getBody(req);
            const id = parseInt(body.id, 10);
            if (!Number.isFinite(id)) return json(res, 400, { error: '参数不正确' });
            const { rows } = await sql`SELECT user_id FROM comments WHERE id = ${id} LIMIT 1`;
            if (!rows.length) return json(res, 404, { error: '内容不存在或已删除' });
            if (!isAdmin && rows[0].user_id !== user.id) {
                return json(res, 403, { error: '只能删除自己发表的内容' });
            }
            await sql`DELETE FROM comments WHERE id = ${id}`;
            return json(res, 200, { ok: true });
        }

        return json(res, 405, { error: '仅支持 GET/POST/PATCH/DELETE' });
    } catch (e) {
        return json(res, 500, { error: '服务器错误，请稍后重试' });
    }
};
