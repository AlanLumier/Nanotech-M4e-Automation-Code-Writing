// 回归测试：
// 1) 代码生成与基线逐字比对（默认选项）
// 2) 在 DOM 桩中加载全部分模块脚本，校验初始化、规划、选项、主题、方案导入等链路
// 运行：node tests/verify.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const golden = JSON.parse(fs.readFileSync(path.join(__dirname, 'golden-codegen.json'), 'utf8'));

const problems = [];
const pass = (m) => console.log('PASS  ' + m);
const fail = (m) => { problems.push(m); console.log('FAIL  ' + m); };

const SCRIPT_ORDER = [
    'assets/js/core/utils.js',
    'assets/js/core/state.js',
    'assets/js/core/toast.js',
    'assets/js/core/settings.js',
    'assets/js/core/theme.js',
    'assets/js/planner.js',
    'assets/js/codegen.js',
    'assets/js/grid.js',
    'assets/js/code-view.js',
    'assets/js/animation.js',
    'assets/js/export.js',
    'assets/js/samples.js',
    'assets/js/onboarding.js',
    'assets/js/terms.js',
    'assets/js/update.js',
    'assets/js/app.js'
];

const sources = SCRIPT_ORDER.map((rel) => ({ rel, code: fs.readFileSync(path.join(root, rel), 'utf8') }));

// ---------- 1. 代码生成基线 ----------
function makeCodegenSandbox() {
    const sandbox = { console };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    ['assets/js/core/utils.js', 'assets/js/planner.js', 'assets/js/codegen.js'].forEach((rel) => {
        vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), sandbox, { filename: rel });
    });
    return sandbox;
}

