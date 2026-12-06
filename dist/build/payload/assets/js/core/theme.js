/* 深浅色主题：切换时从点击位置做圆形扩散转场（View Transitions API），不支持则直接切换 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};

    const KEY = 'm4e.theme.v1';

    function current() {
        return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    }

    function paint(theme) {
        document.documentElement.dataset.theme = theme;
        document.documentElement.style.colorScheme = theme;

        const use = document.querySelector('#themeToggle use');
        if (use) use.setAttribute('href', theme === 'dark' ? '#i-sun' : '#i-moon');

        const button = document.getElementById('themeToggle');
        if (button) {
            button.setAttribute('aria-pressed', String(theme === 'dark'));
            button.setAttribute('title', theme === 'dark' ? '切换到浅色' : '切换到深色');
        }
    }

    function persist(theme) {
        try {
            global.localStorage.setItem(KEY, theme);
        } catch (err) {
            // 存储不可用时只在本次会话生效
        }
    }

    function init() {
        let saved = null;
        try {
            saved = global.localStorage.getItem(KEY);
        } catch (err) {
            saved = null;
        }
        const prefersDark = !!(global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches);
        paint(saved === 'dark' || saved === 'light' ? saved : (prefersDark ? 'dark' : 'light'));
    }

    function toggle(origin) {
        const next = current() === 'dark' ? 'light' : 'dark';
        const commit = () => {
            paint(next);
            persist(next);
        };

        const reduce = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
        if (!document.startViewTransition || reduce) {
            commit();
            return;
        }

        document.documentElement.style.setProperty('--reveal-x', (origin && origin.x != null ? origin.x : global.innerWidth - 48) + 'px');
        document.documentElement.style.setProperty('--reveal-y', (origin && origin.y != null ? origin.y : 44) + 'px');
        document.startViewTransition(commit);
    }

    M4E.theme = { init, toggle, current };
})(window);
