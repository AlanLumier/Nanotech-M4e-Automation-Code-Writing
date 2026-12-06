/* 动画播放：按路径分段推进，向调用方回报进度与当前步 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};
    const state = M4E.state;

    let raf = null;
    let callbacks = {};

    function notify(name, a, b) {
        if (typeof callbacks[name] === 'function') callbacks[name](a, b);
    }

    function finish() {
        state.anim.playing = false;
        raf = null;
        notify('onUpdate', state.anim.index, 0);
        notify('onFinish');
    }

    function tick() {
        const anim = state.anim;
        if (!anim.playing) return;
        if (!state.path.length || anim.index >= state.path.length - 1) {
            finish();
            return;
        }
        anim.progress += 0.012 * anim.speed;
        if (anim.progress >= 1) {
            anim.progress = 0;
            anim.index++;
            if (anim.index >= state.path.length - 1) {
                finish();
                return;
            }
            notify('onStep', anim.index);
        }
        notify('onUpdate', anim.index, anim.progress);
        raf = global.requestAnimationFrame(tick);
    }

    function play() {
        const anim = state.anim;
        if (!state.path.length || anim.playing) return false;
        if (anim.index >= state.path.length - 1) anim.index = 0;
        anim.playing = true;
        notify('onUpdate', anim.index, anim.progress);
        raf = global.requestAnimationFrame(tick);
        return true;
    }

    function pause() {
        state.anim.playing = false;
        if (raf) global.cancelAnimationFrame(raf);
        raf = null;
    }

    function reset() {
        pause();
        state.anim.index = 0;
        state.anim.progress = 0;
        notify('onUpdate', 0, 0);
    }

    function setSpeed(value) {
        const speed = parseFloat(value);
        state.anim.speed = Number.isFinite(speed) ? speed : 1.4;
        return state.anim.speed;
    }

    function progressPercent() {
        const total = state.path.length - 1;
        if (total <= 0) return 0;
        return Math.min(100, ((state.anim.index + state.anim.progress) / total) * 100);
    }

    M4E.animation = { init: (cb) => { callbacks = cb || {}; }, play, pause, reset, setSpeed, progressPercent };
})(window);
