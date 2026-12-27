/* 学生账号管理：DELETE 删除指定学生（仅教师；关联数据级联删除） */
const { sql, getBody, getSessionUser, json } = require('../_db');

module.exports = async function handler(req, res) {
    if (req.method !== 'DELETE') return json(res, 405, { error: '仅支持 DELETE' });
    try {
        const user = await getSessionUser(req);
        if (!user) return json(res, 401, { error: '未登录' });
        if (user.role !== 'admin') return json(res, 403, { error: '仅教师账号可操作' });

        const body = await getBody(req);
        const studentId = String(body.student_id || '').trim();
        if (!studentId) return json(res, 400, { error: '参数不正确' });
        if (studentId.toLowerCase() === 'admin') return json(res, 400, { error: '教师账号不可删除' });

        const { rowCount } = await sql`DELETE FROM users WHERE student_id = ${studentId} AND role <> 'admin'`;
        if (rowCount === 0) return json(res, 404, { error: '未找到该学生账号' });
        return json(res, 200, { ok: true });
    } catch (e) {
        return json(res, 500, { error: '服务器错误，请稍后重试' });
    }
};
