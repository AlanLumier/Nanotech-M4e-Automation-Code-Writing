/* 轻提示：同一条消息只保留一条，避免连续操作时堆叠 */
(function (global) {
    'use strict';
    const M4E = global.M4E = global.M4E || {};
    const { $ } = M4E.util;

    const ICONS = {
        success: 'i-check',
        error: 'i-x',
        warning: 'i-alert',
        info: 'i-info'
    };

    function remove(toast) {
        if (toast.dataset.leaving === 'true') return;
        toast.dataset.leaving = 'true';
        clearTimeout(toast.timer);
        toast.classList.add('exiting');
        setTimeout(() => toast.remove(), 220);
    }

    function show(message, type = 'info', duration = 5000) {
        const container = $('toastContainer');
        if (!container) return;

        Array.from(container.querySelectorAll('.toast')).forEach((existing) => {
            const content = existing.querySelector('.toast-content');
            if (content && content.textContent === message) remove(existing);
        });

        const toast = document.createElement('div');
        toast.className = 'toast toast-' + type;
        toast.setAttribute('role', 'status');

        const icon = document.createElement('span');
        icon.className = 'toast-icon';
        icon.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#' + (ICONS[type] || 'i-info') + '"></use></svg>';

        const content = document.createElement('p');
        content.className = 'toast-content';
        content.textContent = message;

        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'toast-close';
        close.setAttribute('aria-label', '关闭提示');
        close.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-x"></use></svg>';
        close.addEventListener('click', () => remove(toast));

        const progress = document.createElement('span');
        progress.className = 'toast-progress';

        toast.append(icon, content, close, progress);
        container.appendChild(toast);

        requestAnimationFrame(() => {
            progress.style.transitionDuration = duration + 'ms';
            progress.style.width = '0%';
        });

        toast.timer = setTimeout(() => remove(toast), duration);
    }

    M4E.toast = { show, remove };
})(window);