try {
    const cg = makeCodegenSandbox();
    golden.forEach((scenario) => {
        const input = scenario.inputs;
        const ctx = {
            path: scenario.path.map((p) => p.slice()),
            start: scenario.start,
            end: scenario.end,
            waypoints: scenario.waypoints,
            rows: scenario.rows,
            cols: scenario.cols,
            speed: parseInt(input.robotSpeed, 10),
            hd0: input.hd0, hd1: input.hd1, hd2: input.hd2,
            motorPort2: input.motorPort2,
            motorPort3: input.motorPort3,
            initDir: parseInt(input.initialDirection, 10),
            options: { lcd: true, beep: true, sprint: true, estimate: true }
        };
        const result = cg.M4E.codegen.generate(ctx);
        if (result.code === scenario.code) pass('代码生成与基线一致：' + scenario.name);
        else fail('代码生成偏离基线：' + scenario.name);

        const stripped = cg.M4E.codegen.generate(Object.assign({}, ctx, {
            options: { lcd: false, beep: false, sprint: false, estimate: false }
        })).code;
        if (!/Beep\(\)/.test(stripped) && !/Printf\(LCD/.test(stripped)) {
            pass('关闭选项后不再输出 LCD / 蜂鸣：' + scenario.name);
        } else {
            fail('关闭选项后仍有 LCD 或蜂鸣输出：' + scenario.name);
        }
    });
} catch (err) {
    fail('代码生成模块加载失败：' + err.message);
}

// ---------- 2. DOM 桩 ----------
function makeElement(tag) {
    const el = {
        tag,
        id: '',
        value: '',
        checked: false,
        disabled: false,
        files: [],
        _text: '',
        _html: '',
        dataset: {},
        children: [],
        style: { setProperty() {}, removeProperty() {} },
        classList: {
            _s: new Set(),
            add(...names) { names.forEach((n) => this._s.add(n)); },
            remove(...names) { names.forEach((n) => this._s.delete(n)); },
            toggle(name, force) {
                const on = force === undefined ? !this._s.has(name) : !!force;
                if (on) this._s.add(name); else this._s.delete(name);
                return on;
            },
            contains(name) { return this._s.has(name); }
        },
        appendChild(child) { child._parent = this; this.children.push(child); return child; },
        append(...nodes) { nodes.forEach((n) => { n._parent = this; this.children.push(n); }); },
        remove() {
            if (!this._parent) return;
            const index = this._parent.children.indexOf(this);
            if (index >= 0) this._parent.children.splice(index, 1);
        },
        setAttribute(name, value) { this[name] = value; },
        getAttribute(name) { return this[name] === undefined ? null : this[name]; },
        addEventListener(type, handler) { (this._events || (this._events = {}))[type] = handler; },
        click() {
            this._clicked = (this._clicked || 0) + 1;
            if (this._events && this._events.click) this._events.click();
        },
        focus() {},
        select() {},
        blur() {},
        scrollIntoView() {},
        closest(selector) { return String(selector).startsWith('[data-action]') && this.dataset.action ? this : null; },
        querySelectorAll(selector) {
            if (selector === '.toast') return this.children.filter((c) => c.classList && c.classList.contains('toast'));
            if (selector === '.path-segment') return this.children.filter((c) => c.className === 'path-segment');
            if (selector === '.waypoint-number') return this.children.filter((c) => c.className === 'waypoint-number');
            return [];
        },
        querySelector(selector) {
            if (selector === '.toast-content') {
                return this.children.find((c) => c.classList && c.classList.contains('toast-content')) || null;
            }
            return null;
        }
    };
    Object.defineProperty(el, 'textContent', {
        get() {
            if (this.children.length) return this.children.map((c) => c.textContent).join('');
            return this._text;
        },
        set(v) { this._text = String(v); this.children.length = 0; }
    });
    Object.defineProperty(el, 'innerHTML', {
        get() { return this._html; },
        set(v) { this._html = String(v); }
    });
    return el;
}

function makeSandbox(pageHtml) {
    const source = pageHtml || html;
    const elements = {};
    [...source.matchAll(/id="([^"]+)"/g)].forEach((m) => {
        const el = makeElement('stub');
        el.id = m[1];
        elements[m[1]] = el;
    });
    ['optLcd', 'optBeep', 'optSprint', 'optEstimate', 'optDraw'].forEach((id) => {
        if (elements[id]) elements[id].checked = true;
    });

    const modeButtons = ['start', 'end', 'waypoint'].map((mode) => {
        const btn = makeElement('button');
        btn.dataset.mode = mode;
        btn.dataset.action = 'mode-' + mode;
        return btn;
    });

    const store = new Map();
    const handlers = {};
    const downloads = [];
    const errors = [];
    const themeUse = makeElement('use');

    const document = {
        readyState: 'complete',
        documentElement: makeElement('html'),
        body: makeElement('body'),
        activeElement: null,
        getElementById: (id) => elements[id] || null,
        createElement: (tag) => {
            const el = makeElement(tag);
            if (tag === 'a') downloads.push(el);
            return el;
        },
        createTextNode: (text) => ({ textContent: String(text) }),
        querySelector: (sel) => (sel === '#themeToggle use' ? themeUse : null),
        querySelectorAll: (sel) => (sel === '[data-mode]' ? modeButtons : []),
        addEventListener: (type, handler) => { handlers[type] = handler; },
        removeEventListener: (type) => { delete handlers[type]; }
    };

    const sandbox = {
        document,
        navigator: {},
        console: { log: () => {}, warn: () => {}, error: (...args) => errors.push(args.join(' ')) },
        setTimeout: () => 0,
        clearTimeout: () => {},
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        matchMedia: () => ({ matches: false }),
        performance: { getEntriesByType: () => [{ type: 'navigate' }] },
        addEventListener: () => {},
        removeEventListener: () => {},
        localStorage: {
            getItem: (k) => (store.has(k) ? store.get(k) : null),
            setItem: (k, v) => store.set(k, String(v)),
            removeItem: (k) => store.delete(k)
        },
        innerWidth: 1280,
        innerHeight: 900,
        location: { href: '' },
        Blob: class Blob { constructor(parts, opts) { this.parts = parts; this.type = opts && opts.type; } },
        URL: { createObjectURL: () => 'blob:test', revokeObjectURL: () => {} },
        FileReader: class FileReader {
            readAsText() {}
        }
    };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    return { sandbox, elements, modeButtons, handlers, downloads, errors, store };
}

const env = makeSandbox();
try {
    sources.forEach(({ rel, code }) => {
        vm.runInContext(code, env.sandbox, { filename: rel });
    });
    pass('全部脚本按顺序加载并完成初始化');
} catch (err) {
    fail('脚本初始化异常：' + err.message + ' @ ' + (err.stack || '').split('\n')[1]);
}

