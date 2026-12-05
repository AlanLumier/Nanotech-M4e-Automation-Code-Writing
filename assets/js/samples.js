/* 示例路线：给第一次使用的同学一个可直接运行的场景 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};

    const demo = {
        name: '示例：两站巡线',
        rows: 6,
        cols: 6,
        start: [1, 1],
        end: [5, 5],
        waypoints: [[1, 4], [4, 4]]
    };

    M4E.samples = { demo };
})(window);
