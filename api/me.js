/* 查询当前登录用户 */
const { getSessionUser, json } = require('./_db');

module.exports = async function handler(req, res) {
    if (req.method !== 'GET') return json(res, 405, { error: '仅支持 GET' });
    try {
        const user = await getSessionUser(req);
        if (!user) return json(res, 401, { error: '未登录' });
        return json(res, 200, { user: { student_id: user.student_id, name: user.name, role: user.role } });
    } catch (e) {
        return json(res, 500, { error: '服务器错误，请稍后重试' });
    }
};