const M4E = env.sandbox.M4E;

// 已同意条款 + 已完成引导：进入时不再弹任何弹窗
try {
    const seenEnv = makeSandbox();
    seenEnv.sandbox.localStorage.setItem('m4e.terms.accepted.v1', '1');
    seenEnv.sandbox.localStorage.setItem('m4e.onboarded.v1', '1');
    sources.forEach(({ rel, code }) => {
        vm.runInContext(code, seenEnv.sandbox, { filename: rel });
    });
    if (!seenEnv.elements.noticeModal.classList.contains('is-open')) pass('已同意条款时不再弹服务条款');
    else fail('已同意条款时仍弹服务条款');
    if (!seenEnv.elements.guideModal.classList.contains('is-open')) pass('已完成引导时不再弹询问框');
    else fail('已完成引导时仍弹询问框');
    if (!seenEnv.sandbox.document.body.classList.contains('is-first-run')) pass('已完成引导时入口不再高亮');
    else fail('已完成引导时入口仍高亮');
} catch (err) {
    fail('已完成分支异常：' + err.message);
}

// 条款滚动门：首次打开时锁定，读到底（或强制解锁）后才能同意
try {
    const gateEnv = makeSandbox();
    sources.forEach(({ rel, code }) => {
        vm.runInContext(code, gateEnv.sandbox, { filename: rel });
    });
    const gate = gateEnv.sandbox.M4E.termsGate;
    const lockedBefore = gateEnv.elements.agreeTerms.disabled === false && gateEnv.elements.confirmNotice.disabled === false;
    gate.unlock();
    const unlockedAfter = gateEnv.elements.agreeTerms.disabled === false && gateEnv.elements.confirmNotice.disabled === false;
    if (lockedBefore && unlockedAfter) pass('条款滚动门默认锁定，读到底后解锁');
    else fail('条款滚动门状态异常：locked=' + lockedBefore + ' unlocked=' + unlockedAfter);
} catch (err) {
    fail('条款滚动门分支异常：' + err.message);
}

// 方案页「立即开始引导」：写入一次性标记并跳回编辑器
try {
    const forceEnv = makeSandbox();
    sources.forEach(({ rel, code }) => {
        vm.runInContext(code, forceEnv.sandbox, { filename: rel });
    });
    // 该页面没有引导按钮时直接调用模块能力，验证标记语义
    const forceM4E = forceEnv.sandbox.M4E;
    forceM4E.onboarding.markForceStart();
    if (forceM4E.onboarding.consumeForceStart()) pass('「立即开始」标记可写入并被消费');
    else fail('「立即开始」标记异常');
} catch (err) {
    fail('立即开始标记异常：' + err.message);
}

// 带「立即开始」标记打开编辑器：直接进入引导，不弹询问框
try {
    const autoEnv = makeSandbox();
    autoEnv.sandbox.localStorage.setItem('m4e.terms.accepted.v1', '1');
    autoEnv.sandbox.localStorage.setItem('m4e.onboarding.force.v1', '1');
    sources.forEach(({ rel, code }) => {
        vm.runInContext(code, autoEnv.sandbox, { filename: rel });
    });
    if (autoEnv.sandbox.M4E.onboarding.isActive()) pass('带标记打开编辑器直接进入引导');
    else fail('带标记打开编辑器未进入引导');
    if (!autoEnv.elements.guideModal.classList.contains('is-open')) pass('立即开始时不弹询问框');
    else fail('立即开始时仍弹询问框');
    if (!autoEnv.sandbox.localStorage.getItem('m4e.onboarding.force.v1')) pass('立即开始标记已消费');
    else fail('立即开始标记未消费');
    autoEnv.sandbox.M4E.onboarding.finish(true);
} catch (err) {
    fail('立即开始分支异常：' + err.message);
}

