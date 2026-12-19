# Smart To-Do Prioritizer

A modern, responsive **Eisenhower Matrix** web application built for students to turn an unorganized list of daily tasks into a clear, actionable plan.

Built with **HTML5, CSS3, and vanilla JavaScript**, with automatic **browser Local Storage** persistence and zero build dependencies—so it runs directly in any modern browser or on static hosting like GitHub Pages.

---

## Features

### Core Functionality
- **Single & Bulk Task Input:** Add tasks individually (with optional due date/time, priority override, quadrant override, and notes) or paste an unorganized multi-line list (bullets, numbering, and checkboxes are cleaned automatically).
- **Smart Eisenhower Classification:** Automatically evaluates task meaning, deadline cues (e.g., `today`, `tonight`, `tomorrow at 9 AM`, weekdays, `YYYY-MM-DD`, `Dec 22`, `next week/month`, `overdue`), and importance/errand/distraction keywords to classify tasks into:
  - **Do First (Q1):** Urgent & Important
  - **Schedule (Q2):** Important, Not Urgent
  - **Delegate (Q3):** Urgent, Not Important
  - **Eliminate (Q4):** Neither Urgent nor Important
- **Confidence-Based Confirmation:** When urgency, importance, or both cannot be determined confidently (e.g., `"Email professor"`, `"Study for exam"` without a deadline, `"Send file tonight"`, or conflicting cues), the app pauses and asks you to confirm via an interactive modal with a live quadrant preview instead of guessing.
- **Full Task Management:** Add, edit (including a **Re-analyze** button), delete (with **Undo** toast), and mark tasks complete/pending.
- **Manual Reclassification:** Drag and drop task cards between quadrants or use the per-card category dropdown.
- **Priority Labels:** `High`, `Medium`, and `Low` badges (auto-suggested and editable).
- **Dashboard Metrics:** Live **Total Tasks**, **Completed**, **Pending**, and **Completion %** with an animated circular progress ring.
- **Persistent Storage:** All tasks are validated and saved automatically under `smartTodoPrioritizer.v1` in browser `localStorage`.
- **Clear All with Confirmation:** Safe custom confirmation dialog displaying the exact count of tasks to remove, plus an **Undo** toast.

### Additional Features
- **Live Search:** Filter tasks instantly by title, notes, priority, or quadrant name.
- **Status, Priority & Sort Controls:** Filter by `All`, `Pending`, or `Completed` and by priority (`High`/`Medium`/`Low`), and sort by `Smart Order`, `Due Soonest`, `Highest Priority`, or `Newest First`.
- **Live Date & Time Display:** Always-visible local clock in the header.
- **Daily Progress Indicator:** Progress bar with encouraging status text scaled to completion percentage.
- **Completion Celebration:** Friendly banner with subtle confetti animation when all tasks are completed.
- **Sample Data Loader:** Load realistic student tasks across all four quadrants with one click, or insert an example bulk list that includes ambiguous items to try the confirmation workflow.
- **Responsive & Accessible:** Adapts cleanly across desktop, tablet, and mobile viewports with keyboard focus rings, Escape-key modal dismissal, semantic landmarks, and safe HTML escaping.

---

## Project Structure

```text
smart-todo-prioritizer/
├── index.html          # Main dashboard layout, Eisenhower Matrix, and modals
├── css/
│   └── styles.css      # Design system, quadrant themes, animations, responsive rules
├── js/
│   ├── storage.js      # Safe Local Storage wrapper and task schema sanitization
│   ├── classifier.js   # Deadline extractor, semantic scorer, and bulk list parser
│   ├── ui.js           # Safe HTML card rendering, due-date formatting, toasts, confetti
│   └── app.js          # App state, events, drag-and-drop, modals, and live clock
├── .env.example        # Placeholder environment config (no secrets required)
├── .gitignore          # Excludes node_modules, build outputs, .env, logs, OS files
└── README.md           # Project documentation
```

---

## Getting Started

### Option 1: Open Directly in a Browser
Because the application uses modular classic scripts with zero build step, you can simply open `index.html` in Chrome, Edge, Firefox, or Safari.

### Option 2: Run with a Local Static Server
If you prefer serving over `http://localhost`:

```bash
# Using Python 3
python -m http.server 8000

# Or using Node.js (npx)
npx serve .
```

Then visit `http://localhost:8000` (or the port printed by `serve`).

---

## Environment Variables

This client-side version requires **no environment variables, API keys, or secrets** to run.  
A `.env.example` file is included as a template in case you extend the project with a backend API or external classification service in the future. Never commit real `.env` files or secrets to Git.

---

## How Classification Works

1. **Deadline Extraction:** Reads either the optional `Due date & time` input or natural-language dates/times inside the task text (relative phrases like `in 2 hours`, `today`, `tonight`, `tomorrow`, weekdays, ISO dates, and month-day formats). Tasks due within ~48 hours are treated as urgent.
2. **Semantic Meaning & Importance:** Matches high-impact student cues (`exam`, `midterm`, `lab report`, `assignment`, `thesis`, `scholarship`, `internship`, `tuition`, `doctor`, etc.), routine delegate-able errands (`print flyers`, `order pizza`, `rsvp`, `return library book`, etc.), and low-impact distractions (`tiktok`, `youtube`, `desktop wallpaper`, `memes`, etc.).
3. **Uncertainty Handling:** If a task lacks clear timing/importance signals, sits on a borderline deadline, or has conflicting cues (e.g., leisure keyword + academic keyword), the app flags it with `needsConfirmation: true` and asks you to choose **Urgent?** and **Important?** before adding it.

---

## Verification Summary

Tested end-to-end in headless Chrome:
- **Classifier & Storage Suite:** 23/23 passing (all four quadrants, natural-language & picker deadlines, weekday resolution, conflict detection, ambiguous prompts, bulk parsing, sanitization, XSS escaping).
- **Interactive UI End-to-End Suite:** 32/32 passing (validation, confirmation modal queue, bulk paste, drag/dropdown reclassification, search & filters, 100% completion celebration, edit modal, `localStorage` persistence, Clear All + Undo, delete + Undo).
- **Responsive Check:** Verified rendered desktop (`1280px`), modal dialog, and mobile (`390px`) layouts with zero horizontal overflow.

---

## License

MIT License — free to use, modify, and share for learning and productivity.
