/* ==========================================================================
   Smart To-Do Prioritizer — UI Rendering & Feedback Helpers
   ========================================================================== */

window.STP = window.STP || {};

(function (ns) {
  'use strict';

  const QUADRANT_META = {
    'do-first': {
      label: 'Do First',
      shortLabel: 'Do First (Q1)',
      emptyTitle: 'No urgent & important tasks',
      emptyHint: 'Great news — nothing critical demands attention right now.',
    },
    schedule: {
      label: 'Schedule',
      shortLabel: 'Schedule (Q2)',
      emptyTitle: 'Nothing scheduled yet',
      emptyHint: 'Add upcoming exams, essays, or goals to stay ahead.',
    },
    delegate: {
      label: 'Delegate',
      shortLabel: 'Delegate (Q3)',
      emptyTitle: 'No tasks to delegate',
      emptyHint: 'Routine errands or quick favors with deadlines appear here.',
    },
    eliminate: {
      label: 'Eliminate',
      shortLabel: 'Eliminate (Q4)',
      emptyTitle: 'No distractions listed',
      emptyHint: 'Low-impact busywork or leisure tasks are safely parked here.',
    },
  };

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDueDate(isoString, completed) {
    if (!isoString) return null;
    const due = new Date(isoString);
    if (Number.isNaN(due.getTime())) return null;

    const now = new Date();
    const hoursDiff = (due.getTime() - now.getTime()) / (1000 * 60 * 60);

    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfDue = new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime();
    const dayDiff = Math.round((startOfDue - startOfToday) / (1000 * 60 * 60 * 24));

    const timeStr = due.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    let datePart;

    if (dayDiff === 0) {
      datePart = 'Today';
    } else if (dayDiff === 1) {
      datePart = 'Tomorrow';
    } else if (dayDiff === -1) {
      datePart = 'Yesterday';
    } else if (due.getFullYear() === now.getFullYear()) {
      datePart = due.toLocaleDateString([], { month: 'short', day: 'numeric' });
    } else {
      datePart = due.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
    }

    let stateClass = '';
    let prefix = '';
    if (!completed) {
      if (hoursDiff < 0) {
        stateClass = 'is-overdue';
        prefix = 'Overdue · ';
      } else if (hoursDiff <= 24) {
        stateClass = 'is-soon';
      }
    }

    return {
      text: prefix + datePart + ' · ' + timeStr,
      stateClass,
    };
  }

  function buildTaskCardHtml(task) {
    const safeId = escapeHtml(task.id);
    const safeTitle = escapeHtml(task.title);
    const safeNotes = escapeHtml(task.notes);
    const dueInfo = formatDueDate(task.dueDate, task.completed);

    const prioLabel =
      task.priority === 'high' ? 'High' : task.priority === 'low' ? 'Low' : 'Medium';
    const prioClass =
      task.priority === 'high' ? 'prio-high' : task.priority === 'low' ? 'prio-low' : 'prio-medium';

    const sourceBadge = (() => {
      if (task.classificationSource === 'confirmed') {
        const titleAttr = escapeHtml(task.classificationReason || 'Confirmed by you');
        return (
          '<span class="meta-badge badge-confirmed" title="' + titleAttr + '">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<polyline points="20 6 9 17 4 12"></polyline>' +
          '</svg>' +
          'Confirmed</span>'
        );
      }
      if (task.classificationSource === 'auto' && task.classificationReason) {
        const titleAttr = escapeHtml(task.classificationReason);
        return (
          '<span class="meta-badge badge-reason" title="' + titleAttr + '">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M12 3l1.9 5.8L20 10.7l-5.8 1.9L12 18.4l-1.9-5.8L4 10.7l6.1-1.9L12 3z"></path>' +
          '</svg>' +
          'Smart</span>'
        );
      }
      return '';
    })();

    const dueBadge = dueInfo
      ? '<span class="meta-badge badge-due ' + dueInfo.stateClass + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15 15"></polyline>' +
        '</svg>' +
        escapeHtml(dueInfo.text) +
        '</span>'
      : '';

    const notesHtml = safeNotes ? '<p class="task-notes">' + safeNotes + '</p>' : '';

    return (
      '<li class="task-card ' + (task.completed ? 'is-completed' : '') + '" ' +
      'data-task-id="' + safeId + '" draggable="true">' +
        '<div class="task-top-row">' +
          '<span class="drag-handle" title="Drag to move quadrant" aria-hidden="true">' +
            '<svg viewBox="0 0 24 24" fill="currentColor">' +
              '<circle cx="9" cy="6" r="1.6"></circle><circle cx="15" cy="6" r="1.6"></circle>' +
              '<circle cx="9" cy="12" r="1.6"></circle><circle cx="15" cy="12" r="1.6"></circle>' +
              '<circle cx="9" cy="18" r="1.6"></circle><circle cx="15" cy="18" r="1.6"></circle>' +
            '</svg>' +
          '</span>' +
          '<label class="task-checkbox-wrap" aria-label="Mark ' + safeTitle + ' as ' + (task.completed ? 'pending' : 'completed') + '">' +
            '<input type="checkbox" class="task-checkbox-input" data-action="toggle" data-task-id="' + safeId + '"' + (task.completed ? ' checked' : '') + ' />' +
            '<span class="task-checkbox-box">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' +
                '<polyline points="20 6 9 17 4 12"></polyline>' +
              '</svg>' +
            '</span>' +
          '</label>' +
          '<div class="task-content">' +
            '<p class="task-title">' + safeTitle + '</p>' +
            notesHtml +
          '</div>' +
        '</div>' +

        '<div class="task-meta-row">' +
          '<span class="meta-badge ' + prioClass + '">' + prioLabel + ' Priority</span>' +
          dueBadge +
          sourceBadge +
        '</div>' +

        '<div class="task-actions-row">' +
          '<select class="task-move-select" data-action="move" data-task-id="' + safeId + '" aria-label="Change category for ' + safeTitle + '">' +
            '<option value="do-first"' + (task.category === 'do-first' ? ' selected' : '') + '>Do First (Q1)</option>' +
            '<option value="schedule"' + (task.category === 'schedule' ? ' selected' : '') + '>Schedule (Q2)</option>' +
            '<option value="delegate"' + (task.category === 'delegate' ? ' selected' : '') + '>Delegate (Q3)</option>' +
            '<option value="eliminate"' + (task.category === 'eliminate' ? ' selected' : '') + '>Eliminate (Q4)</option>' +
          '</select>' +
          '<div class="task-icon-buttons">' +
            '<button type="button" class="icon-action-btn" data-action="edit" data-task-id="' + safeId + '" title="Edit task" aria-label="Edit ' + safeTitle + '">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
                '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>' +
                '<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>' +
              '</svg>' +
            '</button>' +
            '<button type="button" class="icon-action-btn btn-delete" data-action="delete" data-task-id="' + safeId + '" title="Delete task" aria-label="Delete ' + safeTitle + '">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
                '<polyline points="3 6 5 6 21 6"></polyline>' +
                '<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>' +
                '<path d="M10 11v6"></path><path d="M14 11v6"></path>' +
              '</svg>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</li>'
    );
  }

  function buildEmptyQuadrantHtml(quadrant, isFiltered) {
    const meta = QUADRANT_META[quadrant];
    if (isFiltered) {
      return (
        '<li class="empty-quadrant">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>' +
          '</svg>' +
          '<p>No matching tasks</p>' +
          '<span>Try clearing your search or status filter.</span>' +
        '</li>'
      );
    }
    return (
      '<li class="empty-quadrant">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<rect x="3" y="3" width="18" height="18" rx="4"></rect>' +
          '<line x1="9" y1="12" x2="15" y2="12"></line>' +
        '</svg>' +
        '<p>' + escapeHtml(meta.emptyTitle) + '</p>' +
        '<span>' + escapeHtml(meta.emptyHint) + '</span>' +
      '</li>'
    );
  }

  function getProgressMessage(total, completed, pct) {
    if (total === 0) return 'Add your tasks to start planning your day';
    if (completed === total) return 'All ' + total + ' task' + (total === 1 ? '' : 's') + ' finished today!';
    if (completed === 0) return '0 of ' + total + ' done — pick one Do First task to begin';
    if (pct < 40) return completed + ' of ' + total + ' done (' + pct + '%) — solid start, keep going!';
    if (pct < 80) return completed + ' of ' + total + ' done (' + pct + '%) — great momentum!';
    return completed + ' of ' + total + ' done (' + pct + '%) — almost across the finish line!';
  }

  function triggerConfetti(layerEl) {
    if (!layerEl) return;
    layerEl.innerHTML = '';
    const colors = ['#fde047', '#ffffff', '#67e8f9', '#fda4af', '#c4b5fd', '#86efac'];
    const count = 20;
    for (let i = 0; i < count; i++) {
      const piece = document.createElement('span');
      piece.className = 'confetti-piece';
      piece.style.left = Math.round(Math.random() * 94 + 3) + '%';
      piece.style.bottom = Math.round(Math.random() * 24) + '%';
      piece.style.backgroundColor = colors[i % colors.length];
      piece.style.animationDelay = (Math.random() * 0.45).toFixed(2) + 's';
      layerEl.appendChild(piece);
    }
  }

  function showToast(message, options) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const opts = options || {};
    const toast = document.createElement('div');
    toast.className = 'toast toast-' + (opts.type || 'info');

    const textSpan = document.createElement('span');
    textSpan.textContent = message;
    toast.appendChild(textSpan);

    let timerId = null;

    function dismiss() {
      if (!toast.parentNode) return;
      clearTimeout(timerId);
      toast.classList.add('is-leaving');
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 190);
    }

    if (opts.actionLabel && typeof opts.onAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-undo-btn';
      btn.textContent = opts.actionLabel;
      btn.addEventListener('click', () => {
        opts.onAction();
        dismiss();
      });
      toast.appendChild(btn);
    }

    container.appendChild(toast);
    timerId = setTimeout(dismiss, opts.duration || 4200);
  }

  ns.ui = {
    QUADRANT_META,
    escapeHtml,
    formatDueDate,
    buildTaskCardHtml,
    buildEmptyQuadrantHtml,
    getProgressMessage,
    triggerConfetti,
    showToast,
  };
})(window.STP);