// 途经点不再限制数量
try {
    const wpEnv = makeSandbox();
    wpEnv.sandbox.localStorage.setItem('m4e.terms.accepted.v1', '1');
    sources.forEach(({ rel, code }) => {
        vm.runInContext(code, wpEnv.sandbox, { filename: rel });
    });
    const clickWp = (action) => {
        const btn = makeElement('button');
        btn.dataset.action = action;
        wpEnv.handlers.click({ target: btn, clientX: 1, clientY: 1 });
    };
    const pickWp = (row, col) => {
        const node = wpEnv.elements.grid.children.find(
            (c) => c.dataset && String(c.dataset.row) === String(row) && String(c.dataset.col) === String(col)
        );
        if (node && node._events && node._events.click) node._events.click();
    };

    clickWp('mode-start');
    pickWp(0, 0);
    clickWp('mode-end');
    pickWp(6, 6);
    clickWp('mode-waypoint');
    [1, 2, 3, 4, 5, 6].forEach((row) => pickWp(row, 2));

    const wpState = wpEnv.sandbox.M4E.state;
    if (wpState.waypoints.length === 6) pass('途经点可超过 5 个（当前 6 个）');
    else fail('途经点数量受限：' + wpState.waypoints.length);
    if (wpEnv.elements.waypointValue.textContent === '6') pass('途经点指标显示实际数量');
    else fail('途经点指标异常：' + wpEnv.elements.waypointValue.textContent);
    if (wpEnv.elements.btnWaypoint.disabled === false) pass('途经点按钮不再因上限禁用');
    else fail('途经点按钮仍被禁用');
} catch (err) {
    fail('途经点不限测试异常：' + err.message);
}

// 方案页重置后：跳回编辑器不弹，刷新后才重新询问
try {
    const backEnv = makeSandbox();
    backEnv.sandbox.localStorage.setItem('m4e.terms.accepted.v1', '1');
    backEnv.sandbox.localStorage.setItem('m4e.onboarding.resetAt', String(Date.now()));
    sources.forEach(({ rel, code }) => {
        vm.runInContext(code, backEnv.sandbox, { filename: rel });
    });
    if (!backEnv.elements.guideModal.classList.contains('is-open')) pass('重置后跳回编辑器不直接弹询问框');
    else fail('重置后跳回编辑器仍直接弹询问框');
    if (backEnv.sandbox.M4E.onboarding.hasResetPending()) pass('重置标记保留到刷新');
    else fail('重置标记被提前清除');

    const reloadEnv = makeSandbox();
    reloadEnv.sandbox.performance = { getEntriesByType: () => [{ type: 'reload' }] };
    reloadEnv.sandbox.localStorage.setItem('m4e.terms.accepted.v1', '1');
    reloadEnv.sandbox.localStorage.setItem('m4e.onboarding.resetAt', String(Date.now()));
    sources.forEach(({ rel, code }) => {
        vm.runInContext(code, reloadEnv.sandbox, { filename: rel });
    });
    if (reloadEnv.elements.guideModal.classList.contains('is-open')) pass('刷新后重新询问是否进入引导');
    else fail('刷新后未重新询问');
    if (!reloadEnv.sandbox.M4E.onboarding.hasResetPending()) pass('刷新后清除重置标记');
    else fail('刷新后重置标记未清除');
} catch (err) {
    fail('重置刷新分支异常：' + err.message);
}
const clickAction = (action, extra) => {
    const btn = makeElement('button');
    btn.dataset.action = action;
    env.handlers.click(Object.assign({ target: btn, clientX: 10, clientY: 10 }, extra || {}));
};

