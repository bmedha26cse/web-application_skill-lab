/* ==========================================================================
   Smart To-Do Prioritizer — Intelligent Task Classifier Module
   Analyzes task meaning, deadline cues, and importance signals.
   Flags low-confidence tasks for user confirmation instead of guessing.
   ========================================================================== */

window.STP = window.STP || {};

(function (ns) {
  'use strict';

  const WEEKDAYS = {
    sunday: 0, sun: 0,
    monday: 1, mon: 1,
    tuesday: 2, tue: 2, tues: 2,
    wednesday: 3, wed: 3,
    thursday: 4, thu: 4, thur: 4, thurs: 4,
    friday: 5, fri: 5,
    saturday: 6, sat: 6,
  };

  const MONTHS = {
    jan: 0, january: 0,
    feb: 1, february: 1,
    mar: 2, march: 2,
    apr: 3, april: 3,
    may: 4,
    jun: 5, june: 5,
    jul: 6, july: 6,
    aug: 7, august: 7,
    sep: 8, sept: 8, september: 8,
    oct: 9, october: 9,
    nov: 10, november: 10,
    dec: 11, december: 11,
  };

  // Helper: format Date into local YYYY-MM-DDTHH:mm string for <input type="datetime-local">
  function toLocalDateTimeInput(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return (
      date.getFullYear() + '-' +
      pad(date.getMonth() + 1) + '-' +
      pad(date.getDate()) + 'T' +
      pad(date.getHours()) + ':' +
      pad(date.getMinutes())
    );
  }

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function matchesPhrase(lowerText, phrase) {
    // Allow boundary matching even for symbols like !high or [p1]
    const startsWord = /^[a-z0-9]/i.test(phrase);
    const endsWord = /[a-z0-9]$/i.test(phrase);
    const prefix = startsWord ? '(?<![a-z0-9])' : '';
    const suffix = endsWord ? '(?![a-z0-9])' : '';
    try {
      return new RegExp(prefix + escapeRegex(phrase) + suffix, 'i').test(lowerText);
    } catch (e) {
      // Fallback for older browsers without lookbehind
      return new RegExp((startsWord ? '\\b' : '') + escapeRegex(phrase) + (endsWord ? '\\b' : ''), 'i').test(lowerText);
    }
  }

  // Parse explicit time-of-day from text (e.g., "by 5pm", "at 11:30 am", "before 18:00")
  function parseTimeOfDay(lowerText) {
    // 12-hour format with am/pm
    const ampmMatch = lowerText.match(/(?:\b(?:by|at|before|until|till)\s+)?\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i);
    if (ampmMatch) {
      let hours = parseInt(ampmMatch[1], 10);
      const minutes = ampmMatch[2] ? parseInt(ampmMatch[2], 10) : 0;
      const period = ampmMatch[3].toLowerCase();
      if (period === 'pm' && hours !== 12) hours += 12;
      if (period === 'am' && hours === 12) hours = 0;
      return { hours, minutes, explicit: true };
    }

    // 24-hour format HH:MM
    const h24Match = lowerText.match(/\b(?:by|at|before|until|till)\s+([01]?\d|2[0-3]):([0-5]\d)\b/i);
    if (h24Match) {
      return {
        hours: parseInt(h24Match[1], 10),
        minutes: parseInt(h24Match[2], 10),
        explicit: true,
      };
    }

    if (matchesPhrase(lowerText, 'midnight') || matchesPhrase(lowerText, 'eod') || matchesPhrase(lowerText, 'end of day')) {
      return { hours: 23, minutes: 59, explicit: true };
    }
    if (matchesPhrase(lowerText, 'noon')) {
      return { hours: 12, minutes: 0, explicit: true };
    }
    if (matchesPhrase(lowerText, 'morning')) {
      return { hours: 9, minutes: 0, explicit: false };
    }
    if (matchesPhrase(lowerText, 'afternoon')) {
      return { hours: 15, minutes: 0, explicit: false };
    }
    if (matchesPhrase(lowerText, 'evening') || matchesPhrase(lowerText, 'tonight')) {
      return { hours: 20, minutes: 0, explicit: false };
    }
    return null;
  }

  function applyTime(targetDate, parsedTime, fallbackHour, fallbackMin) {
    if (parsedTime) {
      targetDate.setHours(parsedTime.hours, parsedTime.minutes, 0, 0);
    } else {
      targetDate.setHours(fallbackHour, fallbackMin, 0, 0);
    }
    return targetDate;
  }

  // Extract deadline from explicit datetime input or natural language inside task text
  function extractDeadline(text, explicitDueDate, nowInput) {
    const now = nowInput ? new Date(nowInput) : new Date();
    const lower = (text || '').toLowerCase();

    // 1. Explicit date/time picker always takes priority
    if (explicitDueDate) {
      const picked = new Date(explicitDueDate);
      if (!Number.isNaN(picked.getTime())) {
        const hoursUntil = (picked.getTime() - now.getTime()) / (1000 * 60 * 60);
        return {
          dueDate: toLocalDateTimeInput(picked),
          hoursUntil,
          source: 'picker',
          reason: describeHoursUntil(hoursUntil),
          hasClearDeadline: true,
          urgencyByDeadline: hoursUntil <= 48,
          isBorderline: hoursUntil > 42 && hoursUntil <= 60,
        };
      }
    }

    const parsedTime = parseTimeOfDay(lower);

    // 2. Relative "in X minutes / hours / days / weeks / months"
    const relMatch = lower.match(/\bin\s+(\d+|an?)\s*(min|mins|minute|minutes|hr|hrs|hour|hours|day|days|week|weeks|month|months)\b/i);
    if (relMatch) {
      const amount = /^an?$/i.test(relMatch[1]) ? 1 : parseInt(relMatch[1], 10);
      const unit = relMatch[2].toLowerCase();
      const target = new Date(now.getTime());

      if (unit.startsWith('min')) {
        target.setMinutes(target.getMinutes() + amount);
      } else if (unit.startsWith('hr') || unit.startsWith('hour')) {
        target.setHours(target.getHours() + amount);
      } else if (unit.startsWith('day')) {
        target.setDate(target.getDate() + amount);
        if (parsedTime) applyTime(target, parsedTime, 17, 0);
      } else if (unit.startsWith('week')) {
        target.setDate(target.getDate() + amount * 7);
        applyTime(target, parsedTime, 17, 0);
      } else if (unit.startsWith('month')) {
        target.setMonth(target.getMonth() + amount);
        applyTime(target, parsedTime, 17, 0);
      }

      const hoursUntil = (target.getTime() - now.getTime()) / (1000 * 60 * 60);
      return {
        dueDate: toLocalDateTimeInput(target),
        hoursUntil,
        source: 'text',
        reason: 'Detected deadline: ' + describeHoursUntil(hoursUntil),
        hasClearDeadline: true,
        urgencyByDeadline: hoursUntil <= 48,
        isBorderline: hoursUntil > 42 && hoursUntil <= 60,
      };
    }

    // 3. Explicit ISO date YYYY-MM-DD
    const isoMatch = lower.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
    if (isoMatch) {
      const y = parseInt(isoMatch[1], 10);
      const m = parseInt(isoMatch[2], 10) - 1;
      const d = parseInt(isoMatch[3], 10);
      const target = new Date(y, m, d);
      if (!Number.isNaN(target.getTime()) && target.getMonth() === m) {
        applyTime(target, parsedTime, 23, 59);
        const hoursUntil = (target.getTime() - now.getTime()) / (1000 * 60 * 60);
        return {
          dueDate: toLocalDateTimeInput(target),
          hoursUntil,
          source: 'text',
          reason: 'Detected date: ' + describeHoursUntil(hoursUntil),
          hasClearDeadline: true,
          urgencyByDeadline: hoursUntil <= 48,
          isBorderline: hoursUntil > 42 && hoursUntil <= 60,
        };
      }
    }

    // 4. Month name + day ("Dec 22", "22 December")
    const monthNamesPattern = Object.keys(MONTHS).join('|');
    const mdMatch =
      lower.match(new RegExp('\\b(' + monthNamesPattern + ')\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(20\\d{2}))?\\b', 'i')) ||
      lower.match(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(' + monthNamesPattern + ')\\.?(?:,?\\s*(20\\d{2}))?\\b', 'i'));

    if (mdMatch) {
      const firstIsMonth = Object.prototype.hasOwnProperty.call(MONTHS, mdMatch[1].toLowerCase());
      const monthIdx = MONTHS[(firstIsMonth ? mdMatch[1] : mdMatch[2]).toLowerCase()];
      const dayNum = parseInt(firstIsMonth ? mdMatch[2] : mdMatch[1], 10);
      let year = mdMatch[3] ? parseInt(mdMatch[3], 10) : now.getFullYear();

      const target = new Date(year, monthIdx, dayNum);
      if (!Number.isNaN(target.getTime()) && target.getMonth() === monthIdx && dayNum >= 1 && dayNum <= 31) {
        // If no year specified and date already passed by > 2 days, assume next year
        if (!mdMatch[3] && target.getTime() < now.getTime() - 2 * 24 * 60 * 60 * 1000) {
          target.setFullYear(year + 1);
        }
        applyTime(target, parsedTime, 23, 59);
        const hoursUntil = (target.getTime() - now.getTime()) / (1000 * 60 * 60);
        return {
          dueDate: toLocalDateTimeInput(target),
          hoursUntil,
          source: 'text',
          reason: 'Detected date: ' + describeHoursUntil(hoursUntil),
          hasClearDeadline: true,
          urgencyByDeadline: hoursUntil <= 48,
          isBorderline: hoursUntil > 42 && hoursUntil <= 60,
        };
      }
    }

    // 5. Overdue / Today / Tonight / EOD / Tomorrow / Day after tomorrow
    if (matchesPhrase(lower, 'overdue') || matchesPhrase(lower, 'yesterday') || matchesPhrase(lower, 'past due')) {
      const target = new Date(now.getTime() - 2 * 60 * 60 * 1000);
      return {
        dueDate: toLocalDateTimeInput(target),
        hoursUntil: -2,
        source: 'text',
        reason: 'Marked as overdue / past due',
        hasClearDeadline: true,
        urgencyByDeadline: true,
        isBorderline: false,
      };
    }

    if (
      matchesPhrase(lower, 'day after tomorrow')
    ) {
      const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);
      applyTime(target, parsedTime, 18, 0);
      const hoursUntil = (target.getTime() - now.getTime()) / (1000 * 60 * 60);
      return {
        dueDate: toLocalDateTimeInput(target),
        hoursUntil,
        source: 'text',
        reason: 'Due in 2 days (day after tomorrow)',
        hasClearDeadline: true,
        urgencyByDeadline: hoursUntil <= 48,
        isBorderline: true,
      };
    }

    if (
      matchesPhrase(lower, 'today') ||
      matchesPhrase(lower, 'tonight') ||
      matchesPhrase(lower, 'this morning') ||
      matchesPhrase(lower, 'this afternoon') ||
      matchesPhrase(lower, 'this evening') ||
      matchesPhrase(lower, 'eod') ||
      matchesPhrase(lower, 'end of day') ||
      matchesPhrase(lower, 'before midnight')
    ) {
      const target = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      applyTime(target, parsedTime, 23, 59);
      // If time already passed today (e.g. "this morning" at 8pm), still keep today as urgent
      const hoursUntil = (target.getTime() - now.getTime()) / (1000 * 60 * 60);
      return {
        dueDate: toLocalDateTimeInput(target),
        hoursUntil,
        source: 'text',
        reason: matchesPhrase(lower, 'tonight') ? 'Due tonight' : 'Due today',
        hasClearDeadline: true,
        urgencyByDeadline: true,
        isBorderline: false,
      };
    }

    if (
      matchesPhrase(lower, 'tomorrow') ||
      matchesPhrase(lower, 'tmr') ||
      matchesPhrase(lower, 'tmrw')
    ) {
      const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      applyTime(target, parsedTime, 18, 0);
      const hoursUntil = (target.getTime() - now.getTime()) / (1000 * 60 * 60);
      return {
        dueDate: toLocalDateTimeInput(target),
        hoursUntil,
        source: 'text',
        reason: 'Due tomorrow',
        hasClearDeadline: true,
        urgencyByDeadline: true,
        isBorderline: false,
      };
    }

    // 6. Named weekday ("by Friday", "next Monday", "this Wednesday")
    const weekdayPattern = Object.keys(WEEKDAYS).join('|');
    const wdMatch = lower.match(new RegExp('\\b(?:(next|this|by|on|before|due)\\s+)?(' + weekdayPattern + ')\\b', 'i'));
    if (wdMatch) {
      const modifier = (wdMatch[1] || '').toLowerCase();
      const targetDay = WEEKDAYS[wdMatch[2].toLowerCase()];
      let delta = (targetDay - now.getDay() + 7) % 7;
      if (modifier === 'next') {
        delta = delta === 0 ? 7 : delta + (delta <= 2 ? 7 : 0);
      } else if (delta === 0) {
        // Bare weekday on same day usually means today if deadline context, else next week
        delta = modifier === 'by' || modifier === 'due' || modifier === 'before' || modifier === 'this' ? 0 : 7;
      }
      const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + delta);
      applyTime(target, parsedTime, 18, 0);
      const hoursUntil = (target.getTime() - now.getTime()) / (1000 * 60 * 60);
      return {
        dueDate: toLocalDateTimeInput(target),
        hoursUntil,
        source: 'text',
        reason: 'Due ' + (delta === 0 ? 'today' : 'in ' + delta + ' day' + (delta === 1 ? '' : 's')) + ' (' + capitalize(wdMatch[2]) + ')',
        hasClearDeadline: true,
        urgencyByDeadline: hoursUntil <= 48,
        isBorderline: hoursUntil > 42 && hoursUntil <= 60,
      };
    }

    // 7. Standalone explicit time (e.g., "Submit form by 5pm")
    if (parsedTime && parsedTime.explicit) {
      const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), parsedTime.hours, parsedTime.minutes, 0, 0);
      if (target.getTime() < now.getTime()) {
        // Assume tomorrow if time already passed today
        target.setDate(target.getDate() + 1);
      }
      const hoursUntil = (target.getTime() - now.getTime()) / (1000 * 60 * 60);
      return {
        dueDate: toLocalDateTimeInput(target),
        hoursUntil,
        source: 'text',
        reason: 'Due ' + describeHoursUntil(hoursUntil),
        hasClearDeadline: true,
        urgencyByDeadline: hoursUntil <= 48,
        isBorderline: false,
      };
    }

    return {
      dueDate: null,
      hoursUntil: null,
      source: null,
      reason: null,
      hasClearDeadline: false,
      urgencyByDeadline: null,
      isBorderline: false,
    };
  }

  function describeHoursUntil(hoursUntil) {
    if (hoursUntil < 0) return 'Overdue';
    if (hoursUntil < 1) return 'Due in less than 1 hour';
    if (hoursUntil <= 24) return 'Due within ' + Math.max(1, Math.round(hoursUntil)) + 'h';
    const days = Math.round(hoursUntil / 24);
    if (days <= 1) return 'Due tomorrow';
    return 'Due in ' + days + ' days';
  }

  function capitalize(s) {
    return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
  }

  // Keyword dictionaries for semantic urgency & importance analysis
  const URGENT_KEYWORDS = [
    { phrase: 'asap', weight: 3 },
    { phrase: 'urgent', weight: 3 },
    { phrase: 'urgently', weight: 3 },
    { phrase: 'immediately', weight: 3 },
    { phrase: 'right now', weight: 3 },
    { phrase: 'emergency', weight: 3 },
    { phrase: 'last minute', weight: 2.5 },
    { phrase: 'due now', weight: 3 },
    { phrase: 'due soon', weight: 2.5 },
    { phrase: 'expires today', weight: 3 },
    { phrase: 'expires tonight', weight: 3 },
    { phrase: 'expires soon', weight: 2.5 },
    { phrase: 'before class', weight: 2.5 },
    { phrase: 'before lecture', weight: 2.5 },
    { phrase: 'deadline today', weight: 3 },
    { phrase: 'final warning', weight: 3 },
    { phrase: 'rush', weight: 2 },
    { phrase: 'critical deadline', weight: 3 },
    { phrase: 'now', weight: 1 },
  ];

  const NON_URGENT_KEYWORDS = [
    { phrase: 'next week', weight: 2.5 },
    { phrase: 'next month', weight: 3 },
    { phrase: 'next semester', weight: 3 },
    { phrase: 'next term', weight: 3 },
    { phrase: 'next year', weight: 3 },
    { phrase: 'this month', weight: 2 },
    { phrase: 'later this month', weight: 2.5 },
    { phrase: 'later this semester', weight: 3 },
    { phrase: 'this weekend', weight: 1.5 },
    { phrase: 'someday', weight: 3 },
    { phrase: 'eventually', weight: 3 },
    { phrase: 'no rush', weight: 3 },
    { phrase: 'not urgent', weight: 3 },
    { phrase: 'long term', weight: 3 },
    { phrase: 'long-term', weight: 3 },
    { phrase: 'plan ahead', weight: 2.5 },
    { phrase: 'start planning', weight: 2.5 },
    { phrase: 'start researching', weight: 2 },
    { phrase: 'when free', weight: 2.5 },
    { phrase: 'whenever', weight: 2.5 },
    { phrase: 'in the future', weight: 3 },
    { phrase: 'sometime', weight: 2.5 },
    { phrase: 'backlog', weight: 2.5 },
  ];

  const HIGH_IMPORTANCE_KEYWORDS = [
    // Academic core
    { phrase: 'final exam', weight: 4, critical: true },
    { phrase: 'midterm', weight: 4, critical: true },
    { phrase: 'exam', weight: 3.5, critical: true },
    { phrase: 'finals', weight: 3.5, critical: true },
    { phrase: 'quiz', weight: 2.8, critical: false },
    { phrase: 'test', weight: 2.6, critical: false },
    { phrase: 'thesis', weight: 4, critical: true },
    { phrase: 'dissertation', weight: 4, critical: true },
    { phrase: 'capstone', weight: 3.8, critical: true },
    { phrase: 'lab report', weight: 3.5, critical: true },
    { phrase: 'research paper', weight: 3.8, critical: true },
    { phrase: 'term paper', weight: 3.5, critical: true },
    { phrase: 'essay', weight: 3.2, critical: false },
    { phrase: 'assignment', weight: 3.2, critical: false },
    { phrase: 'homework', weight: 2.8, critical: false },
    { phrase: 'problem set', weight: 3, critical: false },
    { phrase: 'pset', weight: 3, critical: false },
    { phrase: 'coursework', weight: 3, critical: false },
    { phrase: 'presentation', weight: 3.2, critical: true },
    { phrase: 'viva', weight: 3.5, critical: true },
    { phrase: 'defense', weight: 3.5, critical: true },
    { phrase: 'study for', weight: 3.2, critical: false },
    { phrase: 'revise for', weight: 3, critical: false },
    { phrase: 'prepare for', weight: 2.2, critical: false },
    { phrase: 'study guide', weight: 2.6, critical: false },
    { phrase: 'project submission', weight: 3.8, critical: true },
    { phrase: 'submit project', weight: 3.5, critical: true },
    { phrase: 'final project', weight: 3.8, critical: true },
    { phrase: 'lab', weight: 2, critical: false },
    { phrase: 'lecture notes', weight: 1.8, critical: false },
    { phrase: 'gpa', weight: 3, critical: true },
    { phrase: 'graded', weight: 3, critical: false },
    { phrase: 'transcript', weight: 3, critical: false },

    // Career, Finance, Health & Life Critical
    { phrase: 'scholarship', weight: 4, critical: true },
    { phrase: 'financial aid', weight: 4, critical: true },
    { phrase: 'tuition', weight: 4, critical: true },
    { phrase: 'internship', weight: 3.5, critical: true },
    { phrase: 'job application', weight: 3.5, critical: true },
    { phrase: 'resume', weight: 3, critical: false },
    { phrase: 'cv', weight: 2.8, critical: false },
    { phrase: 'cover letter', weight: 3, critical: false },
    { phrase: 'interview', weight: 3.8, critical: true },
    { phrase: 'career fair', weight: 2.8, critical: false },
    { phrase: 'enrollment', weight: 3.5, critical: true },
    { phrase: 'register for', weight: 3, critical: true },
    { phrase: 'course registration', weight: 3.5, critical: true },
    { phrase: 'passport', weight: 3.5, critical: true },
    { phrase: 'visa', weight: 4, critical: true },
    { phrase: 'rent', weight: 3.8, critical: true },
    { phrase: 'tuition fee', weight: 4, critical: true },
    { phrase: 'pay bill', weight: 3.2, critical: true },
    { phrase: 'electricity bill', weight: 3.2, critical: true },
    { phrase: 'tax', weight: 3.2, critical: true },
    { phrase: 'insurance', weight: 3, critical: false },
    { phrase: 'doctor', weight: 3.2, critical: true },
    { phrase: 'dentist', weight: 2.8, critical: false },
    { phrase: 'hospital', weight: 3.8, critical: true },
    { phrase: 'prescription', weight: 3.2, critical: true },
    { phrase: 'workout', weight: 2.2, critical: false },
    { phrase: 'exercise', weight: 2.2, critical: false },
    { phrase: 'gym', weight: 2, critical: false },
    { phrase: 'learn python', weight: 2.5, critical: false },
    { phrase: 'learn coding', weight: 2.5, critical: false },
    { phrase: 'skill', weight: 2, critical: false },
    { phrase: 'certification', weight: 3, critical: false },
    { phrase: 'portfolio', weight: 3, critical: false },
    { phrase: 'coding practice', weight: 2.4, critical: false },
    { phrase: 'leetcode', weight: 2.4, critical: false },
    { phrase: 'career', weight: 2.6, critical: false },

    // Explicit importance markers
    { phrase: 'important', weight: 3.2, critical: false },
    { phrase: 'critical', weight: 3.8, critical: true },
    { phrase: 'crucial', weight: 3.5, critical: true },
    { phrase: 'essential', weight: 3, critical: false },
    { phrase: 'vital', weight: 3, critical: false },
    { phrase: 'mandatory', weight: 3.2, critical: true },
    { phrase: 'required', weight: 2.6, critical: false },
    { phrase: 'high priority', weight: 3.5, critical: true },
    { phrase: '!high', weight: 3.5, critical: true },
    { phrase: '[high]', weight: 3.5, critical: true },
    { phrase: 'p1', weight: 3.5, critical: true },
  ];

  // Delegate-able: routine errands, logistics, favors, admin tasks
  const DELEGATE_LOW_IMPACT_KEYWORDS = [
    { phrase: 'print flyers', weight: 3 },
    { phrase: 'print flyer', weight: 3 },
    { phrase: 'club flyers', weight: 3 },
    { phrase: 'club flyer', weight: 2.8 },
    { phrase: 'print club', weight: 2.6 },
    { phrase: 'print posters', weight: 2.8 },
    { phrase: 'club poster', weight: 2.8 },
    { phrase: 'club posters', weight: 2.8 },
    { phrase: 'print copies', weight: 2.8 },
    { phrase: 'print handouts', weight: 2.6 },
    { phrase: 'print out', weight: 2.2 },
    { phrase: 'photocopy', weight: 2.8 },
    { phrase: 'drop off', weight: 2.2 },
    { phrase: 'pick up', weight: 2 },
    { phrase: 'buy snacks', weight: 2.8 },
    { phrase: 'grab coffee', weight: 2.5 },
    { phrase: 'order pizza', weight: 2.8 },
    { phrase: 'order food', weight: 2.5 },
    { phrase: 'order supplies', weight: 2.5 },
    { phrase: 'buy stationery', weight: 2.5 },
    { phrase: 'book room', weight: 2.5 },
    { phrase: 'reserve room', weight: 2.5 },
    { phrase: 'book table', weight: 2.5 },
    { phrase: 'forward email', weight: 2.6 },
    { phrase: 'forward link', weight: 2.6 },
    { phrase: 'share link', weight: 2.4 },
    { phrase: 'attendance sheet', weight: 2.6 },
    { phrase: 'collect attendance', weight: 2.6 },
    { phrase: 'data entry', weight: 2.8 },
    { phrase: 'return library book', weight: 2.2 },
    { phrase: 'return package', weight: 2.4 },
    { phrase: 'return book', weight: 2.2 },
    { phrase: 'post reminder', weight: 2.5 },
    { phrase: 'group chat', weight: 2.2 },
    { phrase: 'coordinate snacks', weight: 2.8 },
    { phrase: 'fill poll', weight: 2.4 },
    { phrase: 'reply to survey', weight: 2.4 },
    { phrase: 'rsvp', weight: 2.4 },
    { phrase: 'delegate', weight: 3.5 },
    { phrase: 'ask roommate', weight: 2.5 },
    { phrase: 'ask classmate', weight: 2.5 },
    { phrase: 'format spreadsheet', weight: 2.2 },
    { phrase: 'grocery', weight: 2 },
    { phrase: 'groceries', weight: 2 },
    { phrase: 'laundry', weight: 1.8 },
    { phrase: 'chore', weight: 2 },
    { phrase: 'errand', weight: 2.5 },
    { phrase: 'deliver', weight: 2 },
    { phrase: 'reply to routine', weight: 2.6 },
  ];

  // Eliminate: leisure, distraction, trivial busywork
  const ELIMINATE_KEYWORDS = [
    { phrase: 'scroll', weight: 3.5 },
    { phrase: 'doomscroll', weight: 4 },
    { phrase: 'tiktok', weight: 3.8 },
    { phrase: 'instagram', weight: 3.5 },
    { phrase: 'twitter', weight: 3.2 },
    { phrase: 'reddit', weight: 3.2 },
    { phrase: 'youtube', weight: 3 },
    { phrase: 'netflix', weight: 3.6 },
    { phrase: 'twitch', weight: 3.2 },
    { phrase: 'binge', weight: 3.8 },
    { phrase: 'watch movie', weight: 3.2 },
    { phrase: 'watch show', weight: 3.2 },
    { phrase: 'watch series', weight: 3.2 },
    { phrase: 'watch videos', weight: 3.4 },
    { phrase: 'video game', weight: 3.5 },
    { phrase: 'video games', weight: 3.5 },
    { phrase: 'play game', weight: 3.4 },
    { phrase: 'play games', weight: 3.4 },
    { phrase: 'gaming', weight: 3.4 },
    { phrase: 'meme', weight: 3.5 },
    { phrase: 'memes', weight: 3.5 },
    { phrase: 'gossip', weight: 3.5 },
    { phrase: 'window shop', weight: 3.4 },
    { phrase: 'online shopping', weight: 3.2 },
    { phrase: 'browse deals', weight: 3.2 },
    { phrase: 'check notifications', weight: 3.5 },
    { phrase: 'random video', weight: 3.5 },
    { phrase: 'trivia', weight: 2.8 },
    { phrase: 'reorganize desktop', weight: 3.5 },
    { phrase: 'change wallpaper', weight: 3.8 },
    { phrase: 'desktop wallpaper', weight: 3.8 },
    { phrase: 'sort old photos', weight: 3.2 },
    { phrase: 'organize photos', weight: 2.8 },
    { phrase: 'clean inbox', weight: 2.8 },
    { phrase: 'delete spam', weight: 3.2 },
    { phrase: 'unsubscribe', weight: 3 },
    { phrase: 'tweak theme', weight: 3.2 },
    { phrase: 'customize icons', weight: 3.5 },
    { phrase: 'color code folders', weight: 3 },
    { phrase: 'update playlist', weight: 3.2 },
    { phrase: 'make playlist', weight: 3.2 },
    { phrase: 'social media', weight: 3.2 },
    { phrase: 'browse', weight: 2.4 },
    { phrase: 'trivial', weight: 3.5 },
    { phrase: 'unnecessary', weight: 3.5 },
    { phrase: 'not important', weight: 3.5 },
    { phrase: 'low priority', weight: 3 },
    { phrase: '!low', weight: 3.2 },
    { phrase: '[low]', weight: 3.2 },
    { phrase: 'p3', weight: 3 },
    { phrase: 'just for fun', weight: 3 },
    { phrase: 'kill time', weight: 3.8 },
    { phrase: 'procrastinate', weight: 3.8 },
    { phrase: 'maybe later', weight: 3 },
    { phrase: 'optional', weight: 2.2 },
  ];

  function detectPriorityTag(lowerText) {
    if (matchesPhrase(lowerText, '!high') || matchesPhrase(lowerText, '[high]') || matchesPhrase(lowerText, 'p1') || matchesPhrase(lowerText, 'high priority')) {
      return 'high';
    }
    if (matchesPhrase(lowerText, '!medium') || matchesPhrase(lowerText, '!med') || matchesPhrase(lowerText, '[medium]') || matchesPhrase(lowerText, 'p2') || matchesPhrase(lowerText, 'medium priority')) {
      return 'medium';
    }
    if (matchesPhrase(lowerText, '!low') || matchesPhrase(lowerText, '[low]') || matchesPhrase(lowerText, 'p3') || matchesPhrase(lowerText, 'low priority')) {
      return 'low';
    }
    return null;
  }

  function resolveQuadrant(urgent, important) {
    if (urgent && important) return 'do-first';
    if (!urgent && important) return 'schedule';
    if (urgent && !important) return 'delegate';
    return 'eliminate';
  }

  function derivePriority(category, hasCriticalKeyword, explicitTag) {
    if (explicitTag) return explicitTag;
    if (category === 'do-first') return 'high';
    if (category === 'schedule') return hasCriticalKeyword ? 'high' : 'medium';
    if (category === 'delegate') return 'medium';
    return 'low';
  }

  function classifyTask(input, nowInput) {
    const title = (input.title || '').trim();
    const notes = (input.notes || '').trim();
    const combinedLower = (title + ' ' + notes).toLowerCase();
    const explicitTag = detectPriorityTag(combinedLower);

    // Extract deadline first
    const deadline = extractDeadline(title + ' ' + notes, input.dueDate || null, nowInput);

    // If user manually chose a quadrant, respect it directly
    if (input.categoryOverride && ['do-first', 'schedule', 'delegate', 'eliminate'].includes(input.categoryOverride)) {
      const cat = input.categoryOverride;
      const priority =
        input.priorityOverride && input.priorityOverride !== 'auto'
          ? input.priorityOverride
          : derivePriority(cat, false, explicitTag);
      return {
        category: cat,
        priority,
        dueDate: deadline.dueDate,
        needsConfirmation: false,
        urgent: cat === 'do-first' || cat === 'delegate',
        important: cat === 'do-first' || cat === 'schedule',
        suggestedUrgent: cat === 'do-first' || cat === 'delegate',
        suggestedImportant: cat === 'do-first' || cat === 'schedule',
        urgencyConfidence: 'high',
        importanceConfidence: 'high',
        reason: 'Manually placed in ' + getQuadrantLabel(cat),
        confirmationReason: '',
        deadlineReason: deadline.reason,
        source: 'manual',
      };
    }

    // Score URGENCY
    let urgentScore = 0;
    let nonUrgentScore = 0;
    const urgentMatches = [];
    const nonUrgentMatches = [];

    for (const kw of URGENT_KEYWORDS) {
      if (matchesPhrase(combinedLower, kw.phrase)) {
        urgentScore += kw.weight;
        urgentMatches.push(kw.phrase);
      }
    }
    for (const kw of NON_URGENT_KEYWORDS) {
      if (matchesPhrase(combinedLower, kw.phrase)) {
        nonUrgentScore += kw.weight;
        nonUrgentMatches.push(kw.phrase);
      }
    }

    // Score IMPORTANCE
    let highImpScore = 0;
    let lowImpScore = 0;
    let hasCriticalKeyword = false;
    let hasEliminateKeyword = false;
    let hasDelegateKeyword = false;
    const highImpMatches = [];
    const lowImpMatches = [];

    for (const kw of HIGH_IMPORTANCE_KEYWORDS) {
      if (matchesPhrase(combinedLower, kw.phrase)) {
        highImpScore += kw.weight;
        highImpMatches.push(kw.phrase);
        if (kw.critical) hasCriticalKeyword = true;
      }
    }
    for (const kw of DELEGATE_LOW_IMPACT_KEYWORDS) {
      if (matchesPhrase(combinedLower, kw.phrase)) {
        lowImpScore += kw.weight;
        hasDelegateKeyword = true;
        lowImpMatches.push(kw.phrase);
      }
    }
    for (const kw of ELIMINATE_KEYWORDS) {
      if (matchesPhrase(combinedLower, kw.phrase)) {
        lowImpScore += kw.weight;
        hasEliminateKeyword = true;
        lowImpMatches.push(kw.phrase);
      }
    }

    // Special check: eliminate keyword with an explicit non-academic leisure context
    const isClearLeisureEliminate = hasEliminateKeyword && highImpScore === 0;

    // Resolve Urgency + confidence
    let urgent = null;
    let suggestedUrgent = null;
    let urgencyConfidence = 'low';
    let urgencyReason = '';

    if (deadline.hasClearDeadline) {
      if (deadline.isBorderline && urgentScore === 0 && nonUrgentScore === 0) {
        suggestedUrgent = deadline.urgencyByDeadline;
        urgencyConfidence = 'low';
        urgencyReason = deadline.reason + ' (borderline timing — please confirm)';
      } else {
        urgent = deadline.urgencyByDeadline;
        suggestedUrgent = deadline.urgencyByDeadline;
        urgencyConfidence = 'high';
        urgencyReason = deadline.reason;
      }
    } else if (urgentScore >= 2.5 && nonUrgentScore === 0) {
      urgent = true;
      suggestedUrgent = true;
      urgencyConfidence = 'high';
      urgencyReason = 'Urgent cue: "' + urgentMatches[0] + '"';
    } else if (nonUrgentScore >= 2 && urgentScore === 0) {
      urgent = false;
      suggestedUrgent = false;
      urgencyConfidence = 'high';
      urgencyReason = 'Longer-term cue: "' + nonUrgentMatches[0] + '"';
    } else if (isClearLeisureEliminate && urgentScore === 0) {
      // Clearly non-urgent leisure / distraction / busywork with no deadline mentioned
      urgent = false;
      suggestedUrgent = false;
      urgencyConfidence = 'high';
      urgencyReason = 'No deadline; low-value distraction/busywork';
    } else if (urgentScore > 0 && nonUrgentScore > 0) {
      suggestedUrgent = urgentScore >= nonUrgentScore;
      urgencyConfidence = 'low';
      urgencyReason = 'Conflicting time cues ("' + urgentMatches[0] + '" vs "' + nonUrgentMatches[0] + '")';
    } else {
      // No deadline or clear time cue found!
      suggestedUrgent = hasDelegateKeyword && urgentScore > 0 ? true : (urgentScore > nonUrgentScore ? true : null);
      urgencyConfidence = 'low';
      urgencyReason = 'No deadline or urgency timeframe detected';
    }

    // Resolve Importance + confidence
    let important = null;
    let suggestedImportant = null;
    let importanceConfidence = 'low';
    let importanceReason = '';

    const impDiff = highImpScore - lowImpScore;

    if (highImpScore >= 2.4 && lowImpScore >= 2.4) {
      // Conflicting importance signals (e.g., "watch movie for film essay")
      suggestedImportant = highImpScore >= lowImpScore;
      importanceConfidence = 'low';
      importanceReason = 'Mixed importance cues ("' + highImpMatches[0] + '" vs "' + lowImpMatches[0] + '")';
    } else if (highImpScore >= 2.4 && impDiff >= 1.5) {
      important = true;
      suggestedImportant = true;
      importanceConfidence = 'high';
      importanceReason = 'Important cue: "' + highImpMatches[0] + '"';
    } else if (lowImpScore >= 2.2 && impDiff <= -1.5) {
      important = false;
      suggestedImportant = false;
      importanceConfidence = 'high';
      importanceReason = hasEliminateKeyword
        ? 'Low-impact cue: "' + lowImpMatches[0] + '"'
        : 'Routine/errand cue: "' + lowImpMatches[0] + '"';
    } else if (highImpScore > 0 || lowImpScore > 0) {
      suggestedImportant = highImpScore >= lowImpScore;
      importanceConfidence = 'low';
      importanceReason = 'Weak importance signal ("' + (highImpMatches[0] || lowImpMatches[0]) + '")';
    } else {
      // Generic task with no clear importance clues (e.g., "Email professor", "Call Alex", "Update notes")
      suggestedImportant = null;
      importanceConfidence = 'low';
      importanceReason = 'Unclear how important this task is to your goals';
    }

    // Determine if user confirmation is required
    const needsConfirmation = urgencyConfidence !== 'high' || importanceConfidence !== 'high';

    const finalUrgent = suggestedUrgent !== null ? suggestedUrgent : false;
    const finalImportant = suggestedImportant !== null ? suggestedImportant : true;
    const category = resolveQuadrant(finalUrgent, finalImportant);

    const priority =
      input.priorityOverride && input.priorityOverride !== 'auto'
        ? input.priorityOverride
        : derivePriority(category, hasCriticalKeyword, explicitTag);

    const reasonParts = [];
    if (urgencyReason) reasonParts.push(urgencyReason);
    if (importanceReason) reasonParts.push(importanceReason);

    let confirmationReason = '';
    if (needsConfirmation) {
      if (urgencyConfidence !== 'high' && importanceConfidence !== 'high') {
        confirmationReason = 'We could not confidently determine both the urgency and importance of this task. Please confirm below so it lands in the right quadrant.';
      } else if (urgencyConfidence !== 'high') {
        confirmationReason = 'We detected its importance (' + (suggestedImportant ? 'Important' : 'Low impact') + '), but ' + urgencyReason.toLowerCase() + '. Please confirm if it is due soon.';
      } else {
        confirmationReason = 'We detected its timing (' + (suggestedUrgent ? 'Urgent' : 'Not urgent') + '), but ' + importanceReason.toLowerCase() + '. Please confirm its importance.';
      }
    }

    return {
      category,
      priority,
      dueDate: deadline.dueDate,
      needsConfirmation,
      urgent: urgencyConfidence === 'high' ? urgent : null,
      important: importanceConfidence === 'high' ? important : null,
      suggestedUrgent: urgencyConfidence === 'high' ? urgent : suggestedUrgent,
      suggestedImportant: importanceConfidence === 'high' ? important : suggestedImportant,
      urgencyConfidence,
      importanceConfidence,
      reason: reasonParts.join(' · '),
      confirmationReason,
      deadlineReason: deadline.reason,
      urgencyReason,
      importanceReason,
      hasCriticalKeyword,
      source: 'auto',
    };
  }

  function getQuadrantLabel(cat) {
    switch (cat) {
      case 'do-first': return 'Do First (Urgent & Important)';
      case 'schedule': return 'Schedule (Important, Not Urgent)';
      case 'delegate': return 'Delegate (Urgent, Not Important)';
      case 'eliminate': return 'Eliminate (Neither)';
      default: return 'Schedule';
    }
  }

  function parseBulkInput(rawText) {
    if (!rawText || typeof rawText !== 'string') return [];
    const lines = rawText.split(/\r?\n/);
    const results = [];

    for (const rawLine of lines) {
      let line = rawLine.trim();
      if (!line) continue;

      // Strip leading markdown checkboxes, bullets, or numbering
      let completed = false;
      const checkboxMatch = line.match(/^[-*•]?\s*\[(x|X|\s)\]\s+(.*)$/);
      if (checkboxMatch) {
        completed = checkboxMatch[1].toLowerCase() === 'x';
        line = checkboxMatch[2].trim();
      } else {
        line = line
          .replace(/^(?:[-*•–—]+|\d+[.)]|[a-z][.)])\s+/i, '')
          .trim();
      }

      if (!line) continue;
      if (line.length > 200) {
        line = line.slice(0, 200).trim();
      }
      results.push({ title: line, completed });
    }

    return results;
  }

  function getSampleTasks(nowInput) {
    const now = nowInput ? new Date(nowInput) : new Date();
    const todayEvening = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 0, 0);
    const tomorrowMorning = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 10, 0, 0);
    const nextWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, 17, 0, 0);
    const inTwoWeeks = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14, 18, 0, 0);
    const todayAfternoon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 17, 30, 0);

    return [
      {
        title: 'Submit biology lab report tonight',
        notes: 'Include error analysis table and export as PDF.',
        dueDate: toLocalDateTimeInput(todayEvening),
        category: 'do-first',
        priority: 'high',
        completed: false,
        classificationSource: 'auto',
        classificationReason: 'Due tonight · Important cue: "lab report"',
      },
      {
        title: 'Study for calculus midterm tomorrow at 10 AM',
        notes: 'Focus on chapters 4–6 integration problems.',
        dueDate: toLocalDateTimeInput(tomorrowMorning),
        category: 'do-first',
        priority: 'high',
        completed: false,
        classificationSource: 'auto',
        classificationReason: 'Due tomorrow · Important cue: "midterm"',
      },
      {
        title: 'Draft summer internship resume next week',
        notes: 'Add latest semester capstone project.',
        dueDate: toLocalDateTimeInput(nextWeek),
        category: 'schedule',
        priority: 'high',
        completed: false,
        classificationSource: 'auto',
        classificationReason: 'Longer-term cue: "next week" · Important cue: "internship"',
      },
      {
        title: 'Outline history research paper next month',
        notes: 'Pick 5 peer-reviewed sources from library portal.',
        dueDate: toLocalDateTimeInput(inTwoWeeks),
        category: 'schedule',
        priority: 'medium',
        completed: true,
        classificationSource: 'auto',
        classificationReason: 'Longer-term cue: "next month" · Important cue: "research paper"',
      },
      {
        title: 'Print club flyers for today\'s campus booth',
        notes: 'Ask club treasurer if they can cover print run.',
        dueDate: toLocalDateTimeInput(todayAfternoon),
        category: 'delegate',
        priority: 'medium',
        completed: false,
        classificationSource: 'auto',
        classificationReason: 'Due today · Routine/errand cue: "print flyers"',
      },
      {
        title: 'Reply to survey & RSVP for dorm mixer tonight',
        notes: 'Takes 2 minutes — batch with afternoon messages.',
        dueDate: toLocalDateTimeInput(todayEvening),
        category: 'delegate',
        priority: 'low',
        completed: false,
        classificationSource: 'auto',
        classificationReason: 'Due tonight · Routine/errand cue: "rsvp"',
      },
      {
        title: 'Reorganize desktop wallpaper and old memes',
        notes: 'Definitely not needed during exam week.',
        dueDate: null,
        category: 'eliminate',
        priority: 'low',
        completed: false,
        classificationSource: 'auto',
        classificationReason: 'No deadline · Low-impact cue: "desktop wallpaper"',
      },
      {
        title: 'Binge random YouTube videos & scroll TikTok',
        notes: 'Save for after finals!',
        dueDate: null,
        category: 'eliminate',
        priority: 'low',
        completed: false,
        classificationSource: 'auto',
        classificationReason: 'No deadline · Low-impact cue: "tiktok"',
      },
    ];
  }

  function getExampleBulkList() {
    return [
      '- Submit physics assignment tonight',
      '- Start preparing scholarship application next month',
      '- Print club flyers for today\'s event',
      '- Scroll TikTok and watch random YouTube videos',
      '- Email professor',
      '- Finish group slides',
    ].join('\n');
  }

  ns.classifier = {
    classifyTask,
    extractDeadline,
    parseBulkInput,
    resolveQuadrant,
    derivePriority,
    getQuadrantLabel,
    getSampleTasks,
    getExampleBulkList,
    toLocalDateTimeInput,
  };
})(window.STP);
