/* 点名册批量导入：POST { initial_password, students: [{student_id, name}] }（仅教师）
   已存在的学号跳过，返回新增/跳过明细 */
const bcrypt = require('bcryptjs');
const { sql, getBody, getSessionUser, json } = require('../_db');

const SID_RE = /^[A-Za-z0-9_-]{2,32}$/;

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') return json(res, 405, { error: '仅支持 POST' });
    try {
        const user = await getSessionUser(req);
        if (!user) return json(res, 401, { error: '未登录' });
        if (user.role !== 'admin') return json(res, 403, { error: '仅教师账号可操作' });

        const body = await getBody(req);
        const password = String(body.initial_password || '');
        const students = Array.isArray(body.students) ? body.students : [];
        if (password.length < 6 || password.length > 64) {
            return json(res, 400, { error: '初始密码长度须为 6~64 位' });
        }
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
            valid.push({ sid, name });
        }
        if (!valid.length) {
            return json(res, 400, { error: '没有格式合法的学生可导入', invalid });
        }

        const hash = await bcrypt.hash(password, 10);
        const added = [];
        const skipped = [];
        for (const v of valid) {
            const { rowCount } = await sql`
                INSERT INTO users (student_id, name, password_hash)
                VALUES (${v.sid}, ${v.name}, ${hash})
                ON CONFLICT (student_id) DO NOTHING`;
            if (rowCount > 0) added.push(v.sid);
            else skipped.push({ student_id: v.sid, name: v.name, reason: '学号已存在' });
        }

        return json(res, 200, {
            ok: true,
            added_count: added.length,
            skipped_count: skipped.length,
            invalid_count: invalid.length,
            skipped,
            invalid
        });
    } catch (e) {
        return json(res, 500, { error: '服务器错误，请稍后重试' });
    }
};
