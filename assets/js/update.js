/* 关于与更新：读取公开仓库的 version.json，比较版本并提示更新 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};
    const { $ } = M4E.util;

    const CURRENT = '3.3.3';
    const AUTO_KEY = 'm4e.update.auto.v1';
    const REPO = 'AlanLumier/Nanotech-M4e-Automation-Code-Writing';
    const RAW_URL = 'https://cdn.jsdelivr.net/gh/' + REPO + '@main/version.json';
    const RAW_FALLBACK = 'https://raw.githubusercontent.com/' + REPO + '/main/version.json';
    const API_URL = 'https://api.github.com/repos/' + REPO + '/releases/latest';

    const state = { latest: null, notes: [], download: '', checked: false, error: '', busy: false };

    function parts(version) {
        return String(version || '').replace(/^v/i, '').trim().split('.').map((n) => parseInt(n, 10) || 0);
    }

    function compare(a, b) {
        const pa = parts(a);
        const pb = parts(b);
        for (let i = 0; i < 3; i += 1) {
            if ((pa[i] || 0) > (pb[i] || 0)) return 1;
            if ((pa[i] || 0) < (pb[i] || 0)) return -1;
        }
        return 0;
    }

    function autoEnabled() {
        try { return global.localStorage.getItem(AUTO_KEY) !== '0'; } catch (err) { return true; }
    }

    function setAuto(on) {
        try {
            if (on) global.localStorage.removeItem(AUTO_KEY);
            else global.localStorage.setItem(AUTO_KEY, '0');
        } catch (err) { /* 忽略 */ }
        render();
    }

    function escapeHtml(text) {
        return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function render() {
        const current = $('currentVersion');
        if (current) current.textContent = 'v' + CURRENT;
        const about = $('aboutVersion');
        if (about) about.textContent = 'V' + CURRENT;
        const auto = $('autoUpdate');
        if (auto) auto.checked = autoEnabled();

        const status = $('updateStatus');
        const button = $('downloadUpdate');
        const notes = $('updateNotes');
        if (!status) return;

        if (state.busy) {
            status.textContent = '正在检查…';
        } else if (state.error) {
            status.textContent = '检查失败：' + state.error;
        } else if (state.latest) {
            status.textContent = '发现新版本 v' + state.latest;
        } else if (state.checked) {
            status.textContent = '已是最新版本';
        } else {
            status.textContent = '尚未检查';
        }

        if (button) {
            button.disabled = !state.latest;
            button.textContent = state.latest ? '立即更新到 v' + state.latest : '立即更新';
        }

        if (notes) {
            if (!state.notes.length) {
                notes.innerHTML = '<p class="update-empty">' + (state.checked ? '当前版本没有新的更新说明。' : '点击「检查更新」获取最新版本说明。') + '</p>';
            } else {
                notes.innerHTML = '<h4>更新内容' + (state.latest ? ' · v' + escapeHtml(state.latest) : '') + '</h4><ul>'
                    + state.notes.map((line) => '<li>' + escapeHtml(line) + '</li>').join('')
                    + '</ul>';
            }
        }
    }

    function applyInfo(info) {
        state.latest = info && info.version && compare(info.version, CURRENT) > 0 ? String(info.version) : null;
        state.notes = Array.isArray(info && info.notes) ? info.notes : [];
        state.download = (info && info.download) || ('https://github.com/' + REPO + '/releases/latest');
        state.checked = true;
        state.error = '';
        render();
        return state;
    }

    function fetchJson(url) {
        if (typeof global.fetch !== 'function') return Promise.reject(new Error('当前环境不支持联网'));
        return global.fetch(url, { cache: 'no-store' }).then((res) => {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.json();
        });
    }

    function friendlyError(err) {
        const raw = err && err.message ? err.message : '';
        if (/404/.test(raw)) return '无法更新：更新信息不存在（HTTP 404）';
        if (/403/.test(raw)) return '无法更新：请求被拒绝（HTTP 403）';
        if (/429/.test(raw)) return '无法更新：请求过于频繁（HTTP 429），请稍后再试';
        if (/HTTP 5\\d\\d/.test(raw)) return '无法更新：服务器错误（' + raw + '）';
        if (/JSON|Unexpected token/i.test(raw)) return '无法更新：更新信息格式异常，请稍后再试';
        if (raw) return '无法更新：' + raw;
        return '无法更新：网络不可用，请检查网络后重试';
    }

    function check(options) {
        const opts = options || {};
        if (state.busy) return Promise.resolve(state);
        state.busy = true;
        state.error = '';
        render();
        const bust = RAW_URL + '?t=' + Date.now();
        return fetchJson(bust)
            .catch(() => fetchJson(API_URL).then((release) => ({
                version: release.tag_name,
                notes: String(release.body || '').split(/\r?\n/).map((s) => s.replace(/^[-*]\s*/, '').trim()).filter(Boolean),
                download: release.html_url
            })))
            .then((info) => {
                state.busy = false;
                applyInfo(info);
                if (state.latest && !opts.silent && M4E.toast) {
                    M4E.toast.show('发现新版本 v' + state.latest, 'info', 4200);
                }
                return state;
            })
            .catch((err) => {
                state.busy = false;
                state.checked = true;
                state.error = friendlyError(err);
                render();
                if (!opts.silent && M4E.toast) M4E.toast.show('检查更新失败：' + state.error, 'warning', 3800);
                return state;
            });
    }

    function open(tab) {
        const modal = $('aboutModal');
        if (!modal) return;
        render();
        switchTab(tab || (state.latest ? 'update' : 'about'));
        modal.classList.add('is-open');
        if (!state.checked && !state.busy) check({ silent: true });
    }

    function close() {
        const modal = $('aboutModal');
        if (modal) modal.classList.remove('is-open');
    }

    function switchTab(tab) {
        const name = tab === 'update' ? 'update' : 'about';
        document.querySelectorAll('[data-about-tab]').forEach((btn) => {
            btn.classList.toggle('is-active', btn.dataset.aboutTab === name);
        });
        document.querySelectorAll('[data-about-panel]').forEach((panel) => {
            panel.hidden = panel.dataset.aboutPanel !== name;
        });
    }

    function download() {
        if (!state.latest) {
            check({ silent: false });
            return;
        }
        const url = state.download || ('https://github.com/' + REPO + '/releases/latest');
        if (global.open) global.open(url, '_blank', 'noopener');
    }

    function init() {
        render();
        if (!autoEnabled()) return;
        const timer = global.setTimeout ? global.setTimeout.bind(global) : null;
        if (!timer) return;
        timer(() => {
            const busy = document.querySelector('.modal.is-open');
            check({ silent: true }).then(() => {
                if (state.latest && !busy) {
                    if (M4E.toast) M4E.toast.show('发现新版本 v' + state.latest + '，可在「关于与更新」查看', 'info', 4800);
                    open('update');
                }
            });
        }, 2500);
    }

    M4E.update = {
        CURRENT,
        state,
        init,
        open,
        close,
        check,
        compare,
        applyInfo,
        switchTab,
        download,
        setAuto,
        autoEnabled
    };
})(window);