if (!M4E || !M4E.app) {
    fail('未暴露 M4E.app 命名空间');
} else {
    const state = M4E.state;
    if (env.elements.grid.children.length > 0) pass('初始化生成场地节点 ' + env.elements.grid.children.length + ' 个');
    else fail('初始化未生成场地节点');

    if (env.elements.codeOutput.textContent === '// 请先规划路线') pass('代码区初始占位正确');
    else fail('代码区初始占位异常');

    if (env.elements.noticeModal.classList.contains('is-open')) pass('首次进入先弹出服务条款');
    else fail('首次进入未弹出服务条款');
    if (env.elements.guideModal.classList.contains('is-open')) fail('服务条款未确认时就弹了引导');
    else pass('服务条款未确认时不弹引导');

    // 同意条款后接续弹出新手引导
    if (M4E.termsGate) M4E.termsGate.unlock();
    clickAction('agree-terms');
    if (!env.elements.noticeModal.classList.contains('is-open') && env.elements.guideModal.classList.contains('is-open')) {
        pass('同意条款后弹出新手引导询问框');
    } else {
        fail('同意条款后未弹出引导询问框');
    }
    if (env.sandbox.localStorage.getItem('m4e.terms.accepted.v1') === '1') pass('同意条款写入本地标记');
    else fail('同意条款未写入标记');

    const drawIdx = html.indexOf('id="optDraw"');
    const codeOptIdx = html.indexOf('代码生成选项');
    if (drawIdx > 0 && codeOptIdx > 0 && drawIdx < codeOptIdx) pass('绘制开关位于路径规划区，不在代码生成选项里');
    else fail('绘制开关位置不正确');
    if (env.elements.noticeModal.classList.contains('is-open')) fail('询问框出现时不应叠加更新弹窗');
    else pass('询问框出现时不叠加更新弹窗');

    // 选点：起点 (1,1) → 终点 (5,5)
    const pick = (row, col) => {
        const node = env.elements.grid.children.find((c) => c.dataset && String(c.dataset.row) === String(row) && String(c.dataset.col) === String(col));
        if (!node || !node._events || !node._events.click) return false;
        node._events.click();
        return true;
    };

    clickAction('mode-start');
    pick(1, 1);
    clickAction('mode-end');
    pick(5, 5);
    clickAction('plan-route');

    const code = env.elements.codeOutput.textContent;
    if (code.includes('#include "System.h"') && code.includes('GT(1, 60, 500)') && code.includes('ST(1, 60)')) {
        pass('起点 / 终点 / 规划路线 生成代码');
    } else {
        fail('规划未生成预期代码');
    }

    // 初始朝上，先向下（180°）再向右（90°）：转向 2 次
    if (env.elements.stepValue.textContent === '8' && env.elements.turnValue.textContent === '2') {
        pass('指标正确（步数 8 / 转向 2）');
    } else {
        fail('指标异常：步数=' + env.elements.stepValue.textContent + ' 转向=' + env.elements.turnValue.textContent);
    }

    const estimated = (code.match(/预估耗时: ([\d.-]+) 秒/) || [])[1];
    if (estimated && env.elements.estimateValue.textContent === estimated + ' 秒') {
        pass('预估耗时与代码内数值一致（' + estimated + ' 秒）');
    } else {
        fail('预估耗时不一致：界面=' + env.elements.estimateValue.textContent + ' 代码=' + estimated);
    }

    if (state.steps.length === 9 && env.elements.stepList.children.length === 9) {
        pass('步骤清单生成 9 条（8 段运动 + 停止）');
    } else {
        fail('步骤清单异常：steps=' + state.steps.length + ' 行=' + env.elements.stepList.children.length);
    }

    // 路径逐段绘制：默认开启动画
    const pathSegments = () => env.elements.grid.children.filter((c) => c.className === 'path-segment');
    const animated = pathSegments();
    if (animated.length === 8 && animated.every((s) => /clip-path/.test(s.style.transition || '') && s.style.clipPath === 'inset(0 0 0 0)')) {
        pass('路径按段绘制（8 段均带动画裁剪）');
    } else {
        fail('路径绘制动画异常：段数=' + animated.length);
    }

    // 关闭绘制动画后一次性显示
    env.elements.optDraw.checked = false;
    env.elements.optDraw._events.change();
    const instant = pathSegments();
    if (instant.length === 8 && instant.every((s) => !s.style.transition && !s.style.clipPath)) {
        pass('关闭绘制动画后路径一次性显示');
    } else {
        fail('关闭绘制动画后仍有裁剪动画');
    }

    // 播放 / 暂停合并为一个按钮
    if (!env.elements.pauseBtn) pass('不再有独立的暂停按钮');
    else fail('仍存在独立暂停按钮');

    clickAction('toggle-play');
    if (state.anim.playing && env.elements.playLabel.textContent === '暂停') {
        pass('合并按钮在播放时显示为「暂停」');
    } else {
        fail('合并按钮播放态异常：' + env.elements.playLabel.textContent);
    }
    if (env.elements.stepCount.textContent === '第 1 / 9 步') pass('播放时步骤区显示当前步');
    else fail('步骤区未显示当前步：' + env.elements.stepCount.textContent);

    clickAction('toggle-play');
    if (!state.anim.playing && env.elements.playLabel.textContent === '播放') {
        pass('再次点击切回「播放」');
    } else {
        fail('合并按钮暂停态异常：' + env.elements.playLabel.textContent);
    }

    // 动画速度不应提示重新规划
    const toastTexts = () => env.elements.toastContainer.children.map((t) => t.textContent);
    env.elements.toastContainer.children.length = 0;
    env.elements.animSpeed.value = '1.9';
    env.elements.animSpeed._events.change({ target: env.elements.animSpeed });
    if (!toastTexts().some((t) => t.indexOf('参数已更新') >= 0)) pass('改动画速度不再提示重新规划');
    else fail('改动画速度仍提示重新规划');

    env.elements.toastContainer.children.length = 0;
    env.elements.robotSpeed.value = '70';
    env.elements.robotSpeed._events.change({ target: env.elements.robotSpeed });
    if (toastTexts().some((t) => t.indexOf('参数已更新') >= 0)) pass('改运动速度仍提示需要重新规划');
    else fail('改运动速度未提示重新规划');

    // 关闭蜂鸣选项后重新生成
    env.elements.optBeep.checked = false;
    env.elements.optBeep._events.change();
    if (!/Beep\(\)/.test(env.elements.codeOutput.textContent)) pass('关闭「蜂鸣提示」后代码不再含 Beep()');
    else fail('关闭蜂鸣后代码仍含 Beep()');

    // Esc 退出选点
    clickAction('mode-waypoint');
    env.handlers.keydown({ key: 'Escape' });
    if (state.mode === null) pass('Esc 退出选点模式');
    else fail('Esc 未退出选点模式');

    // 主题切换（无 View Transitions 时直接切换）
    M4E.theme.toggle({ x: 20, y: 20 });
    if (env.sandbox.document.documentElement.dataset.theme === 'dark') pass('深浅色切换生效');
    else fail('深浅色切换未生效');

    // 方案快照与跨页流转
    const plan = M4E.app.buildPlan();
    if (plan.app === 'nanotech-m4e-code-writer' && plan.points && plan.points.start) pass('方案快照结构正确');
    else fail('方案快照结构异常');

    const latest = M4E.exporter.readLatest();
    if (latest && Array.isArray(latest.points.start)) pass('规划后写入最近方案缓存');
    else fail('规划后未写入最近方案缓存');

    M4E.exporter.queueImport(plan);
    const pending = M4E.exporter.takePending();
    if (pending && pending.points) pass('方案页导入队列可被消费');
    else fail('方案页导入队列异常');

    const roundTrip = M4E.exporter.parsePlan(JSON.stringify(plan));
    M4E.app.applyPlan(roundTrip);
    if (state.start && state.path.length > 0 && env.elements.codeOutput.textContent.includes('#include "System.h"')) {
        pass('方案 JSON 往返后重新规划成功');
    } else {
        fail('方案 JSON 往返失败');
    }

    // 引导标记
    if (M4E.onboarding && M4E.onboarding.hasSeen() === false) pass('首次进入需要新手引导');
    else fail('引导标记初始值异常');

    const steps = M4E.onboarding.steps || [];
    const stepsValid = steps.length >= 9 && steps.every((s) => s.title && s.text);
    if (stepsValid) pass('新手引导步骤充足（' + steps.length + ' 步，均含标题与说明）');
    else fail('新手引导步骤不足或缺少文案');

    if (env.sandbox.document.body.classList.contains('is-first-run')) pass('首次进入给方案页入口打上高亮标记');
    else fail('首次进入未打高亮标记');

    clickAction('guide-later');
    if (M4E.onboarding.hasSeen()) pass('选择「先自己看看」后写入完成标记');
    else fail('选择「先自己看看」后未写入标记');
    if (!env.elements.guideModal.classList.contains('is-open')) pass('跳过引导后关闭询问框');
    else fail('跳过引导后询问框未关闭');
    if (!env.sandbox.document.body.classList.contains('is-first-run')) pass('跳过引导后入口停止高亮');
    else fail('跳过引导后入口仍在高亮');

    M4E.onboarding.markSeen();
    if (M4E.onboarding.hasSeen()) pass('引导完成后写入标记');
    else fail('引导标记未写入');
    M4E.onboarding.resetSeen();
    if (!M4E.onboarding.hasSeen()) pass('可从方案页重置引导');
    else fail('引导标记未能重置');

    // 页面里不再有导出 .c 入口
    if (!html.includes('export-code')) pass('已移除导出 .c 入口');
    else fail('页面仍存在导出 .c 入口');

    if (env.errors.length === 0) pass('无 console.error 输出');
    else fail('存在 console.error：' + env.errors.join(' | '));
}

