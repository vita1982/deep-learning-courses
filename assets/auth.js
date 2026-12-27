/* 账号系统前端：仅主站（cucdl.com / *.vercel.app）启用。
   GitHub Pages 镜像不加载本逻辑，旧口令门继续生效。 */
(function () {
    var host = location.hostname;
    if (!/(^|\.)cucdl\.com$/.test(host) && !/\.vercel\.app$/.test(host)) return;
    var path = location.pathname;
    if (/\/login\.html$/.test(path)) return;

    var CHAPTER_NAMES = {
        'intro': '第01讲 深度学习概述',
        'dl-basics': '第02讲 深度学习基础',
        'dnn': '第03讲 深度神经网络',
        'cnn': '第04讲 卷积神经网络',
        'rnn': '第05讲 循环神经网络',
        'attention': '第06讲 注意力机制及Transformer'
    };

    function api(url, opts) {
        opts = opts || {};
        opts.credentials = 'same-origin';
        if (opts.json !== undefined) {
            opts.method = opts.method || 'POST';
            opts.headers = { 'Content-Type': 'application/json' };
            opts.body = JSON.stringify(opts.json);
        }
        return fetch(url, opts);
    }

    /* 先隐藏页面，确认登录态后再显示，避免未登录闪现内容 */
    document.documentElement.classList.add('dl-auth-pending');
    var st = document.createElement('style');
    st.textContent = 'html.dl-auth-pending body{visibility:hidden;}'
        + '.dl-chip-wrap{position:relative;display:inline-block;}'
        + '.dl-chip-menu{position:absolute;right:0;top:calc(100% + 6px);min-width:140px;background:#fff;border:1px solid #E2E8F0;border-radius:10px;box-shadow:0 8px 24px rgba(15,23,42,.12);padding:6px;display:none;z-index:9999;}'
        + '.dl-chip-menu.open{display:block;}'
        + '.dl-chip-menu a,.dl-chip-menu button{display:block;width:100%;box-sizing:border-box;text-align:left;padding:8px 10px;border:none;background:none;font-size:13px;color:#1E293B;border-radius:6px;cursor:pointer;text-decoration:none;}'
        + '.dl-chip-menu a:hover,.dl-chip-menu button:hover{background:#EFF6FF;color:#2563EB;}'
        + '#dl-discuss{margin:48px 0 24px;padding:24px;border:1px solid #E2E8F0;border-radius:14px;background:#fff;}'
        + '#dl-discuss h2{margin:0 0 6px;font-size:19px;color:#1E293B;}'
        + '#dl-discuss .dl-readline{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:10px 0 18px;padding:10px 14px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;font-size:13px;color:#475569;}'
        + '#dl-discuss .dl-readline button{padding:5px 14px;border:1px solid #2563EB;background:#fff;color:#2563EB;border-radius:999px;font-size:13px;cursor:pointer;}'
        + '#dl-discuss .dl-readline button.done{border-color:#16A34A;color:#16A34A;background:#F0FDF4;cursor:default;}'
        + '#dl-discuss .dl-citem{padding:12px 0;border-top:1px dashed #E2E8F0;}'
        + '#dl-discuss .dl-citem:first-of-type{border-top:none;}'
        + '#dl-discuss .dl-cmeta{font-size:12px;color:#94A3B8;margin-bottom:4px;}'
        + '#dl-discuss .dl-cmeta b{color:#2563EB;font-weight:600;}'
        + '#dl-discuss .dl-cmeta .dl-tbadge{display:inline-block;margin-left:6px;padding:0 6px;font-size:11px;color:#B45309;background:#FEF3C7;border-radius:4px;}'
        + '#dl-discuss .dl-ctext{font-size:14px;color:#334155;line-height:1.7;white-space:pre-wrap;word-break:break-word;}'
        + '#dl-discuss textarea{width:100%;box-sizing:border-box;min-height:72px;padding:10px 12px;font-size:14px;border:1px solid #CBD5E1;border-radius:8px;resize:vertical;font-family:inherit;}'
        + '#dl-discuss .dl-cform-row{display:flex;align-items:center;gap:12px;margin-top:10px;}'
        + '#dl-discuss .dl-cform-row button{padding:8px 22px;border:none;background:#2563EB;color:#fff;border-radius:8px;font-size:14px;cursor:pointer;}'
        + '#dl-discuss .dl-cform-row button:disabled{background:#94A3B8;cursor:default;}'
        + '#dl-discuss .dl-cerr{font-size:13px;color:#DC2626;}'
        + '#dl-discuss .dl-cempty{font-size:13px;color:#94A3B8;padding:8px 0;}'
        + '.dl-home-chip{position:fixed;top:14px;right:16px;z-index:9500;}';
    document.head.appendChild(st);

    api('/api/me').then(function (r) {
        if (r.status === 401) {
            location.replace('/login.html?next=' + encodeURIComponent(path + location.search));
            return null;
        }
        if (!r.ok) throw new Error('me failed');
        return r.json();
    }).then(function (data) {
        if (!data || !data.user) return;
        document.documentElement.classList.remove('dl-auth-pending');
        injectChip(data.user);
        var m = path.match(/^\/courses\/([a-z0-9-]+)\/(index\.html?)?$/);
        if (m && CHAPTER_NAMES[m[1]]) {
            startHeartbeat(m[1]);
            buildDiscuss(m[1]);
        }
    }).catch(function () {
        /* 网络或接口异常时放行页面，不影响正常阅读 */
        document.documentElement.classList.remove('dl-auth-pending');
    });

    /* ---------- 顶栏用户徽章 ---------- */
    function injectChip(user) {
        var wrap = document.createElement('span');
        wrap.className = 'dl-chip-wrap';
        var chip = document.createElement('span');
        chip.className = 'pill';
        chip.style.cursor = 'pointer';
        chip.textContent = '👤 ' + user.name + (user.role === 'admin' ? '（教师）' : '') + ' ▾';
        var menu = document.createElement('span');
        menu.className = 'dl-chip-menu';
        if (user.role === 'admin') {
            var a = document.createElement('a');
            a.href = '/admin.html';
            a.textContent = '📊 教师看板';
            menu.appendChild(a);
        }
        var out = document.createElement('button');
        out.type = 'button';
        out.textContent = '🚪 退出登录';
        out.addEventListener('click', function () {
            api('/api/logout', { method: 'POST' }).finally(function () {
                location.href = '/login.html';
            });
        });
        menu.appendChild(out);
        chip.addEventListener('click', function (e) {
            e.stopPropagation();
            menu.classList.toggle('open');
        });
        document.addEventListener('click', function () { menu.classList.remove('open'); });
        wrap.appendChild(chip);
        wrap.appendChild(menu);

        var topbar = document.querySelector('.topbar-inner');
        if (topbar) {
            topbar.appendChild(wrap);
        } else {
            wrap.classList.add('dl-home-chip');
            document.body.appendChild(wrap);
        }
    }

    /* ---------- 学习时长心跳（30 秒一次，页面隐藏时暂停） ---------- */
    function startHeartbeat(chapter) {
        setInterval(function () {
            if (document.visibilityState !== 'visible') return;
            api('/api/progress', { json: { chapter: chapter, seconds: 30 } }).catch(function () {});
        }, 30000);
    }

    /* ---------- 章节页：学习状态 + 讨论区 ---------- */
    function buildDiscuss(chapter) {
        var host = document.querySelector('.page');
        if (!host) return;
        var sec = document.createElement('section');
        sec.id = 'dl-discuss';

        var h2 = document.createElement('h2');
        h2.textContent = '💬 本章学习打卡与讨论';
        sec.appendChild(h2);

        var readline = document.createElement('div');
        readline.className = 'dl-readline';
        var readInfo = document.createElement('span');
        readInfo.textContent = '学习时长统计中…';
        var readBtn = document.createElement('button');
        readBtn.type = 'button';
        readBtn.textContent = '标记本章已读';
        readBtn.addEventListener('click', function () {
            readBtn.disabled = true;
            api('/api/progress', { json: { chapter: chapter, seconds: 0, completed: true } })
                .then(function () { refreshProgress(); })
                .catch(function () { readBtn.disabled = false; });
        });
        readline.appendChild(readInfo);
        readline.appendChild(readBtn);
        sec.appendChild(readline);

        function refreshProgress() {
            api('/api/progress').then(function (r) { return r.ok ? r.json() : null; })
                .then(function (data) {
                    if (!data) return;
                    var row = null;
                    (data.progress || []).forEach(function (p) { if (p.chapter === chapter) row = p; });
                    var mins = row ? Math.floor((row.seconds || 0) / 60) : 0;
                    readInfo.textContent = '📖 本章累计学习约 ' + mins + ' 分钟';
                    if (row && row.completed) {
                        readBtn.textContent = '✓ 已读';
                        readBtn.className = 'done';
                        readBtn.disabled = true;
                    } else {
                        readBtn.textContent = '标记本章已读';
                        readBtn.disabled = false;
                    }
                }).catch(function () {});
        }
        refreshProgress();

        var listBox = document.createElement('div');
        sec.appendChild(listBox);

        var form = document.createElement('div');
        var ta = document.createElement('textarea');
        ta.maxLength = 500;
        ta.placeholder = '对本章内容有疑问或想法？在这里留言，老师会在后台查看（500 字以内）…';
        var row = document.createElement('div');
        row.className = 'dl-cform-row';
        var submit = document.createElement('button');
        submit.type = 'button';
        submit.textContent = '发表留言';
        var err = document.createElement('span');
        err.className = 'dl-cerr';
        row.appendChild(submit);
        row.appendChild(err);
        form.appendChild(ta);
        form.appendChild(row);
        sec.appendChild(form);

        host.appendChild(sec);

        function fmtTime(iso) {
            try {
                var d = new Date(iso);
                var p = function (n) { return (n < 10 ? '0' : '') + n; };
                return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
                    + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
            } catch (e) { return ''; }
        }

        function renderList(comments) {
            listBox.innerHTML = '';
            if (!comments.length) {
                var empty = document.createElement('div');
                empty.className = 'dl-cempty';
                empty.textContent = '还没有留言，来说两句吧～';
                listBox.appendChild(empty);
                return;
            }
            comments.forEach(function (c) {
                var item = document.createElement('div');
                item.className = 'dl-citem';
                var meta = document.createElement('div');
                meta.className = 'dl-cmeta';
                var b = document.createElement('b');
                b.textContent = c.author || '同学';
                meta.appendChild(b);
                if (c.author_role === 'admin') {
                    var tb = document.createElement('span');
                    tb.className = 'dl-tbadge';
                    tb.textContent = '教师';
                    meta.appendChild(tb);
                }
                meta.appendChild(document.createTextNode(' · ' + fmtTime(c.created_at)));
                var text = document.createElement('div');
                text.className = 'dl-ctext';
                text.textContent = c.content;
                item.appendChild(meta);
                item.appendChild(text);
                listBox.appendChild(item);
            });
        }

        function loadList() {
            api('/api/comments?chapter=' + encodeURIComponent(chapter))
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (data) { if (data) renderList(data.comments || []); })
                .catch(function () {});
        }
        loadList();

        submit.addEventListener('click', function () {
            var content = ta.value.trim();
            err.textContent = '';
            if (!content) { err.textContent = '留言内容不能为空'; return; }
            submit.disabled = true;
            api('/api/comments', { json: { chapter: chapter, content: content } })
                .then(function (r) {
                    return r.json().then(function (d) { return { ok: r.ok, d: d }; });
                })
                .then(function (res) {
                    submit.disabled = false;
                    if (!res.ok) { err.textContent = (res.d && res.d.error) || '发表失败，请重试'; return; }
                    ta.value = '';
                    loadList();
                })
                .catch(function () {
                    submit.disabled = false;
                    err.textContent = '网络异常，请重试';
                });
        });
    }
})();
