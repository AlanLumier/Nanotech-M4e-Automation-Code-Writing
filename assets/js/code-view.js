/* 代码视图：逐行渲染 + 语法着色 + 行高亮；textContent 始终等于原始代码，复制/导出不受影响 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};
    const { $ } = M4E.util;

    // 不含反斜杠的着色规则，避免转义层级混乱：行注释 / 字符串 / 预处理 / 数字 / 关键字
    const TOKEN = /(\/\/.*)|("[^"]*")|(^[ ]*#[a-zA-Z]+)|(?<![A-Za-z0-9_.])([0-9]+(?:\.[0-9]+)?)(?![A-Za-z0-9_])|(?<![A-Za-z0-9_])(int|float|char|void|return|if|else|for|while|const|struct|unsigned)(?![A-Za-z0-9_])/g;

    let lineNodes = [];
    let activeLines = [];

    function tokenize(text, target) {
        let last = 0;
        let match;
        TOKEN.lastIndex = 0;
        while ((match = TOKEN.exec(text)) !== null) {
            if (match.index > last) {
                target.appendChild(document.createTextNode(text.slice(last, match.index)));
            }
            const span = document.createElement('span');
            span.className = match[1] ? 'tok-comment'
                : match[2] ? 'tok-string'
                : match[3] ? 'tok-pre'
                : match[4] ? 'tok-num'
                : 'tok-kw';
            span.textContent = match[0];
            target.appendChild(span);
            last = match.index + match[0].length;
        }
        if (last < text.length) {
            target.appendChild(document.createTextNode(text.slice(last)));
        }
    }

    function render(code) {
        const pre = $('codeOutput');
        pre.textContent = '';
        lineNodes = [];
        activeLines = [];

        const lines = String(code).split('\n');
        lines.forEach((text, index) => {
            const lineNode = document.createElement('span');
            lineNode.className = 'code-line';
            lineNode.dataset.line = String(index);
            tokenize(text, lineNode);
            // 换行放在行节点内部，textContent 才能还原完整代码
            if (index < lines.length - 1) {
                lineNode.appendChild(document.createTextNode('\n'));
            }
            pre.appendChild(lineNode);
            lineNodes.push(lineNode);
        });
    }

    function clearHighlight() {
        activeLines.forEach((node) => node.classList.remove('is-active'));
        activeLines = [];
    }

    function highlight(lines) {
        clearHighlight();
        (lines || []).forEach((index) => {
            const node = lineNodes[index];
            if (!node) return;
            node.classList.add('is-active');
            activeLines.push(node);
        });
        if (activeLines.length) {
            const target = activeLines[0];
            if (target.scrollIntoView) target.scrollIntoView({ block: 'nearest' });
        }
    }

    function text() {
        return $('codeOutput').textContent;
    }

    M4E.codeView = { render, highlight, clearHighlight, text };
})(window);