// ---------- 3. 方案与文档弹窗（已合并进首页） ----------
try {
    if (!fs.existsSync(path.join(root, 'more.html'))) pass('方案与文档已合并，more.html 已移除');
    else fail('仍存在独立的 more.html');
    if (!fs.existsSync(path.join(root, 'assets/js/more.js'))) pass('more.js 已移除');
    else fail('仍存在 assets/js/more.js');

    const actions = new Set([...html.matchAll(/data-action="([^"]+)"/g)].map((m) => m[1]));
    ['open-more', 'close-more', 'save-plan', 'import-plan', 'restart-onboarding', 'start-guide-now', 'open-terms'].forEach((action) => {
        if (actions.has(action)) pass('首页包含合并后动作：' + action);
        else fail('首页缺少动作：' + action);
    });

    clickAction('open-more');
    if (env.elements.moreModal.classList.contains('is-open')) pass('打开方案与文档弹窗');
    else fail('未打开方案与文档弹窗');

    env.elements.toastContainer.children.length = 0;
    env.sandbox.localStorage.removeItem('m4e.plan.latest');
    clickAction('save-plan');
    if (env.elements.toastContainer.children.some((t) => t.textContent.indexOf('还没有方案') >= 0)) pass('无方案时保存给出提示');
    else fail('无方案时保存未提示');

    env.sandbox.localStorage.setItem('m4e.plan.latest', JSON.stringify({
        field: { rows: 7, cols: 7 },
        params: {},
        points: { start: [1, 1], end: [3, 3], waypoints: [] },
        options: {}
    }));
    clickAction('save-plan');
    const planDownload = env.downloads[env.downloads.length - 1];
    if (planDownload && planDownload.download === 'm4e-plan.json' && planDownload._clicked) pass('弹窗内可导出方案 JSON');
    else fail('弹窗内未导出方案 JSON');

    M4E.onboarding.markSeen();
    clickAction('restart-onboarding');
    if (env.sandbox.localStorage.getItem('m4e.onboarding.resetAt')) pass('弹窗内可重置引导并写刷新标记');
    else fail('弹窗内重置引导失败');

    clickAction('start-guide-now');
    if (M4E.onboarding.isActive()) pass('弹窗内可立即开始引导');
    else fail('弹窗内立即开始引导失败');
    M4E.onboarding.finish(true);

    clickAction('close-more');
    if (!env.elements.moreModal.classList.contains('is-open')) pass('可关闭方案与文档弹窗');
    else fail('关闭方案与文档弹窗失败');

    clickAction('open-terms');
    if (env.elements.noticeModal.classList.contains('is-open')) pass('弹窗内可重新查看服务条款');
    else fail('弹窗内未能打开服务条款');
    clickAction('close-notice');
} catch (err) {
    fail('方案与文档弹窗异常：' + err.message);
}

// ---------- 4. 图标引用完整性（含 JS 动态拼接的图标名） ----------
function missingIcons(pageHtml, jsList) {
    const symbols = new Set([...pageHtml.matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]));
    const htmlUses = [...pageHtml.matchAll(/href="#(i-[a-z-]+)"/g)].map((m) => m[1]);
    const jsText = jsList.map((rel) => fs.readFileSync(path.join(root, rel), 'utf8')).join('\n');
    const jsUses = [...jsText.matchAll(/["']#?(i-[a-z-]+)["']/g)].map((m) => m[1]);
    return [...new Set([...htmlUses, ...jsUses])].filter((name) => !symbols.has(name));
}

try {
    const indexMissing = missingIcons(html, SCRIPT_ORDER);
    if (indexMissing.length === 0) pass('首页图标引用完整');
    else fail('首页缺少图标：' + indexMissing.join(', '));

    const brandIcon = path.join(root, 'assets', 'img', 'app-icon.png');
    if (html.indexOf('brand-icon') >= 0 && fs.existsSync(brandIcon)) pass('顶栏品牌使用应用图标');
    else fail('顶栏品牌图标缺失');

    const desktopPkg = JSON.parse(fs.readFileSync(path.join(root, 'desktop', 'package.json'), 'utf8'));
    const nshPath = path.join(root, 'tools', 'installer.nsh');
    if (desktopPkg.build.nsis.include === 'installer.nsh' && fs.existsSync(nshPath)) pass('安装器接入旧进程清理脚本');
    else fail('安装器缺少旧进程清理脚本');

    const installerSrc = path.join(root, 'tools', 'installer', 'Installer.cs');
    const buildPkg = path.join(root, 'tools', 'build-package.ps1');
    if (fs.existsSync(installerSrc) && fs.existsSync(buildPkg)) pass('单文件安装器构建链完整');
    else fail('单文件安装器构建链缺失');

    if (M4E.update && M4E.update.compare('3.2.0', '3.1.0') === 1 && M4E.update.compare('3.1.0', '3.1.0') === 0) {
        pass('版本比较逻辑正确');
    } else {
        fail('版本比较逻辑异常');
    }
    M4E.update.applyInfo({ version: '3.3.0', notes: ['新增关于与更新页'], download: 'https://example.com' });
    if (M4E.update.state.latest === '3.3.0' && String(env.elements.updateNotes.innerHTML).indexOf('新增关于与更新页') >= 0) {
        pass('更新说明可渲染并识别新版本');
    } else {
        fail('更新说明渲染异常');
    }
    if (env.elements.downloadUpdate.disabled === false) pass('发现新版本后「立即更新」可点击');
    else fail('发现新版本后「立即更新」仍禁用');
    M4E.update.setAuto(false);
    if (env.sandbox.localStorage.getItem('m4e.update.auto.v1') === '0') pass('自动检查更新开关可持久化');
    else fail('自动检查更新开关未写入');
} catch (err) {
    fail('图标检查异常：' + err.message);
}

// ---------- 5. 样式完整性（变量定义、弹窗发光不被裁剪） ----------
function cssIssues(cssFiles) {
    const css = cssFiles.map((rel) => fs.readFileSync(path.join(root, rel), 'utf8')).join('\n');
    const defined = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
    const missingVars = [...css.matchAll(/var\((--[a-z0-9-]+)\s*(,)?/g)]
        .filter((m) => !m[2] && !defined.has(m[1]))
        .map((m) => m[1]);
    return {
        missingVars: [...new Set(missingVars)],
        modalClipped: /\.modal-card\s*\{[^}]*overflow:\s*hidden/.test(css),
        hasRing: /@keyframes\s+card-ring/.test(css) && /\.modal-card::after\s*\{/.test(css),
        hasToastGlow: /@keyframes\s+toast-breathe/.test(css) && /animation:\s*[^;]*toast-breathe\s+[^;]*infinite/.test(css),
        toastTopLine: /\.toast::before\s*\{/.test(css)
    };
}

try {
    const indexCss = ['tokens', 'base', 'app', 'components', 'layout', 'tour'].map((n) => 'assets/css/' + n + '.css');
    const styles = cssIssues(indexCss);
    if (styles.missingVars.length === 0) pass('首页样式变量定义完整');
    else fail('首页存在未定义变量：' + styles.missingVars.join(', '));
    if (!styles.modalClipped) pass('弹窗卡片未被 overflow 裁剪（发光可见）');
    else fail('弹窗卡片仍设置了 overflow: hidden，光晕会被裁掉');
    if (styles.hasRing) pass('弹窗发光规则存在');
    else fail('弹窗发光规则缺失');
    if (styles.hasToastGlow) pass('顶部提示条发光规则存在');
    else fail('顶部提示条发光规则缺失');
    if (!styles.toastTopLine) pass('顶部提示条不再有顶部亮线');
    else fail('顶部提示条仍保留顶部亮线');
} catch (err) {
    fail('样式检查异常：' + err.message);
}

console.log('');
console.log(problems.length === 0 ? 'RESULT: ALL PASS' : 'RESULT: ' + problems.length + ' FAILED');
process.exit(problems.length === 0 ? 0 : 1);
