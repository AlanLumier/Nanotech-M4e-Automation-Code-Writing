/* 场地渲染：网格交点、坐标标签、路径线段与机器人位置 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};
    const { $ } = M4E.util;

    const CELL_SIZE = 52;

    let gridEl = null;
    let robotEl = null;
    let intersections = [];
    let pickHandler = null;

    function find(row, col) {
        return intersections.find((item) => item.row === row && item.col === col) || null;
    }

    function render(rows, cols, onPick) {
        pickHandler = onPick;
        gridEl = $('grid');
        gridEl.innerHTML = '';
        gridEl.style.setProperty('--cell', CELL_SIZE + 'px');
        gridEl.style.width = cols * CELL_SIZE + 'px';
        gridEl.style.height = rows * CELL_SIZE + 'px';

        intersections = [];
        for (let r = 0; r <= rows; r++) {
            for (let c = 0; c <= cols; c++) {
                const label = document.createElement('span');
                label.className = 'coordinate-label';
                label.textContent = r + ',' + c;
                label.style.left = (c * CELL_SIZE + 7) + 'px';
                label.style.top = (r * CELL_SIZE - 15) + 'px';
                gridEl.appendChild(label);

                const dot = document.createElement('div');
                dot.className = 'intersection';
                dot.style.left = (c * CELL_SIZE) + 'px';
                dot.style.top = (r * CELL_SIZE) + 'px';
                dot.dataset.row = r;
                dot.dataset.col = c;
                dot.addEventListener('click', () => {
                    if (pickHandler) pickHandler(r, c);
                });
                gridEl.appendChild(dot);
                intersections.push({ el: dot, row: r, col: c });
            }
        }

        robotEl = document.createElement('div');
        robotEl.className = 'robot';
        robotEl.innerHTML = '<svg class="robot-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6 19.4 20.4 12 16.2 4.6 20.4z"/></svg>';
        robotEl.style.display = 'none';
        gridEl.appendChild(robotEl);
    }

    function clearMarks() {
        intersections.forEach((item) => {
            item.el.classList.remove('start', 'end', 'waypoint');
            item.el.querySelectorAll('.waypoint-number').forEach((node) => node.remove());
        });
    }

    function markStart(row, col) {
        const item = find(row, col);
        if (item) item.el.classList.add('start');
    }

    function markEnd(row, col) {
        const item = find(row, col);
        if (item) item.el.classList.add('end');
    }

    function markWaypoint(row, col, order) {
        const item = find(row, col);
        if (!item) return;
        item.el.classList.add('waypoint');
        const badge = document.createElement('span');
        badge.className = 'waypoint-number';
        badge.textContent = order;
        item.el.appendChild(badge);
    }

    function unmarkWaypoint(row, col) {
        const item = find(row, col);
        if (!item) return;
        item.el.classList.remove('waypoint');
        item.el.querySelectorAll('.waypoint-number').forEach((node) => node.remove());
    }

    function renumberWaypoints(waypoints) {
        waypoints.forEach((point, index) => {
            const item = find(point[0], point[1]);
            if (!item) return;
            item.el.querySelectorAll('.waypoint-number').forEach((node) => node.remove());
            const badge = document.createElement('span');
            badge.className = 'waypoint-number';
            badge.textContent = index + 1;
            item.el.appendChild(badge);
        });
    }

    function clearPath() {
        if (!gridEl) return;
        gridEl.querySelectorAll('.path-segment').forEach((segment) => segment.remove());
    }

    function drawPath(path) {
        clearPath();
        if (!path || path.length < 2) return;
        for (let i = 1; i < path.length; i++) {
            const [pr, pc] = path[i - 1];
            const [cr, cc] = path[i];
            const segment = document.createElement('div');
            segment.className = 'path-segment';
            if (pr === cr) {
                segment.style.width = Math.abs(cc - pc) * CELL_SIZE + 'px';
                segment.style.height = '5px';
                segment.style.left = Math.min(pc, cc) * CELL_SIZE + 'px';
                segment.style.top = pr * CELL_SIZE + 'px';
                segment.style.transform = 'translateY(-2.5px)';
            } else {
                segment.style.width = '5px';
                segment.style.height = Math.abs(cr - pr) * CELL_SIZE + 'px';
                segment.style.left = pc * CELL_SIZE + 'px';
                segment.style.top = Math.min(pr, cr) * CELL_SIZE + 'px';
                segment.style.transform = 'translateX(-2.5px)';
            }
            gridEl.appendChild(segment);
        }
    }

    function angleOf(p1, p2) {
        const [r1, c1] = p1;
        const [r2, c2] = p2;
        if (r2 < r1) return 0;
        if (c2 > c1) return 90;
        if (r2 > r1) return 180;
        return 270;
    }

    function updateRobot(path, index, progress) {
        if (!robotEl) return;
        if (!path || !path.length) {
            robotEl.style.display = 'none';
            return;
        }
        let x;
        let y;
        if (index >= path.length - 1) {
            const [r, c] = path[path.length - 1];
            x = c * CELL_SIZE;
            y = r * CELL_SIZE;
        } else {
            const p1 = path[index];
            const p2 = path[index + 1];
            x = (p1[1] * (1 - progress) + p2[1] * progress) * CELL_SIZE;
            y = (p1[0] * (1 - progress) + p2[0] * progress) * CELL_SIZE;
        }
        robotEl.style.left = (x - 18) + 'px';
        robotEl.style.top = (y - 22) + 'px';
        robotEl.style.transform = index < path.length - 1
            ? 'rotate(' + angleOf(path[index], path[index + 1]) + 'deg)'
            : 'rotate(0deg)';
        robotEl.style.display = 'block';
    }

    function setRobotVisible(visible) {
        if (!robotEl) return;
        robotEl.style.display = visible ? 'block' : 'none';
    }

    M4E.grid = {
        CELL_SIZE,
        render,
        clearMarks,
        markStart,
        markEnd,
        markWaypoint,
        unmarkWaypoint,
        renumberWaypoints,
        clearPath,
        drawPath,
        updateRobot,
        setRobotVisible
    };
})(window);
