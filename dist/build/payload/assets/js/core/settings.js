/* 参数本地保存：写入 localStorage，隐私模式下自动降级为不保存 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};
    const { $ } = M4E.util;

    const KEY = 'm4e.settings.v1';
    const FIELDS = ['rows', 'cols', 'robotSpeed', 'hd0', 'hd1', 'hd2', 'motorPort2', 'motorPort3', 'initialDirection', 'animSpeed'];
    const DEFAULTS = {
        rows: '7', cols: '7', robotSpeed: '60', hd0: '545', hd1: '665', hd2: '450',
        motorPort2: '2', motorPort3: '3', initialDirection: '0', animSpeed: '1.4'
    };

    function read() {
        try {
            const raw = global.localStorage.getItem(KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (err) {
            return null;
        }
    }

    function values() {
        const data = {};
        FIELDS.forEach((id) => {
            const el = $(id);
            if (el) data[id] = el.value;
        });
        return data;
    }

    function write(data) {
        try {
            global.localStorage.setItem(KEY, JSON.stringify(data || values()));
        } catch (err) {
            // 存储不可用时静默跳过
        }
    }

    function apply() {
        const data = read();
        FIELDS.forEach((id) => {
            const el = $(id);
            if (!el) return;
            el.value = data && data[id] !== undefined ? data[id] : DEFAULTS[id];
        });
    }

    function reset() {
        try {
            global.localStorage.removeItem(KEY);
        } catch (err) {
            // 忽略
        }
        FIELDS.forEach((id) => {
            const el = $(id);
            if (el) el.value = DEFAULTS[id];
        });
    }

    function bind(onChange) {
        FIELDS.forEach((id) => {
            const el = $(id);
            if (!el) return;
            el.addEventListener('change', () => {
                write();
                if (typeof onChange === 'function') onChange(id);
            });
        });
    }

    M4E.settings = { KEY, FIELDS, DEFAULTS, read, values, write, apply, reset, bind };
})(window);
