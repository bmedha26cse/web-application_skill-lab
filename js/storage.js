/* ==========================================================================
   Smart To-Do Prioritizer — Local Storage Persistence Module
   ========================================================================== */

window.STP = window.STP || {};

(function (ns) {
  'use strict';

  const STORAGE_KEY = 'smartTodoPrioritizer.v1';
  const VALID_CATEGORIES = new Set(['do-first', 'schedule', 'delegate', 'eliminate']);
  const VALID_PRIORITIES = new Set(['high', 'medium', 'low']);

  function isAvailable() {
    try {
      const testKey = '__stp_storage_test__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      return true;
    } catch (err) {
      return false;
    }
  }

  function sanitizeTask(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 200) : '';
    if (!title) return null;

    const category = VALID_CATEGORIES.has(raw.category) ? raw.category : 'schedule';
    const priority = VALID_PRIORITIES.has(raw.priority) ? raw.priority : 'medium';

    let dueDate = null;
    if (typeof raw.dueDate === 'string' && raw.dueDate.trim()) {
      const parsed = new Date(raw.dueDate);
      if (!Number.isNaN(parsed.getTime())) {
        dueDate = raw.dueDate;
      }
    }

    const id =
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : 'task_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9);

    return {
      id,
      title,
      notes: typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 300) : '',
      category,
      priority,
      completed: Boolean(raw.completed),
      dueDate,
      classificationSource:
        raw.classificationSource === 'manual' || raw.classificationSource === 'confirmed'
          ? raw.classificationSource
          : 'auto',
      classificationReason:
        typeof raw.classificationReason === 'string' ? raw.classificationReason.slice(0, 240) : '',
      createdAt:
        typeof raw.createdAt === 'string' && !Number.isNaN(new Date(raw.createdAt).getTime())
          ? raw.createdAt
          : new Date().toISOString(),
      completedAt:
        raw.completed && typeof raw.completedAt === 'string' && !Number.isNaN(new Date(raw.completedAt).getTime())
          ? raw.completedAt
          : null,
    };
  }

  function loadTasks() {
    if (!isAvailable()) {
      return { tasks: [], error: 'Local Storage is unavailable in this browser session.' };
    }

    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { tasks: [], error: null };

      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return { tasks: [], error: 'Saved task data had an unexpected format and was reset.' };
      }

      const tasks = parsed.map(sanitizeTask).filter(Boolean);
      return { tasks, error: null };
    } catch (err) {
      return { tasks: [], error: 'Could not read saved tasks from Local Storage.' };
    }
  }

  function saveTasks(tasks) {
    if (!isAvailable()) {
      return { ok: false, error: 'Local Storage is unavailable.' };
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
      return { ok: true, error: null };
    } catch (err) {
      return { ok: false, error: 'Storage limit reached. Try clearing completed tasks.' };
    }
  }

  function clearTasks() {
    if (!isAvailable()) return;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (err) {
      // Ignore storage removal errors
    }
  }

  ns.storage = {
    STORAGE_KEY,
    isAvailable,
    loadTasks,
    saveTasks,
    clearTasks,
    sanitizeTask,
  };
})(window.STP);
