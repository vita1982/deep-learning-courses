/* 学期分组批量管理（仅教师）：
   POST { action: 'deactivate' | 'restore', term: '<学期名>' }（term='' 表示「未分组」）
   POST { action: 'assign_term', from_term: '<原学期>', new_term: '<新学期>' }
   安全约束：必须显式传入字符串 term / from_term，避免误操作全部学生；教师账号(role=admin)永不处理 */
const { sql, getBody, getSessionUser, json } = require('../_db');

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') return json(res, 405, { error: '仅支持 POST' });
    try {
        const user = await getSessionUser(req);
        if (!user) return json(res, 401, { error: '未登录' });
        if (user.role !== 'admin') return json(res, 403, { error: '仅教师账号可操作' });

        const body = await getBody(req);
        const action = String(body.action || '');

        if (action === 'deactivate' || action === 'restore') {
            if (typeof body.term !== 'string') {
                return json(res, 400, { error: '请明确指定要操作的学期分组（term 字段必填，空字符串代表未分组）' });
            }
            const t = body.term.trim().slice(0, 32);
            if (t === '__all__' || t === '__none__') {
                return json(res, 400, { error: '学期名称不能为保留字 __all__ 或 __none__' });
            }
            if (action === 'deactivate') {
                const r = await sql`
                    UPDATE users SET disabled = TRUE
                    WHERE role <> 'admin' AND disabled = FALSE AND COALESCE(term, '') = ${t}`;
                /* 清理全部已停用账号的会话，确保立即下线 */
                await sql`DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE disabled = TRUE)`;
                return json(res, 200, { ok: true, affected: r.rowCount || 0, action });
            } else {
                const r = await sql`
                    UPDATE users SET disabled = FALSE
                    WHERE role <> 'admin' AND disabled = TRUE AND COALESCE(term, '') = ${t}`;
                return json(res, 200, { ok: true, affected: r.rowCount || 0, action });
            }
        }

        if (action === 'assign_term') {
            if (typeof body.from_term !== 'string' || typeof body.new_term !== 'string') {
                return json(res, 400, { error: '请明确指定原学期（from_term）与新学期（new_term）' });
            }
            const fromT = body.from_term.trim().slice(0, 32);
            const rawTo = body.new_term.trim().slice(0, 32);
            if (fromT === '__all__' || fromT === '__none__' || rawTo === '__all__' || rawTo === '__none__') {
                return json(res, 400, { error: '学期名称不能为保留字 __all__ 或 __none__' });
            }
            const toT = rawTo || null;
            const ru = await sql`
                UPDATE users SET term = ${toT}
                WHERE role <> 'admin' AND COALESCE(term, '') = ${fromT}`;
            const rr = await sql`
                UPDATE roster SET term = ${toT}
                WHERE COALESCE(term, '') = ${fromT}`;
            return json(res, 200, {
                ok: true,
                users_updated: ru.rowCount || 0,
                roster_updated: rr.rowCount || 0
            });
        }

        return json(res, 400, { error: '不支持的操作类型' });
    } catch (e) {
        return json(res, 500, { error: '服务器错误，请稍后重试' });
    }
};
