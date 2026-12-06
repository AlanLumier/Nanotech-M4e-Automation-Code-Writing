/* 方案与文档页：导出最近方案、导入方案排队、恢复默认参数、重开新手引导 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};
    const { $ } = M4E.util;

    function coord(point) {
        return Array.isArray(point) ? `(${point[0]}, ${point[1]})` : '未选';
    }

    function refreshPlanStatus() {
        const el = $('planStatus');
        if (!el) return;
        const latest = M4E.exporter.readLatest();
        if (!latest || !latest.points) {
            el.textContent = '还没有可用的方案，先在编辑器里规划一次路线。';
            return;
        }
        const field = latest.field || {};
        const points = latest.points;
        const waypoints = Array.isArray(points.waypoints) ? points.waypoints.length : 0;
        el.textContent = `最近方案：场地 ${field.rows}×${field.cols}，起点 ${coord(points.start)}，终点 ${coord(points.end)}，途经点 ${waypoints} 个。`;
    }

    function refreshOnboarding() {
        const el = $('onboardingStatus');
        if (!el) return;
        el.textContent = M4E.onboarding.hasSeen() ? '已完成' : '未完成';
    }

    function handleFile(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const plan = M4E.exporter.parsePlan(String(reader.result));
                if (M4E.exporter.queueImport(plan)) {
                    M4E.toast.show('方案已排队，回到编辑器后会自动载入', 'success');
                } else {
                    M4E.toast.show('无法写入本地存储，导入失败', 'error');
                }
            } catch (err) {
                M4E.toast.show('导入失败：' + err.message, 'error');
            }
        };
        reader.onerror = () => M4E.toast.show('读取文件失败', 'error');
        reader.readAsText(file);
    }

    const ACTIONS = {
        'save-plan': () => {
            const latest = M4E.exporter.readLatest();
            if (!latest) {
                M4E.toast.show('还没有方案，先在编辑器里规划一次路线', 'warning');
                return;
            }
            try {
                const plan = M4E.exporter.buildPlan(latest);
                M4E.exporter.download('m4e-plan.json', JSON.stringify(plan, null, 2), 'application/json;charset=utf-8');
                M4E.toast.show('方案已保存为 m4e-plan.json', 'success');
            } catch (err) {
                console.error('保存方案失败:', err);
                M4E.toast.show('保存方案失败', 'error');
            }
        },
        'import-plan': () => {
            const input = $('planFile');
            input.value = '';
            input.click();
        },
        'reset-settings': () => {
            M4E.settings.reset();
            M4E.toast.show('参数已恢复默认', 'info');
        },
        'restart-onboarding': () => {
            M4E.onboarding.resetSeen();
            M4E.onboarding.markResetPending();
            refreshOnboarding();
            M4E.toast.show('已重置，请刷新编辑器页面（F5），刷新后会重新询问是否进入引导', 'success', 5200);
        },
        'start-guide-now': () => {
            M4E.onboarding.resetSeen();
            M4E.onboarding.markForceStart();
            if (global.location) {
                global.location.href = 'index.html';
            } else {
                M4E.toast.show('请回到编辑器页面继续', 'info');
            }
        },
        'toggle-theme': (event) => M4E.theme.toggle({ x: event.clientX, y: event.clientY }),
        'open-notice': () => {
            try {
                global.localStorage.setItem('m4e.notice.open.v1', '1');
            } catch (err) {
                // 存储不可用时跳过去也让编辑器走默认逻辑
            }
            if (global.location) global.location.href = 'index.html';
        }
    };

    function bind() {
        document.addEventListener('click', (event) => {
            const trigger = event.target.closest('[data-action]');
            if (!trigger || trigger.disabled) return;
            const handler = ACTIONS[trigger.dataset.action];
            if (handler) handler(event);
        });

        const input = $('planFile');
        if (input) {
            input.addEventListener('change', (event) => {
                handleFile(event.target.files && event.target.files[0]);
            });
        }
    }

    const TIP_KEY = 'm4e.moreTip.v1';

    function showArrivalTip() {
        try {
            if (global.localStorage.getItem(TIP_KEY) === '1') return;
            global.localStorage.setItem(TIP_KEY, '1');
        } catch (err) {
            return;
        }
        M4E.toast.show('方案与文档：保存 / 导入方案，导入的方案会在编辑器下次打开时自动载入', 'info', 4200);
    }

    function init() {
        M4E.theme.init();
        bind();
        refreshPlanStatus();
        refreshOnboarding();
        showArrivalTip();
    }

    M4E.more = { init, refreshPlanStatus, refreshOnboarding };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
