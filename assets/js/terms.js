/* 服务条款滚动确认门：必须把条款读完（滚到底）才允许「同意 / 确定」
   放在 app.js 之前加载；app.js 在弹出与初始化时调用 install/reset。 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};
    const LOCK_BUFFER = 8; // 距底部 8px 内视为读完，避免亚像素误差卡住

    let bodyEl;
    let agreeBtn;
    let confirmBtn;

    function el(id) {
        return document.getElementById(id);
    }

    function setUnlocked(unlocked) {
        if (agreeBtn) agreeBtn.disabled = !unlocked;
        if (confirmBtn) confirmBtn.disabled = !unlocked;
        if (bodyEl && bodyEl.classList) bodyEl.classList.toggle('is-complete', !!unlocked);
    }

    function reachedBottom() {
        if (!bodyEl) return false;
        const top = bodyEl.scrollTop || 0;
        const client = bodyEl.clientHeight || 0;
        const full = bodyEl.scrollHeight || 0;
        // 内容不足一屏（无滚动条）直接视为读完，避免死锁
        if (full && client && full - client <= 1) return true;
        return top + client >= full - LOCK_BUFFER;
    }

    function onScroll() {
        if (reachedBottom()) setUnlocked(true);
    }

    // 平滑滚动动画期间 scrollTop 会滞后于 scroll 事件，滚轮/触屏时补一次延时复查
    let settleTimer = null;
    function scheduleSettle() {
        if (!global.setTimeout) return;
        if (settleTimer) global.clearTimeout(settleTimer);
        settleTimer = global.setTimeout(onScroll, 120);
    }

    M4E.termsGate = {
        // 绑定三个元素并复位为「锁定」；不依赖真实滚动事件，测试桩里也能安全调用
        install() {
            bodyEl = el('termsBody');
            agreeBtn = el('agreeTerms');
            confirmBtn = el('confirmNotice');
            setUnlocked(false);
            if (bodyEl && bodyEl.addEventListener) {
                bodyEl.addEventListener('scroll', onScroll);
                // 滚轮/触控板直接落在正文上时兜底复查
                bodyEl.addEventListener('wheel', scheduleSettle);
                bodyEl.addEventListener('touchmove', scheduleSettle);
            }
            // 首屏若内容不足一屏（无滚动条），延后按真实布局再判一次
            scheduleSettle();
        },
        // 每次重新弹出条款时调用：回到顶部并重新锁定
        reset() {
            if (!bodyEl) return;
            if (typeof bodyEl.scrollTop === 'number') bodyEl.scrollTop = 0;
            if (bodyEl.scrollTo) bodyEl.scrollTo({ top: 0 });
            setUnlocked(false);
        },
        // 供自测强制解锁（真实页面靠滚动触发）
        unlock() {
            setUnlocked(true);
        }
    };
})(window);
