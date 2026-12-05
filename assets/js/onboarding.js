/* 新手引导：首次进入时按步骤高亮关键区域；完成或跳过后写入本地标记 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};

    const KEY = 'm4e.onboarded.v1';

    const STEPS = [
        {
            selector: '#grid',
            title: '第一步 · 场地',
            text: '按实际场地填写「行 / 列」（路口数减一）后点「生成场地」；网格上的每个交点都能点选。'
        },
        {
            selector: '.segmented',
            title: '第二步 · 点位',
            text: '依次点「起点」「终点」，需要绕行时再加最多 5 个「途经点」。Esc 可以退出选点。'
        },
        {
            selector: '[data-action="plan-route"]',
            title: '第三步 · 规划',
            text: '点这里生成路线与代码，指标条会同步显示步数、转向次数和预估耗时。'
        },
        {
            selector: '#stepList',
            title: '第四步 · 步骤',
            text: '左侧按顺序列出每条指令，当前步会自动居中；点某一行会定位到右侧对应代码行。'
        },
        {
            selector: '#codeOutput',
            title: '第五步 · 代码',
            text: '代码区固定高度、内部滚动，右上角「复制代码」即可粘贴进 M4e 开发环境。'
        }
    ];

    let session = null;
    let keyHandler = null;

    function hasSeen() {
        try {
            return global.localStorage.getItem(KEY) === '1';
        } catch (err) {
            return true;
        }
    }

    function markSeen() {
        try {
            global.localStorage.setItem(KEY, '1');
        } catch (err) {
            // 存储不可用时只在本次会话内跳过
        }
    }

    function resetSeen() {
        try {
            global.localStorage.removeItem(KEY);
        } catch (err) {
            // 忽略
        }
    }

    function isActive() {
        return !!session;
    }

    function close() {
        if (!session) return;
        session.root.remove();
        session = null;
        if (keyHandler) {
            document.removeEventListener('keydown', keyHandler);
            keyHandler = null;
        }
        global.removeEventListener('resize', reposition);
        global.removeEventListener('scroll', reposition, true);
    }

    function finish(seen) {
        if (seen) markSeen();
        close();
    }

    function render() {
        if (!session) return;
        const step = session.steps[session.index];
        const target = session.target || document.querySelector(step.selector);
        if (!target) return;

        const rect = target.getBoundingClientRect();
        const pad = 6;
        session.spot.style.top = (rect.top - pad) + 'px';
        session.spot.style.left = (rect.left - pad) + 'px';
        session.spot.style.width = (rect.width + pad * 2) + 'px';
        session.spot.style.height = (rect.height + pad * 2) + 'px';

        session.count.textContent = (session.index + 1) + ' / ' + session.steps.length;
        session.title.textContent = step.title;
        session.text.textContent = step.text;
        session.next.textContent = session.index === session.steps.length - 1 ? '完成' : '下一步';
        session.prev.disabled = session.index === 0;
        session.prev.style.visibility = session.index === 0 ? 'hidden' : 'visible';

        const card = session.card;
        const cardWidth = card.offsetWidth || 320;
        const cardHeight = card.offsetHeight || 180;
        let left = Math.min(Math.max(16, rect.left), global.innerWidth - cardWidth - 16);
        let top = rect.bottom + 14;
        if (top + cardHeight + 16 > global.innerHeight) {
            top = Math.max(16, rect.top - cardHeight - 14);
        }
        card.style.left = left + 'px';
        card.style.top = top + 'px';
    }

    function reposition() {
        if (!session || !session.target) return;
        render();
    }

    function go(delta) {
        if (!session) return;
        const next = session.index + delta;
        if (next < 0) return;
        if (next >= session.steps.length) {
            finish(true);
            return;
        }
        session.index = next;
        const step = session.steps[next];
        const target = document.querySelector(step.selector);
        if (!target) {
            session.target = null;
            render();
            return;
        }
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        session.target = target;
        render();
    }

    function buildCard() {
        const card = document.createElement('div');
        card.className = 'tour-card';
        card.setAttribute('role', 'dialog');
        card.setAttribute('aria-modal', 'true');

        const count = document.createElement('div');
        count.className = 'tour-count';

        const title = document.createElement('h3');
        title.className = 'tour-title';

        const text = document.createElement('p');
        text.className = 'tour-text';

        const actions = document.createElement('div');
        actions.className = 'tour-actions';

        const skip = document.createElement('button');
        skip.type = 'button';
        skip.className = 'btn btn-sm tour-skip';
        skip.textContent = '跳过';
        skip.addEventListener('click', () => finish(true));

        const prev = document.createElement('button');
        prev.type = 'button';
        prev.className = 'btn btn-sm';
        prev.textContent = '上一步';
        prev.addEventListener('click', () => go(-1));

        const next = document.createElement('button');
        next.type = 'button';
        next.className = 'btn btn-sm btn-primary';
        next.textContent = '下一步';
        next.addEventListener('click', () => go(1));

        actions.append(skip, prev, next);
        card.append(count, title, text, actions);
        return { card, count, title, text, skip, prev, next };
    }

    function start() {
        if (session) return;
        const steps = STEPS.filter((step) => document.querySelector(step.selector));
        if (!steps.length) return;

        const notice = document.getElementById('noticeModal');
        if (notice) notice.classList.remove('is-open');

        const root = document.createElement('div');
        root.className = 'tour';

        const mask = document.createElement('div');
        mask.className = 'tour-mask';
        mask.addEventListener('click', () => finish(true));

        const spot = document.createElement('div');
        spot.className = 'tour-spot';

        const built = buildCard();
        root.append(mask, spot, built.card);
        document.body.appendChild(root);

        session = {
            root,
            mask,
            spot,
            steps,
            index: 0,
            target: null,
            card: built.card,
            count: built.count,
            title: built.title,
            text: built.text,
            prev: built.prev,
            next: built.next
        };

        keyHandler = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                finish(true);
            } else if (event.key === 'ArrowRight') {
                event.preventDefault();
                go(1);
            } else if (event.key === 'ArrowLeft') {
                event.preventDefault();
                go(-1);
            }
        };
        document.addEventListener('keydown', keyHandler);
        global.addEventListener('resize', reposition);
        global.addEventListener('scroll', reposition, true);

        const first = steps[0];
        const target = document.querySelector(first.selector);
        if (target) {
            target.scrollIntoView({ block: 'center', behavior: 'smooth' });
            session.target = target;
        }
        render();
    }

    function autoStart() {
        if (hasSeen()) return;
        setTimeout(() => {
            if (!hasSeen() && !session) start();
        }, 400);
    }

    M4E.onboarding = { KEY, hasSeen, markSeen, resetSeen, start, autoStart, isActive, close, finish };
})(window);
