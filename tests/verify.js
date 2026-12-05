// 回归测试：代码生成结果与基线一致 + 页面脚本在 DOM 桩中的初始化与交互
// 运行方式：node tests/verify.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const pagePath = path.join(root, '纳英特M4e代码编写系统V2.9Pro.html');
const goldenPath = path.join(__dirname, 'golden-codegen.json');

const problems = [];
const pass = (message) => console.log('PASS  ' + message);
const fail = (message) => { problems.push(message); console.log('FAIL  ' + message); };

const html = fs.readFileSync(pagePath, 'utf8');
const golden = JSON.parse(fs.readFileSync(goldenPath, 'utf8'));

function extractGenerateCode(source) {
    const lines = source.split(/\r?\n/);
    let start = -1;
    for (let i = 0; i < lines.length; i++) {
        if (/function generateCode\(path\)\s*\{/.test(lines[i])) { start = i; break; }
    }
    if (start < 0) return null;
    let end = start;
    for (let i = start + 1; i < lines.length; i++) {
        if (lines[i].trim().startsWith('// ---------- 动画 ----------')) { end = i - 1; break; }
    }
    while (end > start && lines[end].trim() === '') end--;
    return lines.slice(start, end + 1).join('\n');
}

function compile(fnText) {
    const body = fnText.slice(fnText.indexOf('{') + 1, fnText.lastIndexOf('}'));
    return new Function('path', 'document', 'start', 'end', 'waypoints', 'rows', 'cols', 'preTime', 'turnTime', body);
}

function codegen(fn, scenario) {
    const nodes = {};
    const doc = {
        getElementById(id) {
            if (!nodes[id]) nodes[id] = { value: scenario.inputs[id], textContent: '' };
            return nodes[id];
        }
    };
    fn(scenario.path, doc, scenario.start, scenario.end, scenario.waypoints, scenario.rows, scenario.cols,
        (s) => Math.round(500 * 60 / s), (s) => Math.round(300 * 60 / s));
    return nodes['codeOutput'].textContent;
}

const fnText = extractGenerateCode(html);
if (!fnText) {
    fail('未找到 generateCode 实现');
} else {
    const generated = compile(fnText);
    golden.forEach((scenario) => {
        const actual = codegen(generated, scenario);
        if (actual === scenario.code) pass('代码生成与基线一致：' + scenario.name);
        else fail('代码生成偏离基线：' + scenario.name);
    });
}

// ---------- DOM 桩 ----------
function makeElement(tag) {
    return {
        tag, id: '', value: '', textContent: '', innerHTML: '', disabled: false,
        dataset: {}, children: [],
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
        appendChild(child) { this.children.push(child); return child; },
        append(...nodes) { nodes.forEach((n) => this.children.push(n)); },
        remove() {},
        setAttribute() {},
        getAttribute() { return null; },
        querySelectorAll() { return []; },
        querySelector() { return null; },
        closest(selector) { return String(selector).startsWith('[data-action]') && this.dataset.action ? this : null; },
        addEventListener(type, handler) { (this._events || (this._events = {}))[type] = handler; },
        focus() {}, select() {}, blur() {}
    };
}

const elements = {};
[...html.matchAll(/id="([^"]+)"/g)].forEach((m) => {
    const el = makeElement('stub');
    el.id = m[1];
    elements[m[1]] = el;
});

const defaults = {
    rows: '7', cols: '7', robotSpeed: '60', hd0: '545', hd1: '665', hd2: '450',
    calcValue1: '0', calcValue2: '0', motorPort2: '2', motorPort3: '3',
    initialDirection: '0', animSpeed: '1.4'
};
Object.keys(defaults).forEach((id) => { if (elements[id]) elements[id].value = defaults[id]; });

const modeButtons = ['start', 'end', 'waypoint'].map((mode) => {
    const btn = makeElement('button');
    btn.dataset.mode = mode;
    btn.dataset.action = 'mode-' + mode;
    return btn;
});

const actionButtons = {};
['clear-all', 'plan-route', 'play', 'pause', 'reset-animation', 'toggle-robot',
 'calculate', 'insert-result', 'copy-code', 'close-notice', 'generate-grid'].forEach((action) => {
    const btn = makeElement('button');
    btn.dataset.action = action;
    actionButtons[action] = btn;
});

let clickHandler = null;
const consoleErrors = [];

const sandbox = {
    document: {
        getElementById: (id) => elements[id] || null,
        createElement: (tag) => makeElement(tag),
        querySelectorAll: (selector) => (selector === '[data-mode]' ? modeButtons : []),
        querySelector: () => null,
        addEventListener: (type, handler) => { if (type === 'click') clickHandler = handler; },
        body: makeElement('body')
    },
    window: { isSecureContext: false },
    navigator: {},
    requestAnimationFrame: (cb) => { cb(); return 1; },
    cancelAnimationFrame: () => {},
    setTimeout: () => 0,
    clearTimeout: () => {},
    console: {
        log: () => {},
        warn: () => {},
        error: (...args) => consoleErrors.push(args.join(' '))
    }
};

const scriptText = (html.match(/<script>([\s\S]*?)<\/script>/) || [])[1];
if (!scriptText) {
    fail('未找到页面内联脚本');
} else {
    try {
        vm.runInNewContext(scriptText, sandbox, { filename: 'm4e-page.js', timeout: 5000 });
        pass('页面脚本初始化无异常');
    } catch (err) {
        fail('页面脚本初始化异常：' + err.message);
    }
}

if (elements.grid && elements.grid.children.length > 0) pass('初始化生成场地节点 ' + elements.grid.children.length + ' 个');
else fail('初始化未生成场地节点');

if (elements.codeOutput && elements.codeOutput.textContent === '// 请先规划路线') pass('代码区初始占位正确');
else fail('代码区初始占位异常');

if (elements.noticeModal && elements.noticeModal.classList.contains('is-open')) pass('用前须知弹窗默认开启');
else fail('用前须知弹窗未开启');

function clickAction(action) {
    const button = actionButtons[action] || modeButtons.find((btn) => btn.dataset.action === action);
    if (!button) { fail('找不到动作按钮：' + action); return; }
    clickHandler({ target: button });
}

function clickIntersection(row, col) {
    const node = elements.grid.children.find(
        (el) => el.dataset && String(el.dataset.row) === String(row) && String(el.dataset.col) === String(col)
    );
    if (!node || !node._events || !node._events.click) return false;
    node._events.click();
    return true;
}

try {
    clickAction('mode-start');
    clickIntersection(3, 3);
    clickAction('mode-end');
    clickIntersection(5, 5);
    clickAction('plan-route');

    const code = elements.codeOutput.textContent;
    if (code.includes('#include "System.h"') && code.includes('GT(') && code.includes('ST(1, 60)')) {
        pass('起点 / 终点 / 规划路线 交互链路可用');
    } else {
        fail('交互链路未生成预期代码');
    }

    if (elements.stepValue.textContent === 4 && elements.turnValue.textContent === 3) {
        pass('统计指标更新正确（步数 4 / 转弯 3）');
    } else {
        fail('统计指标异常：步数=' + elements.stepValue.textContent + ' 转弯=' + elements.turnValue.textContent);
    }
} catch (err) {
    fail('交互链路异常：' + err.message);
}

if (consoleErrors.length === 0) pass('无 console.error 输出');
else fail('存在 console.error：' + consoleErrors.join(' | '));

console.log('');
console.log(problems.length === 0 ? 'RESULT: ALL PASS' : 'RESULT: ' + problems.length + ' FAILED');
process.exit(problems.length === 0 ? 0 : 1);
