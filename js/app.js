/* ==========================================================================
   Smart To-Do Prioritizer — Application Controller
   ========================================================================== */

(function (ns) {
  'use strict';

  const { storage, classifier, ui } = ns;
  const QUADRANTS = ['do-first', 'schedule', 'delegate', 'eliminate'];
  const RING_CIRCUMFERENCE = 2 * Math.PI * 19; // ~119.38

  const state = {
    tasks: [],
    filterStatus: 'all', // 'all' | 'pending' | 'completed'
    filterPriority: 'all', // 'all' | 'high' | 'medium' | 'low'
    searchQuery: '',
    sortBy: 'smart', // 'smart' | 'due' | 'priority' | 'newest'
    inputMode: 'single', // 'single' | 'bulk'
    confirmQueue: [],
    currentConfirmChoice: { urgent: null, important: null },
    wasAllCompleted: false,
    draggedTaskId: null,
  };

  // Cached DOM references
  const dom = {};

  function cacheDom() {
    dom.liveDate = document.getElementById('live-date');
    dom.liveTime = document.getElementById('live-time');
    dom.btnLoadSamples = document.getElementById('btn-load-samples');
    dom.btnClearAll = document.getElementById('btn-clear-all');

    dom.statTotal = document.getElementById('stat-total');
    dom.statCompleted = document.getElementById('stat-completed');
    dom.statPending = document.getElementById('stat-pending');
    dom.statPercentage = document.getElementById('stat-percentage');
    dom.progressRingFill = document.getElementById('progress-ring-fill');
    dom.progressRingWrap = document.querySelector('.progress-ring-wrap');
    dom.progressDot = document.getElementById('progress-dot');
    dom.dailyProgressMessage = document.getElementById('daily-progress-message');
    dom.dailyProgressFill = document.getElementById('daily-progress-fill');
    dom.dailyProgressRole = document.getElementById('daily-progress-bar-role');

    dom.celebrationBanner = document.getElementById('celebration-banner');
    dom.celebrationSubtext = document.getElementById('celebration-subtext');
    dom.confettiLayer = document.getElementById('confetti-layer');
    dom.btnAddMoreFocus = document.getElementById('btn-add-more-focus');

    dom.tabSingle = document.getElementById('tab-single');
    dom.tabBulk = document.getElementById('tab-bulk');
    dom.singleForm = document.getElementById('single-task-form');
    dom.bulkForm = document.getElementById('bulk-task-form');

    dom.taskTitleInput = document.getElementById('task-title-input');
    dom.taskDueInput = document.getElementById('task-due-input');
    dom.taskPriorityInput = document.getElementById('task-priority-input');
    dom.taskCategoryInput = document.getElementById('task-category-input');
    dom.taskNotesInput = document.getElementById('task-notes-input');
    dom.singleFormError = document.getElementById('single-form-error');

    dom.bulkTaskInput = document.getElementById('bulk-task-input');
    dom.bulkDetectedCount = document.getElementById('bulk-detected-count');
    dom.btnInsertExampleList = document.getElementById('btn-insert-example-list');
    dom.bulkFormError = document.getElementById('bulk-form-error');

    dom.searchInput = document.getElementById('search-input');
    dom.btnClearSearch = document.getElementById('btn-clear-search');
    dom.statusPills = document.querySelectorAll('.status-pill');
    dom.pillCountAll = document.getElementById('pill-count-all');
    dom.pillCountPending = document.getElementById('pill-count-pending');
    dom.pillCountCompleted = document.getElementById('pill-count-completed');
    dom.priorityFilter = document.getElementById('priority-filter');
    dom.sortSelect = document.getElementById('sort-select');
    dom.filterNotice = document.getElementById('filter-notice');
    dom.filterNoticeText = document.getElementById('filter-notice-text');
    dom.btnResetFilters = document.getElementById('btn-reset-filters');

    dom.quadrantEls = document.querySelectorAll('.quadrant');
    dom.lists = {
      'do-first': document.getElementById('list-do-first'),
      schedule: document.getElementById('list-schedule'),
      delegate: document.getElementById('list-delegate'),
      eliminate: document.getElementById('list-eliminate'),
    };
    dom.counts = {
      'do-first': document.getElementById('count-do-first'),
      schedule: document.getElementById('count-schedule'),
      delegate: document.getElementById('count-delegate'),
      eliminate: document.getElementById('count-eliminate'),
    };

    // Confirmation Modal
    dom.confirmModal = document.getElementById('confirm-classify-modal');
    dom.classifyQueueBadge = document.getElementById('classify-queue-badge');
    dom.classifyTaskTitle = document.getElementById('classify-task-title');
    dom.classifyDetectedMeta = document.getElementById('classify-detected-meta');
    dom.classifyExplanation = document.getElementById('classify-explanation');
    dom.choiceUrgentYes = document.getElementById('choice-urgent-yes');
    dom.choiceUrgentNo = document.getElementById('choice-urgent-no');
    dom.choiceImportantYes = document.getElementById('choice-important-yes');
    dom.choiceImportantNo = document.getElementById('choice-important-no');
    dom.classifyResultPill = document.getElementById('classify-result-pill');
    dom.classifyResultName = document.getElementById('classify-result-name');
    dom.classifyPrioritySelect = document.getElementById('classify-priority-select');
    dom.btnClassifySkip = document.getElementById('btn-classify-skip');
    dom.btnClassifyAcceptAll = document.getElementById('btn-classify-accept-all');
    dom.btnClassifyConfirm = document.getElementById('btn-classify-confirm');

    // Edit Modal
    dom.editModal = document.getElementById('edit-task-modal');
    dom.editForm = document.getElementById('edit-task-form');
    dom.editTaskId = document.getElementById('edit-task-id');
    dom.editTaskTitle = document.getElementById('edit-task-title');
    dom.editTaskCategory = document.getElementById('edit-task-category');
    dom.editTaskPriority = document.getElementById('edit-task-priority');
    dom.editTaskDue = document.getElementById('edit-task-due');
    dom.editTaskStatus = document.getElementById('edit-task-status');
    dom.editTaskNotes = document.getElementById('edit-task-notes');
    dom.editClassificationInsight = document.getElementById('edit-classification-insight');
    dom.editClassificationReason = document.getElementById('edit-classification-reason');
    dom.editFormError = document.getElementById('edit-form-error');
    dom.btnReclassifyEdit = document.getElementById('btn-reclassify-edit');

    // Clear All Modal
    dom.clearAllModal = document.getElementById('clear-all-modal');
    dom.clearModalCopy = document.getElementById('clear-modal-copy');
    dom.btnConfirmClearAll = document.getElementById('btn-confirm-clear-all');
  }

  function generateId() {
    return 'task_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9);
  }

  function persist() {
    const res = storage.saveTasks(state.tasks);
    if (!res.ok && res.error) {
      ui.showToast(res.error, { type: 'warning' });
    }
  }

  // Live Date & Time
  function updateClock() {
    const now = new Date();
    dom.liveDate.textContent = now.toLocaleDateString([], {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    dom.liveTime.textContent = now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }

  // Filtering & Sorting
  function getFilteredTasks() {
    const q = state.searchQuery.trim().toLowerCase();

    const filtered = state.tasks.filter((task) => {
      if (state.filterStatus === 'pending' && task.completed) return false;
      if (state.filterStatus === 'completed' && !task.completed) return false;
      if (state.filterPriority !== 'all' && task.priority !== state.filterPriority) return false;

      if (q) {
        const haystack = (
          task.title + ' ' +
          task.notes + ' ' +
          task.priority + ' ' +
          (ui.QUADRANT_META[task.category] ? ui.QUADRANT_META[task.category].label : '')
        ).toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    const prioRank = { high: 0, medium: 1, low: 2 };

    return filtered.sort((a, b) => {
      // Completed tasks sink gently to the bottom inside each quadrant (unless viewing only completed)
      if (state.filterStatus !== 'completed' && a.completed !== b.completed) {
        return a.completed ? 1 : -1;
      }

      if (state.sortBy === 'priority') {
        const diff = prioRank[a.priority] - prioRank[b.priority];
        if (diff !== 0) return diff;
      } else if (state.sortBy === 'due') {
        const aTime = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
        const bTime = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
        if (aTime !== bTime) return aTime - bTime;
      } else if (state.sortBy === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }

      // Default 'smart': priority, then earliest due date, then newest
      const pDiff = prioRank[a.priority] - prioRank[b.priority];
      if (pDiff !== 0) return pDiff;

      const aDue = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
      const bDue = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
      if (aDue !== bDue) return aDue - bDue;

      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }

  function renderDashboard() {
    const total = state.tasks.length;
    const completed = state.tasks.filter((t) => t.completed).length;
    const pending = total - completed;
    const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
    const allComplete = total > 0 && pending === 0;

    dom.statTotal.textContent = String(total);
    dom.statCompleted.textContent = String(completed);
    dom.statPending.textContent = String(pending);
    dom.statPercentage.textContent = pct + '%';

    dom.pillCountAll.textContent = String(total);
    dom.pillCountPending.textContent = String(pending);
    dom.pillCountCompleted.textContent = String(completed);

    dom.btnClearAll.disabled = total === 0;

    const offset = RING_CIRCUMFERENCE - (pct / 100) * RING_CIRCUMFERENCE;
    dom.progressRingFill.style.strokeDashoffset = String(offset);
    dom.progressRingWrap.classList.toggle('is-complete', allComplete);
    dom.progressDot.classList.toggle('is-complete', allComplete);

    dom.dailyProgressFill.style.width = pct + '%';
    dom.dailyProgressFill.classList.toggle('is-complete', allComplete);
    dom.dailyProgressRole.setAttribute('aria-valuenow', String(pct));
    dom.dailyProgressMessage.textContent = ui.getProgressMessage(total, completed, pct);

    // Friendly celebration banner when all tasks are completed
    if (allComplete) {
      dom.celebrationSubtext.textContent =
        'You completed all ' + total + ' task' + (total === 1 ? '' : 's') +
        ' on your list. Take a well-deserved break or add tomorrow\'s priorities.';
      dom.celebrationBanner.classList.remove('hidden');
      if (!state.wasAllCompleted) {
        ui.triggerConfetti(dom.confettiLayer);
      }
    } else {
      dom.celebrationBanner.classList.add('hidden');
    }
    state.wasAllCompleted = allComplete;
  }

  function renderMatrix() {
    const filteredTasks = getFilteredTasks();
    const hasActiveFilter =
      state.filterStatus !== 'all' ||
      state.filterPriority !== 'all' ||
      state.searchQuery.trim().length > 0;

    if (hasActiveFilter) {
      const parts = [];
      if (state.filterStatus !== 'all') parts.push('status: ' + state.filterStatus);
      if (state.filterPriority !== 'all') parts.push('priority: ' + state.filterPriority);
      if (state.searchQuery.trim()) parts.push('search: "' + state.searchQuery.trim() + '"');
      dom.filterNoticeText.textContent =
        'Showing ' + filteredTasks.length + ' of ' + state.tasks.length +
        ' tasks (' + parts.join(', ') + ')';
      dom.filterNotice.classList.remove('hidden');
    } else {
      dom.filterNotice.classList.add('hidden');
    }

    for (const q of QUADRANTS) {
      const listEl = dom.lists[q];
      const countEl = dom.counts[q];
      const items = filteredTasks.filter((t) => t.category === q);
      const totalInQ = state.tasks.filter((t) => t.category === q).length;
      const pendingInQ = state.tasks.filter((t) => t.category === q && !t.completed).length;

      countEl.textContent = hasActiveFilter ? items.length + '/' + totalInQ : String(pendingInQ);
      countEl.title = pendingInQ + ' pending of ' + totalInQ + ' total in ' + ui.QUADRANT_META[q].label;

      if (items.length === 0) {
        listEl.innerHTML = ui.buildEmptyQuadrantHtml(q, hasActiveFilter && totalInQ > 0);
      } else {
        listEl.innerHTML = items.map(ui.buildTaskCardHtml).join('');
      }
    }
  }

  function renderAll() {
    renderDashboard();
    renderMatrix();
  }

  // Input Mode Tabs
  function setInputMode(mode) {
    state.inputMode = mode;
    const isSingle = mode === 'single';
    dom.tabSingle.classList.toggle('active', isSingle);
    dom.tabSingle.setAttribute('aria-selected', String(isSingle));
    dom.tabBulk.classList.toggle('active', !isSingle);
    dom.tabBulk.setAttribute('aria-selected', String(!isSingle));
    dom.singleForm.classList.toggle('hidden', !isSingle);
    dom.bulkForm.classList.toggle('hidden', isSingle);
    clearFormErrors();
  }

  function clearFormErrors() {
    dom.singleFormError.classList.add('hidden');
    dom.singleFormError.textContent = '';
    dom.bulkFormError.classList.add('hidden');
    dom.bulkFormError.textContent = '';
  }

  function showFormError(el, message) {
    el.textContent = message;
    el.classList.remove('hidden');
  }

  function createTaskRecord(data) {
    return {
      id: generateId(),
      title: data.title.trim(),
      notes: (data.notes || '').trim(),
      category: data.category,
      priority: data.priority,
      completed: Boolean(data.completed),
      dueDate: data.dueDate || null,
      classificationSource: data.classificationSource || 'auto',
      classificationReason: data.classificationReason || '',
      createdAt: new Date().toISOString(),
      completedAt: data.completed ? new Date().toISOString() : null,
    };
  }

  // Single Task Submission
  function handleSingleSubmit(event) {
    event.preventDefault();
    clearFormErrors();

    const title = dom.taskTitleInput.value.trim();
    const notes = dom.taskNotesInput.value.trim();
    const dueDate = dom.taskDueInput.value || null;
    const priorityOverride = dom.taskPriorityInput.value;
    const categoryOverride = dom.taskCategoryInput.value;

    if (!title) {
      showFormError(dom.singleFormError, 'Please enter a task description before adding.');
      dom.taskTitleInput.focus();
      return;
    }

    if (title.length < 2) {
      showFormError(dom.singleFormError, 'Please enter a slightly more descriptive task title.');
      dom.taskTitleInput.focus();
      return;
    }

    if (dueDate && Number.isNaN(new Date(dueDate).getTime())) {
      showFormError(dom.singleFormError, 'Please enter a valid due date and time.');
      dom.taskDueInput.focus();
      return;
    }

    const analysis = classifier.classifyTask({
      title,
      notes,
      dueDate,
      priorityOverride: priorityOverride === 'auto' ? null : priorityOverride,
      categoryOverride: categoryOverride === 'auto' ? null : categoryOverride,
    });

    // Reset form inputs cleanly
    dom.singleForm.reset();
    dom.taskTitleInput.focus();

    if (analysis.needsConfirmation) {
      state.confirmQueue = [
        {
          title,
          notes,
          completed: false,
          priorityOverride: priorityOverride === 'auto' ? null : priorityOverride,
          analysis,
        },
      ];
      openConfirmModal();
      return;
    }

    const newTask = createTaskRecord({
      title,
      notes,
      dueDate: analysis.dueDate,
      category: analysis.category,
      priority: analysis.priority,
      completed: false,
      classificationSource: analysis.source,
      classificationReason: analysis.reason,
    });

    state.tasks.unshift(newTask);
    persist();
    renderAll();

    ui.showToast('Added to ' + ui.QUADRANT_META[newTask.category].label, {
      type: 'success',
    });
  }

  // Bulk Paste Detection & Submission
  function updateBulkDetectedCount() {
    const parsed = classifier.parseBulkInput(dom.bulkTaskInput.value);
    const count = parsed.length;
    dom.bulkDetectedCount.textContent = count + ' task' + (count === 1 ? '' : 's') + ' detected';
  }

  function handleBulkSubmit(event) {
    event.preventDefault();
    clearFormErrors();

    const raw = dom.bulkTaskInput.value;
    const entries = classifier.parseBulkInput(raw);

    if (entries.length === 0) {
      showFormError(dom.bulkFormError, 'Paste at least one task (one per line) to organize.');
      dom.bulkTaskInput.focus();
      return;
    }

    const confidentTasks = [];
    const needsReview = [];

    for (const entry of entries) {
      const analysis = classifier.classifyTask({
        title: entry.title,
        notes: '',
        dueDate: null,
        priorityOverride: null,
        categoryOverride: null,
      });

      if (analysis.needsConfirmation) {
        needsReview.push({
          title: entry.title,
          notes: '',
          completed: entry.completed,
          priorityOverride: null,
          analysis,
        });
      } else {
        confidentTasks.push(
          createTaskRecord({
            title: entry.title,
            notes: '',
            dueDate: analysis.dueDate,
            category: analysis.category,
            priority: analysis.priority,
            completed: entry.completed,
            classificationSource: 'auto',
            classificationReason: analysis.reason,
          })
        );
      }
    }

    if (confidentTasks.length > 0) {
      state.tasks.unshift(...confidentTasks);
      persist();
      renderAll();
    }

    dom.bulkTaskInput.value = '';
    updateBulkDetectedCount();

    if (needsReview.length > 0) {
      state.confirmQueue = needsReview;
      if (confidentTasks.length > 0) {
        ui.showToast(
          confidentTasks.length + ' task' + (confidentTasks.length === 1 ? '' : 's') +
          ' organized. Please confirm ' + needsReview.length + ' unclear task' + (needsReview.length === 1 ? '' : 's') + '.',
          { type: 'info', duration: 4800 }
        );
      }
      openConfirmModal();
    } else {
      ui.showToast(
        'Added & prioritized ' + confidentTasks.length + ' task' + (confidentTasks.length === 1 ? '' : 's') + '!',
        { type: 'success' }
      );
    }
  }

  // =========================================================================
  // Classification Confirmation Modal
  // =========================================================================

  function openConfirmModal() {
    if (state.confirmQueue.length === 0) {
      closeModal('confirm-classify-modal');
      return;
    }

    const item = state.confirmQueue[0];
    const { analysis } = item;
    const totalRemaining = state.confirmQueue.length;

    dom.classifyQueueBadge.textContent =
      totalRemaining > 1
        ? 'Needs confirmation · 1 of ' + totalRemaining + ' remaining'
        : 'Needs your confirmation';

    dom.classifyTaskTitle.textContent = item.title;
    dom.classifyExplanation.textContent = analysis.confirmationReason;

    // Detected meta chips
    const chips = [];
    if (analysis.deadlineReason) {
      chips.push('<span class="meta-badge badge-due">' + ui.escapeHtml(analysis.deadlineReason) + '</span>');
    }
    if (analysis.urgencyConfidence === 'high') {
      chips.push(
        '<span class="meta-badge badge-reason">Urgency: ' +
        (analysis.urgent ? 'Urgent' : 'Not Urgent') + '</span>'
      );
    }
    if (analysis.importanceConfidence === 'high') {
      chips.push(
        '<span class="meta-badge badge-reason">Importance: ' +
        (analysis.important ? 'Important' : 'Low Impact') + '</span>'
      );
    }
    dom.classifyDetectedMeta.innerHTML = chips.join('');

    // Pre-fill ONLY confident axes so the user actively confirms any uncertain axis
    state.currentConfirmChoice = {
      urgent: analysis.urgencyConfidence === 'high' ? analysis.urgent : null,
      important: analysis.importanceConfidence === 'high' ? analysis.important : null,
    };

    dom.btnClassifyAcceptAll.classList.toggle('hidden', totalRemaining < 2);
    syncConfirmChoiceButtons(analysis);

    dom.confirmModal.classList.remove('hidden');
    // Focus first unanswered button for fast keyboard flow
    if (state.currentConfirmChoice.urgent === null) {
      dom.choiceUrgentYes.focus();
    } else if (state.currentConfirmChoice.important === null) {
      dom.choiceImportantYes.focus();
    } else {
      dom.btnClassifyConfirm.focus();
    }
  }

  function syncConfirmChoiceButtons(analysis) {
    const { urgent, important } = state.currentConfirmChoice;

    dom.choiceUrgentYes.classList.toggle('is-selected', urgent === true);
    dom.choiceUrgentNo.classList.toggle('is-selected', urgent === false);
    dom.choiceImportantYes.classList.toggle('is-selected', important === true);
    dom.choiceImportantNo.classList.toggle('is-selected', important === false);

    // Subtle dashed hint when an axis is unanswered but classifier had a weak lean
    dom.choiceUrgentYes.classList.toggle(
      'is-suggested',
      urgent === null && analysis.suggestedUrgent === true
    );
    dom.choiceUrgentNo.classList.toggle(
      'is-suggested',
      urgent === null && analysis.suggestedUrgent === false
    );
    dom.choiceImportantYes.classList.toggle(
      'is-suggested',
      important === null && analysis.suggestedImportant === true
    );
    dom.choiceImportantNo.classList.toggle(
      'is-suggested',
      important === null && analysis.suggestedImportant === false
    );

    const ready = urgent !== null && important !== null;
    dom.btnClassifyConfirm.disabled = !ready;

    dom.classifyResultPill.className = 'result-quadrant-pill';
    if (ready) {
      const cat = classifier.resolveQuadrant(urgent, important);
      dom.classifyResultPill.classList.add('q-' + cat);
      dom.classifyResultName.textContent = classifier.getQuadrantLabel(cat);

      const item = state.confirmQueue[0];
      const prio =
        item && item.priorityOverride
          ? item.priorityOverride
          : classifier.derivePriority(cat, analysis.hasCriticalKeyword, null);
      dom.classifyPrioritySelect.value = prio;
    } else {
      const missing = [];
      if (urgent === null) missing.push('urgency');
      if (important === null) missing.push('importance');
      dom.classifyResultName.textContent = 'Select ' + missing.join(' & ') + ' above';
      dom.classifyPrioritySelect.value = analysis.priority || 'medium';
    }
  }

  function handleConfirmAxisClick(event) {
    const btn = event.currentTarget;
    const axis = btn.dataset.axis;
    const val = btn.dataset.value === 'true';
    if (!state.confirmQueue.length) return;
    state.currentConfirmChoice[axis] = val;
    syncConfirmChoiceButtons(state.confirmQueue[0].analysis);
  }

  function handleConfirmSubmit() {
    if (state.confirmQueue.length === 0) return;
    const { urgent, important } = state.currentConfirmChoice;
    if (urgent === null || important === null) return;

    const item = state.confirmQueue.shift();
    const category = classifier.resolveQuadrant(urgent, important);
    const priority = dom.classifyPrioritySelect.value;

    const reasonParts = [
      urgent ? 'Urgent' : 'Not urgent',
      important ? 'Important' : 'Low impact',
    ];
    if (item.analysis.deadlineReason) reasonParts.push(item.analysis.deadlineReason);

    const task = createTaskRecord({
      title: item.title,
      notes: item.notes,
      dueDate: item.analysis.dueDate,
      category,
      priority,
      completed: item.completed,
      classificationSource: 'confirmed',
      classificationReason: 'Confirmed: ' + reasonParts.join(' · '),
    });

    state.tasks.unshift(task);
    persist();
    renderAll();

    if (state.confirmQueue.length > 0) {
      openConfirmModal();
    } else {
      closeModal('confirm-classify-modal');
      ui.showToast('Added to ' + ui.QUADRANT_META[category].label, { type: 'success' });
    }
  }

  function handleSkipConfirm() {
    if (state.confirmQueue.length === 0) {
      closeModal('confirm-classify-modal');
      return;
    }
    state.confirmQueue.shift();
    if (state.confirmQueue.length > 0) {
      openConfirmModal();
    } else {
      closeModal('confirm-classify-modal');
      ui.showToast('Skipped remaining task.', { type: 'info' });
    }
  }

  function handleAcceptAllSuggestions() {
    if (state.confirmQueue.length === 0) return;
    const count = state.confirmQueue.length;
    const newTasks = state.confirmQueue.map((item) => {
      const a = item.analysis;
      const u = a.suggestedUrgent !== null ? a.suggestedUrgent : false;
      const imp = a.suggestedImportant !== null ? a.suggestedImportant : true;
      const cat = classifier.resolveQuadrant(u, imp);
      const prio =
        item.priorityOverride || classifier.derivePriority(cat, a.hasCriticalKeyword, null);
      return createTaskRecord({
        title: item.title,
        notes: item.notes,
        dueDate: a.dueDate,
        category: cat,
        priority: prio,
        completed: item.completed,
        classificationSource: 'confirmed',
        classificationReason: 'Accepted suggestion: ' + (u ? 'Urgent' : 'Not urgent') + ' · ' + (imp ? 'Important' : 'Low impact'),
      });
    });

    state.confirmQueue = [];
    state.tasks.unshift(...newTasks);
    persist();
    renderAll();
    closeModal('confirm-classify-modal');
    ui.showToast('Added ' + count + ' suggested task' + (count === 1 ? '' : 's') + '.', {
      type: 'success',
    });
  }

  // =========================================================================
  // Task CRUD Actions
  // =========================================================================

  function toggleTaskCompletion(taskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    task.completed = !task.completed;
    task.completedAt = task.completed ? new Date().toISOString() : null;
    persist();
    renderAll();
  }

  function moveTaskCategory(taskId, newCategory) {
    if (!QUADRANTS.includes(newCategory)) return;
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task || task.category === newCategory) return;

    task.category = newCategory;
    task.classificationSource = 'manual';
    task.classificationReason = 'Manually moved to ' + ui.QUADRANT_META[newCategory].label;
    persist();
    renderAll();
    ui.showToast('Moved to ' + ui.QUADRANT_META[newCategory].label, { type: 'info', duration: 2600 });
  }

  function deleteTask(taskId) {
    const idx = state.tasks.findIndex((t) => t.id === taskId);
    if (idx === -1) return;

    const removedTask = state.tasks[idx];
    const cardEl = document.querySelector('.task-card[data-task-id="' + CSS.escape(taskId) + '"]');

    const finalize = () => {
      const currentIdx = state.tasks.findIndex((t) => t.id === taskId);
      if (currentIdx === -1) return;
      state.tasks.splice(currentIdx, 1);
      persist();
      renderAll();

      ui.showToast('Deleted "' + (removedTask.title.length > 28 ? removedTask.title.slice(0, 28) + '…' : removedTask.title) + '"', {
        type: 'info',
        duration: 5000,
        actionLabel: 'Undo',
        onAction: () => {
          state.tasks.splice(Math.min(idx, state.tasks.length), 0, removedTask);
          persist();
          renderAll();
          ui.showToast('Task restored.', { type: 'success', duration: 2500 });
        },
      });
    };

    if (cardEl) {
      cardEl.classList.add('is-removing');
      setTimeout(finalize, 190);
    } else {
      finalize();
    }
  }

  function openEditModal(taskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;

    dom.editTaskId.value = task.id;
    dom.editTaskTitle.value = task.title;
    dom.editTaskCategory.value = task.category;
    dom.editTaskPriority.value = task.priority;
    dom.editTaskDue.value = task.dueDate || '';
    dom.editTaskStatus.value = task.completed ? 'completed' : 'pending';
    dom.editTaskNotes.value = task.notes || '';
    dom.editFormError.classList.add('hidden');

    if (task.classificationReason) {
      dom.editClassificationReason.textContent = task.classificationReason;
      dom.editClassificationInsight.classList.remove('hidden');
    } else {
      dom.editClassificationInsight.classList.add('hidden');
    }

    dom.editModal.classList.remove('hidden');
    dom.editTaskTitle.focus();
  }

  function handleEditReanalyze() {
    const title = dom.editTaskTitle.value.trim();
    if (!title) {
      showFormError(dom.editFormError, 'Enter a task title before re-analyzing.');
      return;
    }
    dom.editFormError.classList.add('hidden');

    const analysis = classifier.classifyTask({
      title,
      notes: dom.editTaskNotes.value.trim(),
      dueDate: dom.editTaskDue.value || null,
      priorityOverride: null,
      categoryOverride: null,
    });

    if (analysis.needsConfirmation) {
      dom.editClassificationReason.textContent =
        'Low confidence — ' + analysis.confirmationReason + ' Please pick the best quadrant above.';
      dom.editClassificationInsight.classList.remove('hidden');
      ui.showToast('Not enough cues to auto-classify confidently — please choose a quadrant.', {
        type: 'warning',
      });
      return;
    }

    dom.editTaskCategory.value = analysis.category;
    dom.editTaskPriority.value = analysis.priority;
    if (analysis.dueDate && !dom.editTaskDue.value) {
      dom.editTaskDue.value = analysis.dueDate;
    }
    dom.editClassificationReason.textContent = analysis.reason;
    dom.editClassificationInsight.classList.remove('hidden');
    ui.showToast('Suggested: ' + ui.QUADRANT_META[analysis.category].label, {
      type: 'info',
      duration: 2800,
    });
  }

  function handleEditSubmit(event) {
    event.preventDefault();
    const id = dom.editTaskId.value;
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;

    const title = dom.editTaskTitle.value.trim();
    if (!title) {
      showFormError(dom.editFormError, 'Task title cannot be empty.');
      dom.editTaskTitle.focus();
      return;
    }

    const newDue = dom.editTaskDue.value || null;
    if (newDue && Number.isNaN(new Date(newDue).getTime())) {
      showFormError(dom.editFormError, 'Please enter a valid due date.');
      dom.editTaskDue.focus();
      return;
    }

    const newCategory = dom.editTaskCategory.value;
    const categoryChanged = newCategory !== task.category;
    const newCompleted = dom.editTaskStatus.value === 'completed';

    task.title = title;
    task.notes = dom.editTaskNotes.value.trim();
    task.category = newCategory;
    task.priority = dom.editTaskPriority.value;
    task.dueDate = newDue;
    if (newCompleted !== task.completed) {
      task.completed = newCompleted;
      task.completedAt = newCompleted ? new Date().toISOString() : null;
    }
    if (categoryChanged) {
      task.classificationSource = 'manual';
      task.classificationReason = 'Manually updated to ' + ui.QUADRANT_META[newCategory].label;
    }

    persist();
    renderAll();
    closeModal('edit-task-modal');
    ui.showToast('Task updated.', { type: 'success', duration: 2400 });
  }

  // Clear All Flow
  function openClearAllModal() {
    const total = state.tasks.length;
    if (total === 0) return;
    dom.clearModalCopy.textContent =
      'This will permanently remove all ' + total + ' task' + (total === 1 ? '' : 's') +
      ' from your Eisenhower Matrix and Local Storage.';
    dom.clearAllModal.classList.remove('hidden');
    dom.btnConfirmClearAll.focus();
  }

  function handleConfirmClearAll() {
    const backup = state.tasks.slice();
    state.tasks = [];
    storage.clearTasks();
    renderAll();
    closeModal('clear-all-modal');

    ui.showToast('Cleared all ' + backup.length + ' task' + (backup.length === 1 ? '' : 's') + '.', {
      type: 'info',
      duration: 5500,
      actionLabel: 'Undo',
      onAction: () => {
        state.tasks = backup;
        persist();
        renderAll();
        ui.showToast('All tasks restored.', { type: 'success', duration: 2600 });
      },
    });
  }

  function handleLoadSamples() {
    const samples = classifier.getSampleTasks();
    const existingTitles = new Set(state.tasks.map((t) => t.title.toLowerCase()));
    const fresh = samples
      .filter((s) => !existingTitles.has(s.title.toLowerCase()))
      .map((s) => createTaskRecord(s));

    if (fresh.length === 0) {
      ui.showToast('Sample tasks are already in your matrix!', { type: 'info' });
      return;
    }

    state.tasks.unshift(...fresh);
    persist();
    renderAll();
    ui.showToast('Loaded ' + fresh.length + ' sample student tasks across all quadrants.', {
      type: 'success',
    });
  }

  // Modal helpers
  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.add('hidden');
  }

  function bindDragAndDrop() {
    const matrixGrid = document.querySelector('.matrix-grid');

    matrixGrid.addEventListener('dragstart', (event) => {
      const card = event.target.closest('.task-card');
      if (!card) return;
      state.draggedTaskId = card.dataset.taskId;
      card.classList.add('is-dragging');
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', state.draggedTaskId);
      }
    });

    matrixGrid.addEventListener('dragend', () => {
      state.draggedTaskId = null;
      document.querySelectorAll('.task-card.is-dragging').forEach((el) => el.classList.remove('is-dragging'));
      dom.quadrantEls.forEach((el) => el.classList.remove('is-drag-over'));
    });

    dom.quadrantEls.forEach((quadEl) => {
      quadEl.addEventListener('dragover', (event) => {
        if (!state.draggedTaskId) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        quadEl.classList.add('is-drag-over');
      });

      quadEl.addEventListener('dragleave', (event) => {
        if (!quadEl.contains(event.relatedTarget)) {
          quadEl.classList.remove('is-drag-over');
        }
      });

      quadEl.addEventListener('drop', (event) => {
        event.preventDefault();
        quadEl.classList.remove('is-drag-over');
        const taskId = state.draggedTaskId || (event.dataTransfer && event.dataTransfer.getData('text/plain'));
        const targetQuadrant = quadEl.dataset.quadrant;
        if (taskId && targetQuadrant) {
          moveTaskCategory(taskId, targetQuadrant);
        }
        state.draggedTaskId = null;
      });
    });
  }

  function bindEvents() {
    // Header
    dom.btnLoadSamples.addEventListener('click', handleLoadSamples);
    dom.btnClearAll.addEventListener('click', openClearAllModal);
    dom.btnAddMoreFocus.addEventListener('click', () => {
      setInputMode('single');
      dom.taskTitleInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      dom.taskTitleInput.focus();
    });

    // Input Mode Tabs
    dom.tabSingle.addEventListener('click', () => setInputMode('single'));
    dom.tabBulk.addEventListener('click', () => setInputMode('bulk'));

    // Forms
    dom.singleForm.addEventListener('submit', handleSingleSubmit);
    dom.bulkForm.addEventListener('submit', handleBulkSubmit);
    dom.bulkTaskInput.addEventListener('input', updateBulkDetectedCount);
    dom.btnInsertExampleList.addEventListener('click', () => {
      dom.bulkTaskInput.value = classifier.getExampleBulkList();
      updateBulkDetectedCount();
      dom.bulkTaskInput.focus();
    });

    // Quick add buttons in quadrant headers
    document.querySelectorAll('[data-quick-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const quad = btn.dataset.quickAdd;
        setInputMode('single');
        dom.taskCategoryInput.value = quad;
        dom.taskTitleInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        dom.taskTitleInput.focus();
      });
    });

    // Search & Filters
    dom.searchInput.addEventListener('input', () => {
      state.searchQuery = dom.searchInput.value;
      dom.btnClearSearch.classList.toggle('hidden', !state.searchQuery);
      renderMatrix();
    });

    dom.btnClearSearch.addEventListener('click', () => {
      state.searchQuery = '';
      dom.searchInput.value = '';
      dom.btnClearSearch.classList.add('hidden');
      dom.searchInput.focus();
      renderMatrix();
    });

    dom.statusPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        state.filterStatus = pill.dataset.filter;
        dom.statusPills.forEach((p) => {
          const active = p === pill;
          p.classList.toggle('active', active);
          p.setAttribute('aria-pressed', String(active));
        });
        renderMatrix();
      });
    });

    dom.priorityFilter.addEventListener('change', () => {
      state.filterPriority = dom.priorityFilter.value;
      renderMatrix();
    });

    dom.sortSelect.addEventListener('change', () => {
      state.sortBy = dom.sortSelect.value;
      renderMatrix();
    });

    dom.btnResetFilters.addEventListener('click', () => {
      state.searchQuery = '';
      state.filterStatus = 'all';
      state.filterPriority = 'all';
      dom.searchInput.value = '';
      dom.btnClearSearch.classList.add('hidden');
      dom.priorityFilter.value = 'all';
      dom.statusPills.forEach((p) => {
        const active = p.dataset.filter === 'all';
        p.classList.toggle('active', active);
        p.setAttribute('aria-pressed', String(active));
      });
      renderMatrix();
    });

    // Delegated Task Card Actions
    const matrixGrid = document.querySelector('.matrix-grid');
    matrixGrid.addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const taskId = btn.dataset.taskId;
      if (action === 'edit') openEditModal(taskId);
      if (action === 'delete') deleteTask(taskId);
    });

    matrixGrid.addEventListener('change', (event) => {
      const target = event.target;
      const taskId = target.dataset.taskId;
      if (!taskId) return;
      if (target.dataset.action === 'toggle') toggleTaskCompletion(taskId);
      if (target.dataset.action === 'move') moveTaskCategory(taskId, target.value);
    });

    // Drag & Drop
    bindDragAndDrop();

    // Confirmation Modal Events
    dom.choiceUrgentYes.addEventListener('click', handleConfirmAxisClick);
    dom.choiceUrgentNo.addEventListener('click', handleConfirmAxisClick);
    dom.choiceImportantYes.addEventListener('click', handleConfirmAxisClick);
    dom.choiceImportantNo.addEventListener('click', handleConfirmAxisClick);
    dom.btnClassifyConfirm.addEventListener('click', handleConfirmSubmit);
    dom.btnClassifySkip.addEventListener('click', handleSkipConfirm);
    dom.btnClassifyAcceptAll.addEventListener('click', handleAcceptAllSuggestions);

    // Edit Modal Events
    dom.editForm.addEventListener('submit', handleEditSubmit);
    dom.btnReclassifyEdit.addEventListener('click', handleEditReanalyze);

    // Clear All Modal Events
    dom.btnConfirmClearAll.addEventListener('click', handleConfirmClearAll);

    // Close Modals via close buttons
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.closeModal;
        if (id === 'confirm-classify-modal' && state.confirmQueue.length > 0) {
          state.confirmQueue = [];
          ui.showToast('Closed confirmation dialog — unconfirmed tasks were not added.', {
            type: 'info',
          });
        }
        closeModal(id);
      });
    });

    // Backdrop clicks (edit & clear-all only so confirm queue isn't lost by mistake)
    [dom.editModal, dom.clearAllModal].forEach((backdrop) => {
      backdrop.addEventListener('click', (event) => {
        if (event.target === backdrop) {
          backdrop.classList.add('hidden');
        }
      });
    });

    // Global Escape key closes active modal
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (!dom.confirmModal.classList.contains('hidden')) {
        state.confirmQueue = [];
        closeModal('confirm-classify-modal');
        ui.showToast('Confirmation cancelled — unconfirmed tasks were not added.', {
          type: 'info',
        });
      } else if (!dom.editModal.classList.contains('hidden')) {
        closeModal('edit-task-modal');
      } else if (!dom.clearAllModal.classList.contains('hidden')) {
        closeModal('clear-all-modal');
      }
    });
  }

  function init() {
    cacheDom();
    updateClock();
    setInterval(updateClock, 1000);

    const loaded = storage.loadTasks();
    state.tasks = loaded.tasks;
    if (loaded.error) {
      ui.showToast(loaded.error, { type: 'warning', duration: 5000 });
    }

    // Track initial completion state so page reload doesn't re-fire confetti spam
    state.wasAllCompleted =
      state.tasks.length > 0 && state.tasks.every((t) => t.completed);

    bindEvents();
    renderAll();
    updateBulkDetectedCount();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window.STP);
