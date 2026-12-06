/* 输出相关：复制、下载 .c、方案 JSON 的生成与校验 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};

    const PLAN_APP = 'nanotech-m4e-code-writer';
    const PLAN_VERSION = 1;

    function copyText(text, onDone, onFail) {
        if (global.navigator && global.navigator.clipboard && global.isSecureContext) {
            global.navigator.clipboard.writeText(text).then(onDone).catch(onFail);
            return;
        }
        // 本地 file:// 打开时 clipboard API 不可用，退回 execCommand
        try {
            const area = document.createElement('textarea');
            area.value = text;
            area.style.position = 'fixed';
            area.style.left = '-999999px';
            area.style.top = '-999999px';
            document.body.appendChild(area);
            area.focus();
            area.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(area);
            if (ok) onDone();
            else onFail(new Error('execCommand copy failed'));
        } catch (err) {
            onFail(err);
        }
    }

    function download(filename, content, mime) {
        const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function buildPlan(snapshot) {
        return {
            app: PLAN_APP,
            version: PLAN_VERSION,
            savedAt: new Date().toISOString(),
            field: snapshot.field,
            params: snapshot.params,
            points: snapshot.points,
            options: snapshot.options
        };
    }

    function isCoord(value) {
        return Array.isArray(value) && value.length === 2 &&
            Number.isInteger(value[0]) && Number.isInteger(value[1]);
    }

    function parsePlan(text) {
        const data = JSON.parse(text);
        if (!data || data.app !== PLAN_APP) throw new Error('不是本工具导出的方案文件');
        if (!data.points || !data.field) throw new Error('方案内容缺少场地或点位');
        const start = data.points.start;
        const end = data.points.end;
        const waypoints = Array.isArray(data.points.waypoints) ? data.points.waypoints : [];
        if (start != null && !isCoord(start)) throw new Error('起点坐标无效');
        if (end != null && !isCoord(end)) throw new Error('终点坐标无效');
        if (waypoints.some((point) => !isCoord(point))) throw new Error('途经点坐标无效');
        return data;
    }

    // 跨页面方案流转：
    // 编辑器每次规划后把快照写入 LATEST；方案页读取它导出，导入时写入 PENDING，编辑器下次打开自动消费
    const LATEST_KEY = 'm4e.plan.latest';
    const PENDING_KEY = 'm4e.plan.pending';

    function saveLatest(snapshot) {
        try {
            localStorage.setItem(LATEST_KEY, JSON.stringify(snapshot));
        } catch (err) {
            // 存储不可用时忽略
        }
    }

    function readLatest() {
        try {
            const raw = localStorage.getItem(LATEST_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (err) {
            return null;
        }
    }

    function queueImport(plan) {
        try {
            localStorage.setItem(PENDING_KEY, JSON.stringify(plan));
            return true;
        } catch (err) {
            return false;
        }
    }

    function takePending() {
        try {
            const raw = localStorage.getItem(PENDING_KEY);
            if (!raw) return null;
            localStorage.removeItem(PENDING_KEY);
            return JSON.parse(raw);
        } catch (err) {
            return null;
        }
    }

    M4E.exporter = {
        copyText, download, buildPlan, parsePlan,
        saveLatest, readLatest, queueImport, takePending,
        PLAN_APP, PLAN_VERSION, LATEST_KEY, PENDING_KEY
    };
})(window);
