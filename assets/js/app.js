/* 应用装配：把场地、规划、代码视图、动画、导出与主题串起来 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};
    const { $ } = M4E.util;
    const state = M4E.state;
    const { toast, settings, planner, codegen, grid, codeView, animation, theme, exporter, samples } = M4E;

    const OPTION_IDS = { optLcd: 'lcd', optBeep: 'beep', optSprint: 'sprint', optEstimate: 'estimate', optDraw: 'drawPath' };
    // 记住最后一次聚焦的阈值输入框：点击「插入结果」时浏览器会把焦点移到按钮上
    let lastHdInput = null;

    function readInt(id, fallback) {
        const value = parseInt($(id).value, 10);
        return Number.isFinite(value) ? value : fallback;
    }

    // 区分「刷新」和「从别的页面跳回来」：只有刷新才重新询问引导
    function navigationType() {
        try {
            const entries = global.performance && global.performance.getEntriesByType('navigation');
            return entries && entries[0] && entries[0].type ? entries[0].type : 'navigate';
        } catch (err) {
            return 'navigate';
        }
    }

    const TERMS_ACCEPTED_KEY = 'm4e.terms.accepted.v1';

    function readFlag(key, consume) {
        try {
            const value = global.localStorage.getItem(key);
            if (consume && value) global.localStorage.removeItem(key);
            return !!value;
        } catch (err) {
            return false;
        }
    }

    function writeFlag(key, on) {
        try {
            if (on) global.localStorage.setItem(key, '1');
            else global.localStorage.removeItem(key);
        } catch (err) {
            // 存储不可用时忽略
        }
    }

    function readOptions() {
        const options = {};
        Object.keys(OPTION_IDS).forEach((id) => {
            const el = $(id);
            options[OPTION_IDS[id]] = el ? !!el.checked : true;
        });
        return options;
    }

    function readParams() {
        return {
            speed: $('robotSpeed').value,
            hd0: $('hd0').value,
            hd1: $('hd1').value,
            hd2: $('hd2').value,
            motorPort2: $('motorPort2').value,
            motorPort3: $('motorPort3').value,
            initialDirection: $('initialDirection').value,
            animSpeed: $('animSpeed').value
        };
    }

    function readContext() {
        return {
            path: state.path,
            start: state.start,
            end: state.end,
            waypoints: state.waypoints,
            rows: state.rows,
            cols: state.cols,
            speed: readInt('robotSpeed', 60),
            hd0: $('hd0').value,
            hd1: $('hd1').value,
            hd2: $('hd2').value,
            motorPort2: $('motorPort2').value,
            motorPort3: $('motorPort3').value,
            initDir: readInt('initialDirection', 0),
            options: state.options
        };
    }

    // ---------- 指标与状态 ----------
    function updateMetrics() {
        $('startValue').textContent = state.start ? `(${state.start[0]}, ${state.start[1]})` : '未选';
        $('endValue').textContent = state.end ? `(${state.end[0]}, ${state.end[1]})` : '未选';
        $('waypointValue').textContent = String(state.waypoints.length);

        if (!state.path.length) {
            $('stepValue').textContent = '—';
            $('turnValue').textContent = '—';
            $('estimateValue').textContent = '—';
            return;
        }
        const ctx = readContext();
        $('stepValue').textContent = state.path.length - 1;
        $('turnValue').textContent = planner.countTurns(state.path, ctx.initDir);
        $('estimateValue').textContent = planner.estimate(state.path, ctx.speed, ctx.initDir) + ' 秒';
    }

    function updateProgress() {
        const percent = animation.progressPercent();
        $('animProgressBar').style.width = percent.toFixed(1) + '%';
        $('animProgress').setAttribute('aria-valuenow', String(Math.round(percent)));
        $('progressValue').textContent = Math.round(percent) + '%';

        if (!state.path.length) return;
        const durations = planner.segmentDurations(state.path, readInt('robotSpeed', 60), readInt('initialDirection', 0));
        const total = state.path.length - 1;
        const index = state.anim.index;
        let remain = 0;
        for (let i = index; i < durations.length; i++) remain += durations[i];
        if (durations[index]) remain -= state.anim.progress * durations[index];
        if (state.anim.playing) {
            $('animStatus').textContent = `第 ${Math.min(index + 1, total)} / ${total} 步 · 剩余约 ${Math.max(0, remain / 1000).toFixed(1)} 秒`;
        }
    }

    function syncModeButtons() {
        document.querySelectorAll('[data-mode]').forEach((button) => {
            button.classList.toggle('is-active', button.dataset.mode === state.mode);
        });
    }

    function updateButtons() {
        if ($('btnStart')) $('btnStart').classList.toggle('has-value', state.start !== null);
        if ($('btnEnd')) $('btnEnd').classList.toggle('has-value', state.end !== null);
        // 途经点不再限制数量
    }

    function enableAnimButtons(enabled) {
        ['playBtn', 'resetBtn'].forEach((id) => {
            if ($(id)) $(id).disabled = !enabled;
        });
    }

    // 播放 / 暂停合并为一个按钮，按当前状态切换图标与文案
    function updatePlayButton() {
        const button = $('playBtn');
        const label = $('playLabel');
        const playing = state.anim.playing;
        if (button && button.querySelector) {
            const use = button.querySelector('use');
            if (use) use.setAttribute('href', playing ? '#i-pause' : '#i-play');
            const icon = button.querySelector('.icon');
            if (icon) icon.classList.toggle('icon-solid', !playing);
        }
        if (label) label.textContent = playing ? '暂停' : '播放';
    }

    // ---------- 步骤清单 ----------
    function renderSteps() {
        const list = $('stepList');
        const counter = $('stepCount');
        if (counter) counter.textContent = '共 ' + state.steps.length + ' 条';
        list.textContent = '';
        if (!state.steps.length) {
            const empty = document.createElement('p');
            empty.className = 'empty-state';
            empty.textContent = '尚未规划路线';
            list.appendChild(empty);
            return;
        }
        state.steps.forEach((step, index) => {
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'step-row';
            row.dataset.step = String(index);
            row.innerHTML =
                '<span class="step-index">' + String(index + 1).padStart(2, '0') + '</span>' +
                '<span class="step-code">' + step.kind + '</span>' +
                '<span class="step-desc">' + step.direction + ' · ' + step.target + '</span>' +
                '<span class="step-time">' + (step.ms ? (step.ms / 1000).toFixed(2) + 's' : '—') + '</span>';
            row.addEventListener('click', () => highlightStep(index, true));
            list.appendChild(row);
        });
    }

    let highlightedStep = -1;

    function highlightStep(index, force) {
        if (index === highlightedStep && !force) return;
        highlightedStep = index;
        const step = state.steps[index];
        const rows = Array.from($('stepList').children);
        rows.forEach((row, i) => row.classList.toggle('is-active', i === index));
        const counter = $('stepCount');
        if (counter && state.steps.length) counter.textContent = '第 ' + (index + 1) + ' / ' + state.steps.length + ' 步';
        if (!step) return;
        codeView.highlight([step.line]);
        centerStepRow(index);
    }

    // 当前步在步骤框内居中：只滚自身容器，不动整页
    function centerStepRow(index) {
        const list = $('stepList');
        const row = list && list.children[index];
        if (!row || typeof row.offsetTop !== 'number' || !list.clientHeight) return;
        const top = Math.max(0, row.offsetTop - (list.clientHeight - row.offsetHeight) / 2);
        if (typeof list.scrollTo === 'function') list.scrollTo({ top, behavior: 'smooth' });
        else list.scrollTop = top;
    }

    function clearStepHighlight() {
        highlightedStep = -1;
        Array.from($('stepList').children).forEach((row) => row.classList.remove('is-active'));
        codeView.clearHighlight();
        const counter = $('stepCount');
        if (counter) counter.textContent = '共 ' + state.steps.length + ' 条';
    }

    // ---------- 场地与点位 ----------
    function afterReset() {
        grid.clearPath();
        grid.clearMarks();
        codeView.render('// 请先规划路线');
        state.steps = [];
        renderSteps();
        clearStepHighlight();
        updateMetrics();
        updateButtons();
        syncModeButtons();
        animation.reset();
        enableAnimButtons(false);
        $('animStatus').textContent = '';
        updateProgress();
    }

    function generateGrid(options) {
        const opts = options || {};
        const rows = readInt('rows', 7);
        const cols = readInt('cols', 7);
        if (rows < 2 || rows > 10 || cols < 2 || cols > 10) {
            toast.show('场地尺寸必须在 2×2 至 10×10 之间', 'error');
            return;
        }
        state.rows = rows;
        state.cols = cols;
        M4E.resetPoints();
        grid.render(rows, cols, onPick);
        afterReset();
        if (!opts.silent) toast.show('场地已重新生成', 'success');
    }

    function setMode(mode) {
        state.mode = mode;
        const names = { start: '起点', end: '终点', waypoint: '途经点' };
        syncModeButtons();
        toast.show(`当前模式：${names[mode] || '无模式'}`, 'info');
    }

    function onPick(row, col) {
        if (!state.mode) return;
        const mode = state.mode;

        if (mode === 'start') {
            state.start = [row, col];
            reapplyMarks();
            state.mode = null;
            toast.show(`起点已设置为 (${row}, ${col})`, 'success');
        } else if (mode === 'end') {
            state.end = [row, col];
            reapplyMarks();
            state.mode = null;
            toast.show(`终点已设置为 (${row}, ${col})`, 'success');
        } else if (mode === 'waypoint') {
            const index = state.waypoints.findIndex((point) => point[0] === row && point[1] === col);
            if (index !== -1) {
                state.waypoints.splice(index, 1);
                grid.unmarkWaypoint(row, col);
                grid.renumberWaypoints(state.waypoints);
                toast.show(`途经点 (${row}, ${col}) 已取消`, 'warning');
            } else {
                state.waypoints.push([row, col]);
                grid.markWaypoint(row, col, state.waypoints.length);
                toast.show(`途经点 ${state.waypoints.length} 已设置为 (${row}, ${col})`, 'success');
            }
        }

        updateMetrics();
        updateButtons();
        syncModeButtons();
    }

    // 清空后按状态重画所有标记
    function reapplyMarks() {
        grid.clearMarks();
        if (state.start) grid.markStart(state.start[0], state.start[1]);
        if (state.end) grid.markEnd(state.end[0], state.end[1]);
        state.waypoints.forEach((point, index) => grid.markWaypoint(point[0], point[1], index + 1));
    }

    function clearAll() {
        M4E.resetPoints();
        grid.clearMarks();
        grid.clearPath();
        afterReset();
        toast.show('所有设置已清除', 'info');
    }

    // ---------- 规划与代码 ----------
    function buildOutput() {
        const ctx = readContext();
        const result = codegen.generate(ctx);
        state.steps = result.steps;
        codeView.render(result.code);
        renderSteps();
        updateMetrics();
        return result;
    }

    function planRoute() {
        if (!state.start || !state.end) {
            toast.show('请选择起点和终点', 'error');
            return null;
        }
        if (state.start[0] === state.end[0] && state.start[1] === state.end[1]) {
            toast.show('起点与终点相同，无需规划路线', 'warning');
            return null;
        }
        const points = [state.start].concat(state.waypoints, [state.end]);
        const path = planner.route(points);
        if (!path || path.length < 2) {
            toast.show('路径无效', 'error');
            return null;
        }

        state.path = path;
        grid.drawPath(path, { animate: state.options.drawPath });
        const result = buildOutput();
        exporter.saveLatest(snapshot());
        animation.reset();
        enableAnimButtons(true);
        updatePlayButton();
        state.anim.robotVisible = true;
        grid.updateRobot(state.path, 0, 0);
        grid.setRobotVisible(true);
        $('animStatus').textContent = '就绪（点击播放）';
        updateProgress();
        return result;
    }

    function regenerateForOptions() {
        if (!state.path.length) return;
        buildOutput();
        animation.reset();
        grid.updateRobot(state.path, 0, 0);
        $('animStatus').textContent = '就绪（点击播放）';
        updateProgress();
        toast.show('已按新选项重新生成代码', 'info');
    }

    // ---------- 导出 ----------
    function copyCode() {
        const code = codeView.text();
        if (code === '// 请先规划路线') {
            toast.show('请先规划路线，再复制代码', 'warning');
            return;
        }
        exporter.copyText(code, () => {
            toast.show(`代码已复制，预设速度 ${$('robotSpeed').value}，端口 ${$('motorPort2').value} / ${$('motorPort3').value}`, 'success');
        }, () => toast.show('复制失败，请手动复制代码', 'error'));
    }

    function snapshot() {
        return {
            field: { rows: state.rows, cols: state.cols },
            params: readParams(),
            points: { start: state.start, end: state.end, waypoints: state.waypoints.slice() },
            options: Object.assign({}, state.options)
        };
    }

    function applyPlan(plan) {
        const field = plan.field || {};
        const params = plan.params || {};

        if (Number.isFinite(field.rows)) $('rows').value = field.rows;
        if (Number.isFinite(field.cols)) $('cols').value = field.cols;
        Object.keys(params).forEach((key) => {
            const el = $(key);
            if (el) el.value = params[key];
        });

        generateGrid({ silent: true });
        const points = plan.points || {};
        state.start = Array.isArray(points.start) ? points.start.slice() : null;
        state.end = Array.isArray(points.end) ? points.end.slice() : null;
        state.waypoints = Array.isArray(points.waypoints) ? points.waypoints.map((point) => point.slice()) : [];
        if (plan.options) {
            state.options = Object.assign({}, state.options, plan.options);
            Object.keys(OPTION_IDS).forEach((id) => {
                const el = $(id);
                if (el) el.checked = !!state.options[OPTION_IDS[id]];
            });
        }
        reapplyMarks();
        updateMetrics();
        updateButtons();
        if (state.start && state.end) planRoute();
    }

    // ---------- 计算器 ----------
    function calculate(options) {
        const opts = options || {};
        const v1 = parseFloat($('calcValue1').value) || 0;
        const v2 = parseFloat($('calcValue2').value) || 0;
        $('calcResult').textContent = `(${v1} + ${v2}) / 2 = ${(v1 + v2) / 2}`;
        if (!opts.silent) toast.show(`计算结果：${(v1 + v2) / 2}`, 'info');
    }

    function insertCalcResult() {
        const text = $('calcResult').textContent;
        const match = text.match(/=\s*([\d.]+)/);
        if (!match) {
            toast.show('无法从计算结果中提取数值', 'error');
            return;
        }
        const value = Math.round(parseFloat(match[1]));
        const focused = lastHdInput;
        if (focused && ['hd0', 'hd1', 'hd2'].includes(focused.id)) {
            focused.value = value;
            settings.write();
            toast.show(`已将结果 ${value} 插入到 ${focused.id}`, 'success');
        } else {
            toast.show('请先点击要插入的 HD0、HD1 或 HD2 输入框，然后再点击「插入结果」', 'warning');
        }
    }

    // ---------- 示例 / 重置 ----------
    function loadSample() {
        const demo = samples.demo;
        $('rows').value = demo.rows;
        $('cols').value = demo.cols;
        generateGrid({ silent: true });
        state.start = demo.start.slice();
        state.end = demo.end.slice();
        state.waypoints = demo.waypoints.map((point) => point.slice());
        reapplyMarks();
        updateMetrics();
        updateButtons();
        planRoute();
        toast.show('示例路线已载入，可直接播放或导出代码', 'success');
    }

    function resetSettings() {
        settings.reset();
        state.anim.speed = animation.setSpeed($('animSpeed').value);
        generateGrid({ silent: true });
        toast.show('参数已恢复默认', 'info');
    }

    // ---------- 服务条款 / 方案与文档 ----------
    let startupIntent = null; // 'guide' | 'start'：条款确认后要继续的动作

    function openNotice() {
        $('noticeModal').classList.add('is-open');
        if (M4E.termsGate) M4E.termsGate.reset();
    }

    function closeNotice() {
        writeFlag(TERMS_ACCEPTED_KEY, true);
        $('noticeModal').classList.remove('is-open');
        continueAfterTerms();
    }

    function continueAfterTerms() {
        if (startupIntent === 'start' && M4E.onboarding) {
            M4E.onboarding.start();
        } else if (startupIntent === 'guide') {
            $('guideModal').classList.add('is-open');
            if (document.body) document.body.classList.add('is-first-run');
        }
        startupIntent = null;
    }

    function agreeTerms() {
        writeFlag(TERMS_ACCEPTED_KEY, true);
        $('noticeModal').classList.remove('is-open');
        toast.show('已同意《服务条款》，可在「方案与文档」中重新查看', 'success');
        continueAfterTerms();
    }

    function openMore() {
        refreshPlanStatus();
        refreshOnboarding();
        $('moreModal').classList.add('is-open');
    }

    function closeMore() {
        $('moreModal').classList.remove('is-open');
    }

    function coordLabel(point) {
        return Array.isArray(point) ? `(${point[0]}, ${point[1]})` : '未选';
    }

    function refreshPlanStatus() {
        const el = $('planStatus');
        if (!el) return;
        const latest = exporter.readLatest();
        if (!latest || !latest.points) {
            el.textContent = '还没有可用的方案，先在编辑器里规划一次路线。';
            return;
        }
        const field = latest.field || {};
        const points = latest.points;
        const waypoints = Array.isArray(points.waypoints) ? points.waypoints.length : 0;
        el.textContent = `最近方案：场地 ${field.rows}×${field.cols}，起点 ${coordLabel(points.start)}，终点 ${coordLabel(points.end)}，途经点 ${waypoints} 个。`;
    }

    function refreshOnboarding() {
        const el = $('onboardingStatus');
        if (!el) return;
        el.textContent = M4E.onboarding.hasSeen() ? '已完成' : '未完成';
    }

    function savePlan() {
        const latest = exporter.readLatest();
        if (!latest) {
            toast.show('还没有方案，先规划一次路线再保存', 'warning');
            return;
        }
        try {
            const plan = exporter.buildPlan(latest);
            exporter.download('m4e-plan.json', JSON.stringify(plan, null, 2), 'application/json;charset=utf-8');
            toast.show('方案已保存为 m4e-plan.json', 'success');
        } catch (err) {
            console.error('保存方案失败:', err);
            toast.show('保存方案失败', 'error');
        }
    }

    function importPlan() {
        const input = $('planFile');
        if (!input) return;
        input.value = '';
        input.click();
    }

    function handlePlanFile(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const plan = exporter.parsePlan(String(reader.result));
                applyPlan(plan);
                closeMore();
                toast.show('方案已导入并重新规划', 'success');
            } catch (err) {
                toast.show('导入失败：' + err.message, 'error');
            }
        };
        reader.onerror = () => toast.show('读取文件失败', 'error');
        reader.readAsText(file);
    }

    function restartOnboarding() {
        M4E.onboarding.resetSeen();
        M4E.onboarding.markResetPending();
        refreshOnboarding();
        toast.show('已重置，刷新页面后会重新询问是否进入引导', 'success', 5200);
    }

    function startGuideNow() {
        M4E.onboarding.resetSeen();
        closeMore();
        if (!readFlag(TERMS_ACCEPTED_KEY, false)) {
            startupIntent = 'start';
            openNotice();
            return;
        }
        M4E.onboarding.start();
    }

    const ACTIONS = {
        'mode-start': () => setMode('start'),
        'mode-end': () => setMode('end'),
        'mode-waypoint': () => setMode('waypoint'),
        'clear-all': clearAll,
        'plan-route': planRoute,
        'generate-grid': () => generateGrid(),
        'load-sample': loadSample,
        'reset-settings': resetSettings,
        'toggle-play': () => {
            if (state.anim.playing) {
                animation.pause();
                updatePlayButton();
                toast.show('机器人已暂停', 'warning');
                return;
            }
            if (animation.play()) {
                updatePlayButton();
                toast.show('机器人开始移动', 'info');
            }
        },
        'reset-animation': () => {
            animation.reset();
            grid.updateRobot(state.path, 0, 0);
            $('animStatus').textContent = '已重置';
            updatePlayButton();
            updateProgress();
            toast.show('机器人已回到起点', 'info');
        },
        'toggle-robot': () => {
            if (!state.path.length) {
                toast.show('请先规划路线', 'error');
                return;
            }
            state.anim.robotVisible = !state.anim.robotVisible;
            grid.setRobotVisible(state.anim.robotVisible);
            $('animStatus').textContent = state.anim.robotVisible ? '机器人已显示' : '机器人已隐藏';
            toast.show(state.anim.robotVisible ? '机器人已显示' : '机器人已隐藏', 'info');
        },
        'copy-code': copyCode,
        'calculate': () => calculate(),
        'insert-result': insertCalcResult,
        'toggle-theme': (event) => theme.toggle({ x: event.clientX, y: event.clientY }),
        'guide-start': () => {
            $('guideModal').classList.remove('is-open');
            if (document.body) document.body.classList.remove('is-first-run');
            M4E.onboarding.start();
        },
        'guide-later': () => {
            $('guideModal').classList.remove('is-open');
            if (document.body) document.body.classList.remove('is-first-run');
            M4E.onboarding.markSeen();
            toast.show('随时可在「方案与文档」中重新开启引导', 'info', 3800);
        },
        'open-more': openMore,
        'close-more': closeMore,
        'open-about': () => { if (M4E.update) M4E.update.open('about'); },
        'close-about': () => { if (M4E.update) M4E.update.close(); },
        'about-tab': (event) => {
            const tab = event.target.closest('[data-about-tab]');
            if (tab && M4E.update) M4E.update.switchTab(tab.dataset.aboutTab);
        },
        'check-update': () => {
            if (!M4E.update) return;
            M4E.update.check({ silent: false }).then((result) => {
                if (result.latest) toast.show('发现新版本 v' + result.latest, 'success', 3800);
                else if (!result.error) toast.show('已是最新版本', 'info', 3000);
            });
        },
        'download-update': () => { if (M4E.update) M4E.update.download(); },
        'open-terms': openNotice,
        'save-plan': savePlan,
        'import-plan': importPlan,
        'restart-onboarding': restartOnboarding,
        'start-guide-now': startGuideNow,
        'close-done': () => {
            $('doneModal').classList.remove('is-open');
        },
        'close-notice': closeNotice,
        'agree-terms': agreeTerms
    };

    function bindEvents() {
        document.addEventListener('click', (event) => {
            const trigger = event.target.closest('[data-action]');
            if (!trigger || trigger.disabled) return;
            const handler = ACTIONS[trigger.dataset.action];
            if (handler) handler(event);
        });

        document.addEventListener('keydown', (event) => {
            if (event.key !== 'Escape' || !state.mode) return;
            state.mode = null;
            syncModeButtons();
            toast.show('已退出选点模式', 'info', 2000);
        });

        $('animSpeed').addEventListener('change', (event) => {
            const speed = animation.setSpeed(event.target.value);
            settings.write();
            toast.show(`动画速度已设为 ${speed}`, 'info');
            updateProgress();
        });

        Object.keys(OPTION_IDS).forEach((id) => {
            const el = $(id);
            if (!el) return;
            el.addEventListener('change', () => {
                state.options = readOptions();
                // 只影响绘制的选项，重画路径即可，不必重新生成代码
                if (OPTION_IDS[id] === 'drawPath') {
                    if (state.path.length) grid.drawPath(state.path, { animate: state.options.drawPath });
                    return;
                }
                regenerateForOptions();
            });
        });

        const input = $('planFile');
        if (input) {
            input.addEventListener('change', (event) => {
                handlePlanFile(event.target.files && event.target.files[0]);
            });
        }

        ['hd0', 'hd1', 'hd2'].forEach((id) => {
            const el = $(id);
            if (el) el.addEventListener('focus', () => { lastHdInput = el; });
        });

        const autoUpdate = $('autoUpdate');
        if (autoUpdate) {
            autoUpdate.addEventListener('change', () => {
                if (M4E.update) M4E.update.setAuto(autoUpdate.checked);
            });
        }

        settings.bind((id) => {
            // 动画速度只影响预览播放，不影响路径与代码
            if (id === 'animSpeed') return;
            if (state.path.length) toast.show('参数已更新，请重新规划路线', 'warning');
        });
    }

    function init() {
        theme.init();
        settings.apply();
        state.anim.speed = animation.setSpeed($('animSpeed').value);
        state.options = readOptions();

        animation.init({
            onUpdate(index, progress) {
                grid.updateRobot(state.path, index, progress);
                grid.setRobotVisible(state.anim.robotVisible && state.path.length > 0);
                updateProgress();
                if (state.anim.playing) highlightStep(index);
            },
            onFinish() {
                $('animStatus').textContent = '到达终点';
                updatePlayButton();
                updateProgress();
                toast.show('机器人已到达终点', 'success');
            }
        });

        grid.render(7, 7, onPick);
        codeView.render('// 请先规划路线');
        generateGrid({ silent: true });
        bindEvents();
        calculate({ silent: true });
        if (M4E.termsGate) M4E.termsGate.install();
        // 首次进入先弹询问框；方案页重置后只有刷新才重新询问
        const onboarding = M4E.onboarding;
        const pendingReset = onboarding && onboarding.hasResetPending();
        const forceStart = onboarding && onboarding.consumeForceStart();
        const termsAccepted = readFlag(TERMS_ACCEPTED_KEY, false);
        let needsIntro = onboarding && !onboarding.hasSeen();

        if (forceStart) needsIntro = false;

        if (pendingReset) {
            if (navigationType() === 'reload') {
                onboarding.clearResetPending();
                needsIntro = true;
            } else {
                needsIntro = false;
                toast.show('引导已重置，刷新页面后会重新询问是否进入引导', 'info', 5200);
            }
        }

        startupIntent = forceStart ? 'start' : (needsIntro ? 'guide' : null);

        // 使用逻辑：先服务条款，再新手引导
        if (!termsAccepted) {
            openNotice();
        } else if (startupIntent === 'start') {
            onboarding.start();
            startupIntent = null;
        } else if (startupIntent === 'guide') {
            $('guideModal').classList.add('is-open');
            if (document.body) document.body.classList.add('is-first-run');
            startupIntent = null;
        }

        refreshPlanStatus();
        refreshOnboarding();
        if (M4E.update) M4E.update.init();
        updatePlayButton();
        updateProgress();

        // 方案页导入的方案会排在这里，编辑器打开时自动消费
        const pendingPlan = exporter.takePending();
        if (pendingPlan) {
            applyPlan(pendingPlan);
            toast.show('已载入从方案页导入的方案', 'success');
        }
    }

    M4E.app = {
        init,
        planRoute,
        applyPlan,
        buildPlan: () => exporter.buildPlan(snapshot()),
        state
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
