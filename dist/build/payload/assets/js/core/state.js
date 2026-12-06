/* 全局状态：点位、路线、代码步骤、动画进度、生成选项 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};

    const state = {
        rows: 6,
        cols: 6,
        start: null,
        end: null,
        waypoints: [],
        mode: null,
        path: [],
        steps: [],
        options: { lcd: true, beep: true, sprint: true, estimate: true, drawPath: true },
        anim: { index: 0, progress: 0, playing: false, speed: 1.4, robotVisible: true }
    };

    M4E.state = state;

    M4E.resetPoints = function resetPoints() {
        state.start = null;
        state.end = null;
        state.waypoints = [];
        state.mode = null;
        state.path = [];
        state.steps = [];
        state.anim.index = 0;
        state.anim.progress = 0;
        state.anim.playing = false;
    };
})(window);
