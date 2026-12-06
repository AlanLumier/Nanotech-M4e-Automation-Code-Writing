/* 通用工具：DOM 取值、时间换算、方向判定 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};

    const $ = (id) => document.getElementById(id);

    // 与原实现保持一致的直行 / 转弯耗时换算
    const preTime = (speed) => Math.round(500 * 60 / speed);
    const turnTime = (speed) => Math.round(300 * 60 / speed);

    const directionOf = (dy, dx) => {
        if (dy === -1 && dx === 0) return 0;
        if (dy === 0 && dx === 1) return 1;
        if (dy === 1 && dx === 0) return 2;
        return 3;
    };

    const DIR_NAMES = ['上', '右', '下', '左'];
    const TARGET_NAMES = { start: '起点', waypoint: '途经点', end: '终点', normal: '下一路口' };

    M4E.util = { $, preTime, turnTime, directionOf, DIR_NAMES, TARGET_NAMES };
})(window);
