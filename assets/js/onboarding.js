/* 新手引导：首次进入逐区讲解，卡片跟随目标移动，步骤之间做方向性过渡 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};

    const KEY = 'm4e.onboarded.v1';
    const RESET_KEY = 'm4e.onboarding.resetAt';
    const FORCE_KEY = 'm4e.onboarding.force.v1';

    const STEPS = [
        {
            target: null,
            title: '花一分钟认识这个工具',
            text: '左边点选路口画路线，右边调场地与运动参数，下面同时给出步骤清单和 C 代码。接下来按顺序带你走一遍，走完就能直接上手。',
            tip: '方向键 ← → 前后翻页，Esc 随时跳过；之后可在「方案与文档」页重新开启。'
        },
        {
            target: '#panelParams',
            title: '场地与运动参数',
            text: '行、列填的是路口数减一（实际 7×7 填 6×6），速度、左右电机端口和初始朝向要和车上实际接线一致。',
            tip: '参数会自动保存在本机，「恢复默认」可一键还原；改完记得重新规划路线。'
        },
        {
            target: '.segmented',
            title: '先设置点位',
            text: '依次点「起点」「终点」，需要绕行或经过指定路口时再加「途经点」，数量不限。中途点错了按 Esc 就能退出当前模式。',
            tip: '起点、终点设置后按钮不会锁死，直接再点一次就能改选。'
        },
        {
            target: '.canvas',
            title: '在网格上点路口',
            text: '网格上的每个黑点都是一个路口，标签是「行,列」坐标。选好模式后点对应路口即可落点，路径会立刻画出来。',
            tip: '场地放宽后画布可以横向滚动，不会把页面撑变形。'
        },
        {
            target: '[data-action="plan-route"]',
            title: '规划路线',
            text: '点位齐了就点这里：系统按曼哈顿路径拼接全程，生成每一步的直行 / 左转 / 右转 / 掉头指令。',
            tip: '起点和终点相同会被直接拦下，避免生成空路线。'
        },
        {
            target: '.metrics',
            title: '看指标校对',
            text: '指标条给出步数、转向次数和预估耗时；起点、终点、途经点三项与画布上的点位同色，一眼能对上。转向按实际方向变化统计，预估耗时和代码里的注释是同一套算法。',
            tip: '速度、朝向改动后数字会提示「参数已更新」，重新规划即可刷新。'
        },
        {
            target: '.output-grid',
            title: '步骤和代码是联动的',
            text: '左侧按顺序列出每条指令，当前步会自动居中；点任意一行，右侧对应代码行会高亮。两块区域高度固定，步骤再多也只在自己框里滚动。',
            tip: '播放动画时清单和代码会同步跟随，页面本身不会上下跳。'
        },
        {
            target: '.anim-bar',
            title: '预演一遍',
            text: '点「播放」看机器人沿路线行驶，可暂停、重置、调三档速度，也能临时隐藏机器人。进度条和剩余时间会一起走。',
            tip: '规划完成后按钮才会亮起；拖动代码区不会影响播放。'
        },
        {
            target: '.app-bar-actions',
            title: '方案与文档在第二个页面',
            text: '右上角的「方案与文档」是独立页面：保存 / 导入方案、查看使用指南和算法说明都在那里，导入的方案会在下次打开时自动载入。',
            tip: '想再看一遍引导，也在那个页面点「重新开启引导」。'
        },
        {
            target: null,
            title: '可以开工了',
            text: '基础流程就是：调参数 → 点点位 → 规划 → 复制代码。示例路线按钮可以一键载入一条两站巡线，先跑通再改。',
            tip: '代码区右上角「复制代码」即可粘贴进 M4e 开发环境。'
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

    // 方案页点「重新开启」时记下时间戳：只有刷新编辑器后才重新询问，避免返回就弹
    function markResetPending() {
        try {
            global.localStorage.setItem(RESET_KEY, String(Date.now()));
        } catch (err) {
            // 忽略
        }
    }

    function hasResetPending() {
        try {
            return !!global.localStorage.getItem(RESET_KEY);
        } catch (err) {
            return false;
        }
    }

    function clearResetPending() {
        try {
            global.localStorage.removeItem(RESET_KEY);
        } catch (err) {
            // 忽略
        }
    }

    // 方案页「立即开始」：写一个一次性标记，编辑器打开时直接进入引导
    function markForceStart() {
        try {
            global.localStorage.setItem(FORCE_KEY, '1');
        } catch (err) {
            // 忽略
        }
    }

    function consumeForceStart() {
        try {
            const value = global.localStorage.getItem(FORCE_KEY);
            if (!value) return false;
            global.localStorage.removeItem(FORCE_KEY);
            return true;
        } catch (err) {
            return false;
        }
    }

    function reducedMotion() {
        return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function isActive() {
        return !!session;
    }

    function close() {
        if (!session) return;
        if (session.raf) global.cancelAnimationFrame(session.raf);
        session.root.remove();
        session = null;
        if (keyHandler) {
            document.removeEventListener('keydown', keyHandler);
            keyHandler = null;
        }
        global.removeEventListener('resize', position);
        global.removeEventListener('scroll', position, true);
        if (document.body) {
            document.body.classList.remove('is-touring');
            document.body.classList.remove('is-first-run');
        }
    }

    function showDone() {
        const modal = document.getElementById('doneModal');
        if (modal) modal.classList.add('is-open');
    }

    function finish(seen, options) {
        const completed = !!(options && options.completed);
        if (seen) markSeen();
        close();
        if (completed) {
            showDone();
            return;
        }
        if (M4E.toast) M4E.toast.show('引导已结束，需要时可在「方案与文档」页重新开启', 'info', 3600);
    }

    function placeSpot(rect) {
        const pad = 8;
        session.spot.style.top = (rect.top - pad) + 'px';
        session.spot.style.left = (rect.left - pad) + 'px';
        session.spot.style.width = (rect.width + pad * 2) + 'px';
        session.spot.style.height = (rect.height + pad * 2) + 'px';
    }

    function placeCard(rect) {
        const card = session.card;
        const width = card.offsetWidth || 340;
        const height = card.offsetHeight || 220;
        const gap = 16;

        if (!rect) {
            card.classList.add('is-center');
            card.classList.remove('is-above', 'is-below');
            card.style.left = Math.max(16, (global.innerWidth - width) / 2) + 'px';
            card.style.top = Math.max(16, (global.innerHeight - height) / 2) + 'px';
            return;
        }

        card.classList.remove('is-center');
        const left = Math.min(Math.max(16, rect.left + rect.width / 2 - width / 2), global.innerWidth - width - 16);
        const below = rect.bottom + gap;
        const above = rect.top - height - gap;
        let top;
        if (below + height <= global.innerHeight - 16) {
            top = below;
            card.classList.add('is-below');
            card.classList.remove('is-above');
        } else if (above >= 16) {
            top = above;
            card.classList.add('is-above');
            card.classList.remove('is-below');
        } else {
            top = Math.max(16, global.innerHeight - height - 16);
            card.classList.add('is-below');
            card.classList.remove('is-above');
        }
        card.style.left = left + 'px';
        card.style.top = top + 'px';
        card.style.setProperty('--caret-x', Math.min(Math.max(20, rect.left + rect.width / 2 - left), width - 20) + 'px');
    }

    function position() {
        if (!session) return;
        const target = session.target;
        if (!target) {
            session.spot.classList.add('is-hidden');
            placeCard(null);
            return;
        }
        session.spot.classList.remove('is-hidden');
        const rect = target.getBoundingClientRect();
        placeSpot(rect);
        placeCard(rect);
    }

    // 平滑滚动后跟一段时间，让高亮框和卡片贴着目标一起走
    function track(ms) {
        if (!session) return;
        session.root.classList.add('is-tracking');
        const deadline = Date.now() + (ms || 520);
        const step = () => {
            if (!session) return;
            position();
            if (Date.now() < deadline) {
                session.raf = global.requestAnimationFrame(step);
            } else {
                session.raf = null;
                session.root.classList.remove('is-tracking');
            }
        };
        if (session.raf) global.cancelAnimationFrame(session.raf);
        session.raf = global.requestAnimationFrame(step);
    }

    function focusTarget(target) {
        session.target = target;
        if (!target) {
            position();
            return;
        }
        const rect = target.getBoundingClientRect();
        const visible = rect.top >= 72 && rect.bottom <= global.innerHeight - 40;
        if (visible || reducedMotion()) {
            if (!visible) target.scrollIntoView({ block: 'center' });
            position();
            return;
        }
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        track(560);
    }

    function paintStep(direction) {
        const step = session.steps[session.index];
        session.count.textContent = (session.index + 1) + ' / ' + session.steps.length;
        session.title.textContent = step.title;
        session.text.textContent = step.text;
        session.tip.textContent = step.tip || '';
        session.tip.style.display = step.tip ? '' : 'none';
        session.next.textContent = session.index === session.steps.length - 1 ? '完成' : '下一步';
        session.prev.disabled = session.index === 0;
        session.prev.style.visibility = session.index === 0 ? 'hidden' : 'visible';

        Array.from(session.dots.children).forEach((dot, i) => {
            dot.classList.toggle('is-active', i === session.index);
        });

        const inner = session.inner;
        inner.classList.remove('switch-next', 'switch-prev');
        // 强制重排，保证连续翻页也能重新播放动画
        void inner.offsetWidth;
        if (direction === 'prev') inner.classList.add('switch-prev');
        else if (direction === 'next') inner.classList.add('switch-next');
    }

    function go(delta) {
        if (!session) return;
        const next = session.index + delta;
        if (next < 0) return;
        if (next >= session.steps.length) {
            finish(true, { completed: true });
            return;
        }
        session.index = next;
        paintStep(delta > 0 ? 'next' : 'prev');
        const step = session.steps[next];
        focusTarget(step.target ? document.querySelector(step.target) : null);
    }

    function build() {
        const root = document.createElement('div');
        root.className = 'tour';

        const mask = document.createElement('div');
        mask.className = 'tour-mask';
        mask.addEventListener('click', () => finish(true));

        const spot = document.createElement('div');
        spot.className = 'tour-spot';

        const card = document.createElement('div');
        card.className = 'tour-card';
        card.setAttribute('role', 'dialog');
        card.setAttribute('aria-modal', 'true');

        const inner = document.createElement('div');
        inner.className = 'tour-inner';

        const head = document.createElement('div');
        head.className = 'tour-head';
        const count = document.createElement('span');
        count.className = 'tour-count';
        const dots = document.createElement('div');
        dots.className = 'tour-dots';
        head.append(count, dots);

        const title = document.createElement('h3');
        title.className = 'tour-title';
        const text = document.createElement('p');
        text.className = 'tour-text';
        const tip = document.createElement('p');
        tip.className = 'tour-tip';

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
        inner.append(head, title, text, tip, actions);
        card.append(inner);
        root.append(mask, spot, card);
        document.body.appendChild(root);

        STEPS.forEach(() => {
            const dot = document.createElement('span');
            dot.className = 'tour-dot';
            dots.appendChild(dot);
        });

        return { root, mask, spot, card, inner, count, dots, title, text, tip, skip, prev, next };
    }

    function start() {
        if (session) return;

        const steps = STEPS.filter((step) => !step.target || document.querySelector(step.target));
        if (!steps.length) return;

        const notice = document.getElementById('noticeModal');
        if (notice) notice.classList.remove('is-open');

        const built = build();
        session = Object.assign({ steps, index: 0, target: null, raf: null }, built);

        if (document.body) {
            document.body.classList.add('is-touring');
            document.body.classList.remove('is-first-run');
        }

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
        global.addEventListener('resize', position);
        global.addEventListener('scroll', position, true);

        paintStep(null);
        focusTarget(steps[0].target ? document.querySelector(steps[0].target) : null);
    }

    M4E.onboarding = {
        steps: STEPS,
        hasSeen,
        markSeen,
        resetSeen,
        markResetPending,
        hasResetPending,
        clearResetPending,
        markForceStart,
        consumeForceStart,
        start,
        isActive,
        finish
    };
})(window);
