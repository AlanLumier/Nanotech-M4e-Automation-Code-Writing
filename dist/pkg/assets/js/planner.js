/* 路径规划与统计：曼哈顿拼接、转弯计数、耗时估算（数值与原实现一致） */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};
    const { directionOf, preTime, turnTime } = M4E.util;

    function manhattan(p1, p2) {
        let [r, c] = p1;
        const [er, ec] = p2;
        const path = [[r, c]];
        while (r !== er) { r += r < er ? 1 : -1; path.push([r, c]); }
        while (c !== ec) { c += c < ec ? 1 : -1; path.push([r, c]); }
        return path;
    }

    // 依次拼接 起点 → 途经点 → 终点 的全程路径
    function route(points) {
        if (!points || points.length < 2) return null;
        let full = [];
        for (let i = 0; i < points.length - 1; i++) {
            const seg = manhattan(points[i], points[i + 1]);
            if (!seg.length) return null;
            full = i === 0 ? seg : full.concat(seg.slice(1));
        }
        return full;
    }

    function segmentMs(diff, speed) {
        const pre = preTime(speed);
        const turn = turnTime(speed);
        if (diff === 0) return pre + 300;
        if (diff === 1 || diff === 3) return pre + turn;
        return turn * 2;
    }

    function scan(path, initDir, speed) {
        let curDir = initDir;
        let turns = 0;
        let totalMs = 0;
        for (let i = 1; i < path.length; i++) {
            const [pr, pc] = path[i - 1];
            const [cr, cc] = path[i];
            const target = directionOf(cr - pr, cc - pc);
            const diff = (target - curDir + 4) % 4;
            if (diff !== 0) turns++;
            totalMs += segmentMs(diff, speed);
            curDir = target;
        }
        return { turns, totalMs };
    }

    function countTurns(path, initDir) {
        return scan(path, initDir, 60).turns;
    }

    function estimate(path, speed, initDir) {
        const total = scan(path, initDir, speed).totalMs + 550 + 1500 + 200;
        return (((total / 1000) * 2) - 5).toFixed(2);
    }

    // 每一段运动的耗时（用于进度与剩余时间）
    function segmentDurations(path, speed, initDir) {
        let curDir = initDir;
        const list = [];
        for (let i = 1; i < path.length; i++) {
            const [pr, pc] = path[i - 1];
            const [cr, cc] = path[i];
            const target = directionOf(cr - pr, cc - pc);
            const diff = (target - curDir + 4) % 4;
            list.push(segmentMs(diff, speed));
            curDir = target;
        }
        return list;
    }

    M4E.planner = { manhattan, route, countTurns, estimate, segmentDurations };
})(window);
