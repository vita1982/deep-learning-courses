/* 学生账号管理：POST 手动添加单个学生；DELETE 删除指定学生（仅教师） */
const bcrypt = require('bcryptjs');
const { sql, getBody, getSessionUser, json } = require('../_db');

const SID_RE = /^[A-Za-z0-9_-]{2,32}$/;

async function requireAdmin(req, res) {
    const user = await getSessionUser(req);
    if (!user) { json(res, 401, { error: '未登录' }); return null; }
    if (user.role !== 'admin') { json(res, 403, { error: '仅教师账号可操作' }); return null; }
    return user;
}

module.exports = async function handler(req, res) {
    try {
        const user = await requireAdmin(req, res);
        if (!user) return;

        if (req.method === 'POST') {
            const body = await getBody(req);
            const studentId = String(body.student_id || '').trim();
            const name = String(body.name || '').trim();
            const password = String(body.password || '');
            const term = String(body.term || '').trim() || null;
            if (term && term.length > 32) {
                return json(res, 400, { error: '年级名称不超过 32 字' });
            }
            if (term === '__all__' || term === '__none__') {
                return json(res, 400, { error: '学期名称不能为保留字 __all__ 或 __none__' });
            }
            if (!SID_RE.test(studentId) || studentId.toLowerCase() === 'admin') {
                return json(res, 400, { error: '学号格式不正确（2~32 位字母、数字、下划线或连字符）' });
            }
            if (!name || name.length > 32) {
                return json(res, 400, { error: '请填写姓名（不超过 32 字）' });
            }
            if (password.length < 6 || password.length > 64) {
                return json(res, 400, { error: '初始密码长度须为 6~64 位' });
            }
            let finalTerm = term;
            if (!finalTerm) {
                const rr = await sql`SELECT term FROM roster WHERE student_id = ${studentId} LIMIT 1`;
                if (rr.rows.length && rr.rows[0].term) finalTerm = rr.rows[0].term;
            }
            const hash = await bcrypt.hash(password, 10);
            try {
                await sql`INSERT INTO users (student_id, name, password_hash, term)
                          VALUES (${studentId}, ${name}, ${hash}, ${finalTerm})`;
            } catch (e) {
                if (String(e.message || '').includes('unique')) {
                    return json(res, 409, { error: '该学号已存在' });
                }
                throw e;
            }
            /* 若名册中已有该学号，同步其名册学期，保持两处一致 */
            if (finalTerm) {
                await sql`UPDATE roster SET term = ${finalTerm} WHERE student_id = ${studentId}`;
            }
            return json(res, 200, { ok: true, term: finalTerm });
        }

        if (req.method === 'DELETE') {
            const body = await getBody(req);
            const studentId = String(body.student_id || '').trim();
            if (!studentId) return json(res, 400, { error: '参数不正确' });
            if (studentId.toLowerCase() === 'admin') return json(res, 400, { error: '教师账号不可删除' });

            const { rowCount } = await sql`DELETE FROM users WHERE student_id = ${studentId} AND role <> 'admin'`;
            if (rowCount === 0) return json(res, 404, { error: '未找到该学生账号' });
            return json(res, 200, { ok: true });
        }

        /* 支持：重置密码 { student_id, password }、停用/启用 { student_id, disabled }、修改年级 { student_id, term } */
        if (req.method === 'PATCH') {
            const body = await getBody(req);
            const studentId = String(body.student_id || '').trim();
            const hasPwd = typeof body.password === 'string' && body.password.length > 0;
            const password = hasPwd ? body.password : '';
            const hasDisabled = typeof body.disabled === 'boolean';
            const hasTerm = typeof body.term === 'string';
            const rawTerm = hasTerm ? body.term.trim() : '';
            if (hasTerm && rawTerm.length > 32) {
                return json(res, 400, { error: '年级名称不超过 32 字' });
            }
            const newTerm = hasTerm ? (rawTerm || null) : null;
            if (!SID_RE.test(studentId) || studentId.toLowerCase() === 'admin') {
                return json(res, 400, { error: '学号格式不正确或为教师账号' });
            }
            if (hasTerm && (body.term.trim() === '__all__' || body.term.trim() === '__none__')) {
                return json(res, 400, { error: '学期名称不能为保留字 __all__ 或 __none__' });
            }
            if (!hasPwd && !hasDisabled && !hasTerm) {
                return json(res, 400, { error: '请提供新密码、停用状态或新年级' });
            }
            if (hasPwd && (password.length < 6 || password.length > 64)) {
                return json(res, 400, { error: '新密码长度须为 6~64 位' });
            }
            const found = await sql`SELECT id FROM users WHERE student_id = ${studentId} AND role <> 'admin' LIMIT 1`;
            if (!found.rows.length) {
                return json(res, 404, { error: '未找到该学生账号（未注册学生请自行注册或在上方手动添加）' });
            }
            const uid = found.rows[0].id;
            if (hasDisabled) {
                await sql`UPDATE users SET disabled = ${body.disabled} WHERE id = ${uid}`;
            }
            if (hasTerm) {
                await sql`UPDATE users SET term = ${newTerm} WHERE id = ${uid}`;
                await sql`UPDATE roster SET term = ${newTerm} WHERE student_id = ${studentId}`;
            }
            if (hasPwd) {
                const hash = await bcrypt.hash(password, 10);
                await sql`UPDATE users SET password_hash = ${hash} WHERE id = ${uid}`;
            }
            /* 重置密码或停用时强制旧会话失效 */
            if (hasPwd || (hasDisabled && body.disabled === true)) {
                await sql`DELETE FROM sessions WHERE user_id = ${uid}`;
            }
            return json(res, 200, { ok: true });
        }

        return json(res, 405, { error: '仅支持 POST/PATCH/DELETE' });
    } catch (e) {
        return json(res, 500, { error: '服务器错误，请稍后重试' });
    }
};
