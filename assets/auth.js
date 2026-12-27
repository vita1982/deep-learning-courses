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

    var currentUser = null;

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
        + '.dl-chip-wrap{position:relative;display:inline-block;vertical-align:middle;}'
        + '.dl-chip-wrap.in-nav{margin-left:14px;}'
        + '.dl-chip-menu{position:absolute;right:0;top:calc(100% + 8px);min-width:150px;background:#fff;border:1px solid #E2E8F0;border-radius:12px;box-shadow:0 12px 30px rgba(15,23,42,.14);padding:6px;display:none;z-index:9999;}'
        + '.dl-chip-menu.open{display:block;}'
        + '.dl-chip-menu a,.dl-chip-menu button{display:block;width:100%;box-sizing:border-box;text-align:left;padding:9px 12px;border:none;background:none;font-size:13px;color:#1E293B;border-radius:8px;cursor:pointer;text-decoration:none;}'
        + '.dl-chip-menu a:hover,.dl-chip-menu button:hover{background:#EFF6FF;color:#2563EB;}'
        + '.topbar a.nav-discuss{font-size:13px;font-weight:600;color:#1D4ED8;background:#EFF6FF;padding:3px 11px;border-radius:999px;text-decoration:none;margin-right:2px;}'
        + '.topbar a.nav-discuss:hover{background:#DBEAFE;}'
        + '#dl-discuss{margin:56px 0 24px;padding:26px 28px;border:1px solid #E2E8F0;border-radius:16px;background:#fff;box-shadow:0 4px 20px rgba(15,23,42,.04);}'
        + '#dl-discuss .dl-dhead{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;}'
        + '#dl-discuss h2{margin:0;font-size:19px;color:#0F172A;}'
        + '#dl-discuss .dl-dmore{font-size:13px;font-weight:600;color:#1D4ED8;text-decoration:none;background:#EFF6FF;padding:5px 12px;border-radius:999px;}'
        + '#dl-discuss .dl-dmore:hover{background:#DBEAFE;}'
        + '#dl-discuss .dl-readline{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:14px 0 18px;padding:11px 15px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;font-size:13px;color:#475569;}'
        + '#dl-discuss .dl-readline button{padding:5px 14px;border:1px solid #2563EB;background:#fff;color:#2563EB;border-radius:999px;font-size:13px;cursor:pointer;}'
        + '#dl-discuss .dl-readline button.done{border-color:#16A34A;color:#16A34A;background:#F0FDF4;cursor:default;}'
        + '#dl-discuss .dl-citem{padding:14px 0;border-top:1px dashed #E2E8F0;}'
        + '#dl-discuss .dl-reps{margin:10px 0 2px 12px;padding-left:14px;border-left:3px solid #E0ECFF;}'
        + '#dl-discuss .dl-rep{padding:8px 0;border-bottom:1px dashed #F1F5F9;}'
        + '#dl-discuss .dl-cmeta{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:12px;color:#94A3B8;margin-bottom:4px;}'
        + '#dl-discuss .dl-cmeta b{color:#1D4ED8;font-weight:600;font-size:13.5px;}'
        + '#dl-discuss .dl-cmeta .dl-tbadge{display:inline-block;padding:0 6px;font-size:11px;color:#B45309;background:#FEF3C7;border-radius:4px;}'
        + '#dl-discuss .dl-cbtn{border:none;background:#F1F5F9;color:#475569;font-size:12px;padding:2px 10px;border-radius:6px;cursor:pointer;margin-left:4px;}'
        + '#dl-discuss .dl-cbtn:hover{background:#EFF6FF;color:#1D4ED8;}'
        + '#dl-discuss .dl-ctext{font-size:14px;color:#334155;line-height:1.75;white-space:pre-wrap;word-break:break-word;}'
        + '#dl-discuss textarea{width:100%;box-sizing:border-box;min-height:76px;padding:10px 12px;font-size:14px;border:1px solid #CBD5E1;border-radius:10px;resize:vertical;font-family:inherit;outline:none;}'
        + '#dl-discuss textarea:focus{border-color:#2563EB;box-shadow:0 0 0 3px rgba(37,99,235,.1);}'
        + '#dl-discuss .dl-cform-row{display:flex;align-items:center;gap:12px;margin-top:10px;}'
        + '#dl-discuss .dl-cform-row button{padding:8px 22px;border:none;background:#2563EB;color:#fff;border-radius:9px;font-size:14px;font-weight:600;cursor:pointer;}'
        + '#dl-discuss .dl-cform-row button:disabled{background:#94A3B8;cursor:default;}'
        + '#dl-discuss .dl-cerr{font-size:13px;color:#DC2626;}'
        + '#dl-discuss .dl-cempty{font-size:13px;color:#94A3B8;padding:8px 0;}'
        + '.dl-home-chip{position:fixed;top:14px;right:16px;z-index:9500;}'
        + '@media(max-width:680px){#dl-discuss{padding:20px 16px;}}';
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
        currentUser = data.user;
        document.documentElement.classList.remove('dl-auth-pending');
        injectChip(currentUser);
        var m = path.match(/^\/courses\/([a-z0-9-]+)\/(index\.html?)?$/);
        if (m && CHAPTER_NAMES[m[1]]) {
            injectTopbarDiscuss();
            startHeartbeat(m[1]);
            buildDiscuss(m[1]);
        }
    }).catch(function () {
        /* 网络或接口异常时放行页面，不影响正常阅读 */
        document.documentElement.classList.remove('dl-auth-pending');
    });

    function fmtTime(iso) {
        try {
            var d = new Date(iso);
            var p = function (n) { return (n < 10 ? '0' : '') + n; };
            return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
                + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
        } catch (e) { return ''; }
    }

    /* ---------- 顶栏用户徽章 ---------- */
    function injectChip(user) {
        var wrap = document.createElement('span');
        wrap.className = 'dl-chip-wrap';
        var chip = document.createElement('span');
        chip.className = 'pill';
        chip.style.cssText = 'cursor:pointer;display:inline-block;font-size:12.5px;font-weight:600;color:#1D4ED8;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:999px;padding:4px 12px;white-space:nowrap;';
        chip.textContent = '👤 ' + user.name + ' ▾';
        var menu = document.createElement('span');
        menu.className = 'dl-chip-menu';
        if (user.role === 'admin') {
            var a = document.createElement('a');
            a.href = '/admin.html';
            a.textContent = '📊 教师看板';
            menu.appendChild(a);
        }
        var fd = document.createElement('a');
        fd.href = '/discuss.html';
        fd.textContent = '💬 课程讨论区';
        menu.appendChild(fd);
        if (user.role !== 'admin') {
            var chg = document.createElement('button');
            chg.type = 'button';
            chg.textContent = '🔑 修改密码';
            chg.addEventListener('click', function () {
                menu.classList.remove('open');
                openPasswordModal();
            });
            menu.appendChild(chg);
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
        var navlinks = document.querySelector('.nav-links');
        if (topbar) {
            topbar.appendChild(wrap);
        } else if (navlinks) {
            wrap.classList.add('in-nav');
            navlinks.appendChild(wrap);
        } else {
            wrap.classList.add('dl-home-chip');
            if (/\/slides\.html$/.test(path)) {
                wrap.style.opacity = '.35';
                wrap.style.transition = 'opacity .2s';
                wrap.addEventListener('mouseenter', function () { wrap.style.opacity = '1'; });
                wrap.addEventListener('mouseleave', function () { wrap.style.opacity = '.35'; });
            }
            document.body.appendChild(wrap);
        }
    }

    /* ---------- 学生自助修改密码弹窗 ---------- */
    function openPasswordModal() {
        var oldMask = document.getElementById('dl-pw-mask');
        if (oldMask) oldMask.remove();

        var mask = document.createElement('div');
        mask.id = 'dl-pw-mask';
        mask.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;';
        var card = document.createElement('div');
        card.style.cssText = 'background:#fff;border-radius:16px;width:360px;max-width:100%;padding:24px 26px;box-shadow:0 20px 50px rgba(15,23,42,.25);box-sizing:border-box;';
        var title = document.createElement('h3');
        title.textContent = '修改登录密码';
        title.style.cssText = 'margin:0 0 6px;font-size:18px;color:#0F172A;';
        var sub = document.createElement('p');
        sub.textContent = '修改成功后需使用新密码重新登录';
        sub.style.cssText = 'margin:0 0 14px;font-size:12.5px;color:#64748B;';
        card.appendChild(title);
        card.appendChild(sub);

        function makeInput(labelText, placeholder) {
            var lb = document.createElement('label');
            lb.textContent = labelText;
            lb.style.cssText = 'display:block;margin:10px 0 4px;font-size:13px;color:#475569;font-weight:600;';
            var inp = document.createElement('input');
            inp.type = 'password';
            inp.placeholder = placeholder;
            inp.maxLength = 64;
            inp.style.cssText = 'width:100%;box-sizing:border-box;padding:9px 12px;font-size:14px;border:1px solid #CBD5E1;border-radius:8px;outline:none;';
            card.appendChild(lb);
            card.appendChild(inp);
            return inp;
        }

        var inOld = makeInput('当前密码', '请输入当前登录密码');
        var inNew = makeInput('新密码', '6~64 位新密码');
        var inNew2 = makeInput('确认新密码', '再次输入新密码');

        var errBox = document.createElement('div');
        errBox.style.cssText = 'display:none;margin:12px 0 0;font-size:13px;color:#DC2626;';
        card.appendChild(errBox);

        var btnRow = document.createElement('div');
        btnRow.style.cssText = 'display:flex;justify-content:flex-end;gap:10px;margin-top:20px;';
        var cancelB = document.createElement('button');
        cancelB.type = 'button';
        cancelB.textContent = '取消';
        cancelB.style.cssText = 'padding:8px 18px;border:1px solid #CBD5E1;background:#fff;color:#475569;border-radius:8px;font-size:14px;cursor:pointer;';
        var okB = document.createElement('button');
        okB.type = 'button';
        okB.textContent = '确认修改';
        okB.style.cssText = 'padding:8px 20px;border:none;background:#2563EB;color:#fff;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;';
        btnRow.appendChild(cancelB);
        btnRow.appendChild(okB);
        card.appendChild(btnRow);
        mask.appendChild(card);
        document.body.appendChild(mask);
        inOld.focus();

        function closeM() { mask.remove(); }
        cancelB.addEventListener('click', closeM);
        mask.addEventListener('click', function (e) { if (e.target === mask) closeM(); });
        card.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') closeM();
            if (e.key === 'Enter' && !okB.disabled) okB.click();
        });

        okB.addEventListener('click', function () {
            errBox.style.display = 'none';
            var p0 = inOld.value, p1 = inNew.value, p2 = inNew2.value;
            if (!p0) { errBox.textContent = '请输入当前密码'; errBox.style.display = 'block'; return; }
            if (p1.length < 6 || p1.length > 64) { errBox.textContent = '新密码长度须为 6~64 位'; errBox.style.display = 'block'; return; }
            if (p1 !== p2) { errBox.textContent = '两次输入的新密码不一致'; errBox.style.display = 'block'; return; }
            okB.disabled = true;
            api('/api/password', { json: { old_password: p0, new_password: p1 } })
                .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
                .then(function (res) {
                    okB.disabled = false;
                    if (!res.ok) {
                        errBox.textContent = (res.d && res.d.error) || '修改失败，请重试';
                        errBox.style.display = 'block';
                        return;
                    }
                    alert('密码修改成功，请使用新密码重新登录。');
                    location.href = '/login.html';
                })
                .catch(function () {
                    okB.disabled = false;
                    errBox.textContent = '网络异常，请稍后重试';
                    errBox.style.display = 'block';
                });
        });
    }

    /* ---------- 章节页顶栏加入讨论区入口 ---------- */
    function injectTopbarDiscuss() {
        var inner = document.querySelector('.topbar-inner');
        if (!inner || inner.querySelector('.nav-discuss')) return;
        var a = document.createElement('a');
        a.className = 'nav-discuss';
        a.href = '../../discuss.html?board=' + encodeURIComponent(getChapterKey() || '');
        a.textContent = '💬 讨论区';
        var spacer = inner.querySelector('.spacer');
        if (spacer) spacer.insertAdjacentElement('afterend', a);
        else inner.appendChild(a);
    }

    function getChapterKey() {
        var m = location.pathname.match(/^\/courses\/([a-z0-9-]+)\//);
        return m ? m[1] : '';
    }

    /* ---------- 学习时长心跳（30 秒一次，页面隐藏时暂停） ---------- */
    function startHeartbeat(chapter) {
        setInterval(function () {
            if (document.visibilityState !== 'visible') return;
            api('/api/progress', { json: { chapter: chapter, seconds: 30 } }).catch(function () {});
        }, 30000);
    }

    /* ---------- 章节页：学习状态 + 本章讨论（与全站讨论区数据互通） ---------- */
    function buildDiscuss(chapter) {
        var host = document.querySelector('.page');
        if (!host) return;
        var sec = document.createElement('section');
        sec.id = 'dl-discuss';

        var dhead = document.createElement('div');
        dhead.className = 'dl-dhead';
        var h2 = document.createElement('h2');
        h2.textContent = '💬 本章学习打卡与讨论';
        var more = document.createElement('a');
        more.className = 'dl-dmore';
        more.href = '../../discuss.html?board=' + encodeURIComponent(chapter);
        more.textContent = '进入全站讨论区 →';
        dhead.appendChild(h2);
        dhead.appendChild(more);
        sec.appendChild(dhead);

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
        form.style.marginTop = '16px';
        var ta = document.createElement('textarea');
        ta.maxLength = 1000;
        ta.placeholder = '对本章内容有疑问或心得？在这里留言（也可点击上方进入全站讨论区按板块交流）…';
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

        function el(tag, cls, text) {
            var e = document.createElement(tag);
            if (cls) e.className = cls;
            if (text !== undefined) e.textContent = text;
            return e;
        }

        function delComment(id, replyCount) {
            var tip = replyCount > 0
                ? ('确定删除这条主题吗？其下的 ' + replyCount + ' 条回复也会一并删除。')
                : '确定删除这条内容吗？';
            if (!confirm(tip)) return;
            api('/api/comments', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id }) })
                .then(function (r) { if (r.ok) loadList(); else alert('删除失败'); })
                .catch(function () { alert('网络异常'); });
        }

        function makeMeta(item, replyCount) {
            var meta = el('div', 'dl-cmeta');
            meta.appendChild(el('b', '', item.author || '同学'));
            if (item.author_role === 'admin') meta.appendChild(el('span', 'dl-tbadge', '教师'));
            meta.appendChild(el('span', '', '· ' + fmtTime(item.created_at)));
            if (item.pinned) meta.appendChild(el('span', 'dl-tbadge', '📌 置顶'));
            if (currentUser && (currentUser.role === 'admin' || item.mine)) {
                var db = el('button', 'dl-cbtn', '删除');
                db.type = 'button';
                db.addEventListener('click', function () { delComment(item.id, replyCount || 0); });
                meta.appendChild(db);
            }
            return meta;
        }

        function renderList(comments) {
            listBox.innerHTML = '';
            if (!comments.length) {
                listBox.appendChild(el('div', 'dl-cempty', '还没有留言，来说两句吧～'));
                return;
            }
            /* 与全站讨论区一致：最新置顶在前，展示最近 30 条主题 */
            comments.slice(0, 30).forEach(function (c) {
                var item = el('div', 'dl-citem');
                item.appendChild(makeMeta(c, (c.replies || []).length));
                if (c.title) {
                    var tt = el('div', '', c.title);
                    tt.style.cssText = 'font-weight:700;font-size:15px;color:#0F172A;margin:2px 0 4px;';
                    item.appendChild(tt);
                }
                item.appendChild(el('div', 'dl-ctext', c.content));

                if (c.replies && c.replies.length) {
                    var rb = el('div', 'dl-reps');
                    c.replies.forEach(function (r) {
                        var ri = el('div', 'dl-rep');
                        ri.appendChild(makeMeta(r, 0));
                        ri.appendChild(el('div', 'dl-ctext', r.content));
                        rb.appendChild(ri);
                    });
                    item.appendChild(rb);
                }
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
