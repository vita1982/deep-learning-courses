/* 点名册批量导入：POST { students: [{student_id, name}] }（仅教师）
   写入名册 roster（白名单），学生随后在登录页自行注册；
   名册中已存在的学号跳过，返回新增/跳过明细 */
const { sql, getBody, getSessionUser, json } = require('../_db');

const SID_RE = /^[A-Za-z0-9_-]{2,32}$/;

module.exports = async function handler(req, res) {
    try {
        const user = await getSessionUser(req);
        if (!user) return json(res, 401, { error: '未登录' });
        if (user.role !== 'admin') return json(res, 403, { error: '仅教师账号可操作' });

        if (req.method === 'DELETE') {
            const body = await getBody(req);
            const sid = String(body.student_id || '').trim();
            if (!sid) return json(res, 400, { error: '参数不正确' });
            const { rowCount } = await sql`DELETE FROM roster WHERE student_id = ${sid}`;
            if (rowCount === 0) return json(res, 404, { error: '名册中未找到该学号' });
            return json(res, 200, { ok: true });
        }

        if (req.method !== 'POST') return json(res, 405, { error: '仅支持 POST/DELETE' });

        const body = await getBody(req);
        const batchTerm = String(body.term || '').trim().slice(0, 32);
        if (batchTerm === '__all__' || batchTerm === '__none__') {
            return json(res, 400, { error: '学期名称不能为保留字 __all__ 或 __none__' });
        }
        const students = Array.isArray(body.students) ? body.students : [];
        if (!students.length) return json(res, 400, { error: '没有可导入的学生' });
        if (students.length > 500) return json(res, 400, { error: '单次最多导入 500 人' });

        /* 逐条校验，过滤非法行 */
        const valid = [];
        const invalid = [];
        const seen = new Set();
        for (const s of students) {
            const sid = String((s && s.student_id) || '').trim();
            const name = String((s && s.name) || '').trim();
            if (!SID_RE.test(sid) || sid.toLowerCase() === 'admin' || !name || name.length > 32) {
                invalid.push({ student_id: sid, name, reason: '格式不正确' });
                continue;
            }
            if (seen.has(sid.toLowerCase())) {
                invalid.push({ student_id: sid, name, reason: '名册内学号重复' });
                continue;
            }
            seen.add(sid.toLowerCase());
            const rowTerm = String((s && s.term) || batchTerm || '').trim().slice(0, 32);
            if (rowTerm === '__all__' || rowTerm === '__none__') {
                invalid.push({ student_id: sid, name, reason: '学期名含保留字' });
                continue;
            }
            valid.push({ sid, name, term: rowTerm });
        }
        if (!valid.length) {
            return json(res, 400, { error: '没有格式合法的学生可导入', invalid });
        }

        const added = [];
        const skipped = [];
        let termSynced = 0;
        for (const v of valid) {
            const termVal = v.term || null;
            const { rowCount } = await sql`
                INSERT INTO roster (student_id, name, term)
                VALUES (${v.sid}, ${v.name}, ${termVal})
                ON CONFLICT (student_id) DO NOTHING`;
            if (rowCount > 0) {
                added.push(v.sid);
            } else {
                skipped.push({ student_id: v.sid, name: v.name, reason: '名册中已存在' });
            }
            /* 指定了学期时，同步更新已存在名册/账号的学期分组（不改动学生姓名） */
            if (termVal) {
                const rUp = await sql`UPDATE roster SET term = ${termVal} WHERE student_id = ${v.sid} AND COALESCE(term, '') <> ${termVal}`;
                await sql`UPDATE users SET term = ${termVal} WHERE student_id = ${v.sid} AND role <> 'admin' AND COALESCE(term, '') <> ${termVal}`;
                termSynced += rUp.rowCount || 0;
            }
        }

        return json(res, 200, {
            ok: true,
            added_count: added.length,
            skipped_count: skipped.length,
            invalid_count: invalid.length,
            term_synced_count: termSynced,
            skipped,
            invalid
        });
    } catch (e) {
        return json(res, 500, { error: '服务器错误，请稍后重试' });
    }
};
