const STORAGE_KEYS = [
    "todoItems",
    "userPreferences",
    "completedLists",
    "theme",
    "soundsEnabled",
    "selectedLightBackground",
    "selectedDarkBackground",
    "notificationAlertShown",
];
const LEGACY_KEYS = ["pomodoroTimerState", "itemTimerState", "taskTimers"];
const POMODORO_PHASES = ["idle", "focus", "break"];
const BACKGROUNDS = {
    light: [
        "leaves",
        "pink-flowers",
        "watercolor",
        "blue-snow",
        "canadian-dollar",
        "double-bubble",
        "sun",
        "moroccan-flower",
        "cork-board",
        "paisley",
        "restaurant",
        "p6",
        "pixel-heart",
        "oriental",
        "full-bloom",
        "xmas",
    ],
    dark: [
        "leaves_dark",
        "moroccan-flower-dark",
        "double-bubble-dark",
        "circle-blues",
        "vintage-wallpaper",
        "hotel-wallpaper-black",
        "diagonal-squares",
        "wheat",
        "christmas-black",
        "denim",
        "oriental-tiles",
        "dark-paths",
        "dark-grey-terrazzo",
        "stars",
        "pool_table",
        "carbon_fibre",
    ],
};

const alarmSound = new Audio("assets/audio/gong.mp3");
const completionSound = new Audio("assets/audio/completion.mp3");

const $ = id => document.getElementById(id);
const itemInput = $("itemInput");
const pasteBtn = $("pasteBtn");
const addItemBtn = $("addItemBtn");
const listView = $("listView");
const focusView = $("focusView");
const focusTaskName = $("focusTaskName");
const focusProgressText = $("focusProgressText");
const focusProgressBar = $("focusProgressBar");
const focusProgressFill = $("focusProgressFill");
const taskElapsedValue = $("taskElapsedValue");
const timerContainer = $("timerContainer");
const phaseLabel = $("phaseLabel");
const ringProgress = $("ringProgress");
const controls = $("controls");
const pasteDropdown = $("pasteDropdown");
const pasteInput = $("pasteInput");
const editBtn = $("editBtn");
const todoList = $("todoList");
const goBtn = $("goBtn");
const doneBtn = $("doneBtn");
const prevBtn = $("prevBtn");
const nextBtn = $("nextBtn");
const completedTasksContainer = $("completedTasksContainer");
const clearCompletedBtn = $("clearCompletedBtn");
const strictModeCheckbox = $("strictModeCheckbox");
const darkModeToggle = $("darkModeToggle");
const soundsToggle = $("soundsToggle");
const logo = $("logo");
const pomodoroCheckbox = $("pomodoroCheckbox");
const pomodoroSettings = $("pomodoroSettings");
const focusDurationInput = $("focusDuration");
const shortBreakDurationInput = $("shortBreakDuration");
const longBreakDurationInput = $("longBreakDuration");
const autoStartCheckbox = $("autoStartNextPomodoro");
const autoSwitchCheckbox = $("autoSwitchToNextTask");
const timerDisplay = $("timerDisplay");
const takeBreakBtn = $("takeBreakBtn");
const backgroundSelector = $("backgroundSelector");
const exportBtn = $("exportBtn");
const importBtn = $("importBtn");
const importInput = $("importInput");

const DURATION_DEFAULTS = new Map([
    [focusDurationInput, 25],
    [shortBreakDurationInput, 5],
    [longBreakDurationInput, 15],
]);

const RING_CIRCUMFERENCE = 2 * Math.PI * 54;
const RING_CAP = 4;
const baseTitle = document.title;
const pageLoadedAt = Date.now();
let items = [];
let completedLists = [];
let focusMode = false;
let currentTaskId = null;
let trackedTaskId = null;
let trackingSince = null;
let pomo = newPomodoroState();
let storageLocked = false;

// ---------------------------------------------------------- storage

function newPomodoroState() {
    return { phase: "idle", endTime: null, paused: null, duration: null, ended: false, breaks: 0 };
}

function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function readJSON(key, fallback) {
    try {
        const value = JSON.parse(localStorage.getItem(key));
        return value ?? fallback;
    } catch {
        return fallback;
    }
}

function readDuration(input) {
    const value = parseInt(input.value, 10);
    return value >= 1 ? value : DURATION_DEFAULTS.get(input);
}

function saveState() {
    if (storageLocked) return;
    const userPreferences = {
        strictMode: strictModeCheckbox.checked,
        pomodoro: pomodoroCheckbox.checked,
        focus: readDuration(focusDurationInput),
        short: readDuration(shortBreakDurationInput),
        long: readDuration(longBreakDurationInput),
        autoStart: autoStartCheckbox.checked,
        autoSwitch: autoSwitchCheckbox.checked,
        focusMode: focusMode,
        currentTaskId: currentTaskId,
        pomodoroState: pomo,
    };
    localStorage.setItem("todoItems", JSON.stringify(items));
    localStorage.setItem("userPreferences", JSON.stringify(userPreferences));
}

function saveCompletedLists() {
    if (storageLocked) return;
    localStorage.setItem("completedLists", JSON.stringify(completedLists));
}

function loadState() {
    const prefs = readJSON("userPreferences", {});
    const legacyTimers = new Map(Array.isArray(prefs.taskTimers) ? prefs.taskTimers : []);
    const savedItems = readJSON("todoItems", []);

    items = (Array.isArray(savedItems) ? savedItems : [])
        .map((item, index) => ({
            id: item?.id || newId(),
            text: typeof item?.text === "string" ? item.text.trim() : "",
            done: !!item?.done,
            time: Number(item?.time ?? legacyTimers.get(index)) || 0,
        }))
        .filter(item => item.text);

    strictModeCheckbox.checked = !!prefs.strictMode;
    pomodoroCheckbox.checked = !!prefs.pomodoro;
    focusDurationInput.value = prefs.focus || 25;
    shortBreakDurationInput.value = prefs.short || 5;
    longBreakDurationInput.value = prefs.long || 15;
    autoStartCheckbox.checked = !!prefs.autoStart;
    autoSwitchCheckbox.checked = !!prefs.autoSwitch;
    focusMode = !!prefs.focusMode;

    currentTaskId = prefs.currentTaskId
        ?? items.find(item => item.text === prefs.currentTask)?.id
        ?? null;

    const saved = prefs.pomodoroState;
    if (saved && POMODORO_PHASES.includes(saved.phase)) {
        pomo = {
            phase: saved.phase,
            endTime: Number.isFinite(saved.endTime) ? saved.endTime : null,
            paused: Number.isFinite(saved.paused) ? saved.paused : null,
            duration: Number.isFinite(saved.duration) ? saved.duration : null,
            ended: !!saved.ended,
            breaks: Number(saved.breaks) || 0,
        };
    } else {
        pomo = legacyPomodoroState(prefs);
    }

    const savedCompleted = readJSON("completedLists", []);
    completedLists = (Array.isArray(savedCompleted) ? savedCompleted : [])
        .filter(list => list && Array.isArray(list.tasks));

    LEGACY_KEYS.forEach(key => localStorage.removeItem(key));
}

function legacyPomodoroState(prefs) {
    const state = newPomodoroState();
    state.breaks = Number(prefs.breakClicks) || 0;
    const remaining = Math.round(readJSON("pomodoroTimerState", {})?.remainingTime);
    if (prefs.isFocusActive && remaining > 0) {
        state.phase = "focus";
        state.paused = remaining;
    } else if (prefs.isBreakActive) {
        state.phase = "break";
        if (remaining > 0) {
            state.paused = remaining;
        } else {
            state.ended = true;
        }
    }
    return state;
}

// ---------------------------------------------------------- list

function findItem(id) {
    return items.find(item => item.id === id) || null;
}

function findListItem(id) {
    return todoList.querySelector(`li[data-id="${CSS.escape(id)}"]`);
}

function createIconButton(className, label, text) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `icon-btn ${className}`;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.textContent = text;
    return button;
}

function createListItem(item) {
    const listItem = document.createElement("li");
    listItem.dataset.id = item.id;
    listItem.classList.toggle("done", item.done);

    const handle = document.createElement("span");
    handle.className = "handle";
    handle.tabIndex = 0;
    handle.setAttribute("role", "button");
    handle.setAttribute("aria-label", "Reorder task: use the up and down arrow keys");
    handle.innerHTML = "<i class='fas fa-arrows-alt' aria-hidden='true'></i>";
    handle.addEventListener("keydown", event => {
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            moveListItem(listItem, event.key === "ArrowUp" ? -1 : 1);
        }
    });

    const number = document.createElement("span");
    number.className = "number";

    const text = document.createElement("span");
    text.className = "text";
    text.textContent = item.text;

    const editButton = createIconButton("edit-text-btn", "Rename task", "✏️");
    editButton.addEventListener("click", () => enterEditMode(listItem));

    const deleteButton = createIconButton("todo-delete-btn", "Delete task", "✖");
    deleteButton.addEventListener("click", () => deleteItem(item.id));

    listItem.append(handle, number, text, editButton, deleteButton);
    return listItem;
}

function renderList() {
    todoList.replaceChildren(...items.map(createListItem));
    updateNumbers();
}

function updateNumbers() {
    Array.from(todoList.children).forEach((listItem, index) => {
        listItem.querySelector(".number").textContent = `${index + 1}.`;
    });
}

function syncOrderFromDom() {
    const order = Array.from(todoList.children).map(listItem => listItem.dataset.id);
    items.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    updateNumbers();
    saveState();
}

function moveListItem(listItem, delta) {
    if (delta < 0 && listItem.previousElementSibling) {
        todoList.insertBefore(listItem, listItem.previousElementSibling);
    } else if (delta > 0 && listItem.nextElementSibling) {
        todoList.insertBefore(listItem.nextElementSibling, listItem);
    } else {
        return;
    }
    listItem.querySelector(".handle").focus();
    syncOrderFromDom();
}

function addItem(text) {
    const trimmed = text.trim();
    if (!trimmed) return false;
    const item = { id: newId(), text: trimmed, done: false, time: 0 };
    items.push(item);
    todoList.appendChild(createListItem(item));
    updateNumbers();
    updateGoButton();
    saveState();
    return true;
}

function addFromInput() {
    if (addItem(itemInput.value)) {
        itemInput.value = "";
    }
}

function deleteItem(id) {
    items = items.filter(item => item.id !== id);
    findListItem(id)?.remove();
    if (currentTaskId === id) currentTaskId = null;
    updateNumbers();
    updateGoButton();
    saveState();
}

function enterEditMode(listItem) {
    const item = findItem(listItem.dataset.id);
    const textSpan = listItem.querySelector(".text");
    if (!item || !textSpan) return;

    const editInput = document.createElement("input");
    editInput.type = "text";
    editInput.className = "edit-text-input";
    editInput.value = item.text;
    editInput.setAttribute("aria-label", "Task name");

    const saveButton = createIconButton("save-btn", "Save task name", "✔️");
    saveButton.addEventListener("click", () => saveEdit(listItem));

    editInput.addEventListener("keydown", event => {
        if (event.key === "Enter") saveEdit(listItem);
        if (event.key === "Escape") saveEdit(listItem, false);
    });

    textSpan.replaceWith(editInput);
    editInput.after(saveButton);
    listItem.querySelector(".edit-text-btn").classList.add("hiddenItemElement");
    editInput.focus();
}

function saveEdit(listItem, keep = true) {
    const item = findItem(listItem.dataset.id);
    const editInput = listItem.querySelector(".edit-text-input");
    if (!item || !editInput) return;

    const newText = editInput.value.trim();
    if (keep && newText) {
        item.text = newText;
        saveState();
    }

    const textSpan = document.createElement("span");
    textSpan.className = "text";
    textSpan.textContent = item.text;
    editInput.replaceWith(textSpan);
    listItem.querySelector(".save-btn")?.remove();
    listItem.querySelector(".edit-text-btn").classList.remove("hiddenItemElement");
}

function commitOpenEdits() {
    todoList.querySelectorAll(".edit-text-input").forEach(input => saveEdit(input.closest("li")));
}

function updateGoButton() {
    goBtn.style.display = !focusMode && items.length > 0 ? "block" : "none";
}

// ---------------------------------------------------------- paste

function showPasteDropdown() {
    pasteDropdown.style.display = "block";
    pasteInput.focus();
}

function hidePasteDropdown() {
    pasteDropdown.style.display = "none";
    pasteInput.value = "";
}

function savePastedTasks() {
    pasteInput.value.split("\n").forEach(line => addItem(line));
    hidePasteDropdown();
}

// ---------------------------------------------------------- focus mode

function currentItem() {
    return findItem(currentTaskId);
}

function firstUncompleted() {
    return items.find(item => !item.done) || null;
}

function findUncompleted(direction) {
    const start = items.findIndex(item => item.id === currentTaskId);
    for (let step = 1; step < items.length; step++) {
        const candidate = items[(start + direction * step + items.length * step) % items.length];
        if (!candidate.done) return candidate;
    }
    return null;
}

function setCurrentTask(id) {
    currentTaskId = id;
    renderFocusTask();
}

function renderFocusTask() {
    const item = currentItem();
    const doneCount = items.filter(entry => entry.done).length;
    focusTaskName.textContent = item ? item.text : "";
    focusProgressText.textContent = `${doneCount} of ${items.length} done`;
    focusProgressFill.style.width = items.length ? `${(doneCount / items.length) * 100}%` : "0";
    focusProgressBar.setAttribute("aria-valuemax", String(items.length));
    focusProgressBar.setAttribute("aria-valuenow", String(doneCount));
    taskElapsedValue.textContent = formatDuration(item ? item.time : 0);
}

function startFocusMode() {
    commitOpenEdits();
    hidePasteDropdown();
    collapseCompletedLists();

    const first = firstUncompleted();
    if (!first) {
        if (items.length > 0) completeList();
        return;
    }

    ensureNotificationPermission();
    focusMode = true;
    setCurrentTask(first.id);

    if (pomodoroCheckbox.checked) {
        if (pomo.phase === "idle") {
            startPhase("focus", readDuration(focusDurationInput) * 60);
        } else if (pomo.paused !== null) {
            pomo.endTime = Date.now() + pomo.paused * 1000;
            pomo.paused = null;
            playSound(alarmSound);
        }
    } else {
        pomo = newPomodoroState();
    }

    syncTracking();
    applyFocusUI();
    saveState();
}

function resumeFocusMode() {
    const current = currentItem();
    const next = current && !current.done ? current : firstUncompleted();
    if (!next) {
        focusMode = false;
        return;
    }
    setCurrentTask(next.id);

    if (pomodoroCheckbox.checked) {
        if (pomo.phase === "idle") {
            startPhase("focus", readDuration(focusDurationInput) * 60, Date.now(), { sound: false });
        } else if (pomo.paused !== null) {
            pomo.endTime = Date.now() + pomo.paused * 1000;
            pomo.paused = null;
        }
    } else {
        pomo = newPomodoroState();
    }
    syncTracking();
}

function exitFocusMode() {
    syncTracking();
    if (pomo.endTime !== null) {
        pomo.paused = remainingSeconds();
        pomo.endTime = null;
    }
    focusMode = false;
    syncTracking();
    applyFocusUI();
    saveState();
}

function markAsDoneAndNext() {
    const current = currentItem();
    if (!current) return;
    syncTracking();
    current.done = true;
    findListItem(current.id)?.classList.add("done");

    const next = findUncompleted(1);
    if (next) {
        setCurrentTask(next.id);
        syncTracking();
        saveState();
    } else {
        completeList();
    }
}

function goToTask(direction) {
    const target = findUncompleted(direction);
    if (!target) return;
    syncTracking();
    setCurrentTask(target.id);
    syncTracking();
    saveState();
}

function applyFocusUI() {
    const pomodoroOn = pomodoroCheckbox.checked;
    const onBreak = pomodoroOn && pomo.phase === "break";

    document.querySelectorAll(".hiddenWhenFocused").forEach(element => {
        element.classList.toggle("hidden", focusMode);
    });
    listView.hidden = focusMode;
    focusView.hidden = !focusMode;
    controls.classList.toggle("strict", strictModeCheckbox.checked);
    updateGoButton();

    if (focusMode) {
        const navDisplay = strictModeCheckbox.checked ? "none" : "block";
        prevBtn.style.display = navDisplay;
        nextBtn.style.display = navDisplay;
        doneBtn.style.display = "block";
    } else {
        prevBtn.style.display = "none";
        nextBtn.style.display = "none";
        doneBtn.style.display = "none";
    }
    [prevBtn, doneBtn, nextBtn].forEach(button => {
        button.style.visibility = onBreak ? "hidden" : "visible";
    });

    timerContainer.hidden = !(focusMode && pomodoroOn);
    timerContainer.classList.toggle("on-break", onBreak);
    takeBreakBtn.textContent = pomo.phase === "focus" ? "Take a Break" : "Start Next Pomodoro";
    phaseLabel.textContent = phaseName();
    renderFocusTask();
    updateTimerDisplay();
}

function phaseName() {
    if (pomo.phase === "focus") return "Focus";
    if (pomo.phase !== "break") return "";
    if (pomo.ended) return "Break over";
    return pomo.breaks % 4 === 0 ? "Long break" : "Short break";
}

function updatePageTitle(now = Date.now()) {
    if (!focusMode) {
        document.title = baseTitle;
        return;
    }
    const task = currentItem()?.text || "";
    if (!pomodoroCheckbox.checked) {
        document.title = `${task} · Planiteer`;
    } else if (pomo.phase === "break") {
        document.title = pomo.ended ? `Break over · ${task}` : `${formatDuration(remainingSeconds(now))} · Break`;
    } else {
        document.title = `${formatDuration(remainingSeconds(now))} · ${task}`;
    }
}

function completeList() {
    focusMode = false;
    syncTracking();

    const tasks = items.map(item => ({ name: item.text, timeSpent: item.time }));
    const completedListData = {
        timestamp: new Date().toLocaleString(),
        tasks: tasks,
        totalTime: tasks.reduce((total, task) => total + task.timeSpent, 0),
    };
    completedLists.push(completedListData);
    saveCompletedLists();
    completedTasksContainer.appendChild(createCompletedListElement(completedListData));
    updateClearButton();

    items = [];
    currentTaskId = null;
    pomo = newPomodoroState();
    renderList();
    applyFocusUI();
    saveState();

    notify("To-do list complete!");
    playSound(completionSound);
    setOffFireworks();
}

// ---------------------------------------------------------- time tracking

function isTracking() {
    if (!focusMode || !currentItem()) return false;
    if (!pomodoroCheckbox.checked) return true;
    return pomo.phase === "focus" && pomo.endTime !== null;
}

function syncTracking(now = Date.now()) {
    if (trackingSince !== null) {
        const tracked = findItem(trackedTaskId);
        if (tracked) tracked.time += Math.max(0, now - trackingSince) / 1000;
    }
    if (isTracking()) {
        trackingSince = Math.max(now, pageLoadedAt);
        trackedTaskId = currentTaskId;
    } else {
        trackingSince = null;
        trackedTaskId = null;
    }
}

// ---------------------------------------------------------- pomodoro

function remainingSeconds(now = Date.now()) {
    if (pomo.endTime !== null) return Math.max(0, Math.ceil((pomo.endTime - now) / 1000));
    return pomo.paused ?? 0;
}

function breakSeconds() {
    const input = pomo.breaks % 4 === 0 ? longBreakDurationInput : shortBreakDurationInput;
    return readDuration(input) * 60;
}

function startPhase(phase, seconds, startAt = Date.now(), { sound = true, switchTask = false } = {}) {
    pomo.phase = phase;
    pomo.endTime = startAt + seconds * 1000;
    pomo.paused = null;
    pomo.duration = seconds;
    pomo.ended = false;
    if (switchTask) {
        const next = findUncompleted(1);
        if (next) setCurrentTask(next.id);
    }
    syncTracking(startAt);
    if (sound) playSound(alarmSound);
    applyFocusUI();
    saveState();
}

function handlePhaseEnd(now) {
    const endedAt = pomo.endTime;
    const silent = now - endedAt > 60000;

    if (pomo.phase === "focus") {
        pomo.breaks++;
        startPhase("break", breakSeconds(), endedAt, { sound: !silent });
        if (!silent) notify("Time to take a break...", { requireInteraction: true });
        return;
    }

    if (autoStartCheckbox.checked) {
        startPhase("focus", readDuration(focusDurationInput) * 60, endedAt, {
            sound: !silent,
            switchTask: autoSwitchCheckbox.checked,
        });
    } else {
        pomo.endTime = null;
        pomo.ended = true;
        syncTracking(endedAt);
        if (!silent) playSound(alarmSound);
        applyFocusUI();
        saveState();
    }
    if (!silent) {
        const taskName = currentItem()?.text || "";
        notify(`Time to start the next pomodoro (${taskName})`, { requireInteraction: true });
    }
}

function takeBreakOrResume() {
    if (pomo.phase === "focus") {
        pomo.breaks++;
        startPhase("break", breakSeconds(), Date.now(), { sound: false });
    } else {
        startPhase("focus", readDuration(focusDurationInput) * 60, Date.now(), {
            switchTask: autoSwitchCheckbox.checked,
        });
    }
}

function phaseDuration() {
    if (pomo.duration) return pomo.duration;
    return pomo.phase === "break" ? breakSeconds() : readDuration(focusDurationInput) * 60;
}

function updateTimerDisplay(now = Date.now()) {
    const seconds = remainingSeconds(now);
    timerDisplay.textContent = formatDuration(seconds);
    const fraction = Math.min(1, seconds / phaseDuration());
    const arc = Math.max(0, RING_CIRCUMFERENCE * fraction - 2 * RING_CAP);
    ringProgress.style.strokeDasharray = `${arc} ${RING_CIRCUMFERENCE}`;
    ringProgress.style.strokeDashoffset = String(-RING_CAP);
    ringProgress.style.opacity = fraction > 0 ? "1" : "0";
    updatePageTitle(now);
}

function tick() {
    const now = Date.now();
    if (focusMode && pomodoroCheckbox.checked) {
        while (pomo.endTime !== null && now >= pomo.endTime) {
            handlePhaseEnd(now);
        }
    }
    if (trackingSince !== null) {
        syncTracking(now);
    }
    if (focusMode) {
        updateTimerDisplay(now);
        taskElapsedValue.textContent = formatDuration(currentItem()?.time || 0);
        saveState();
    }
}

// ---------------------------------------------------------- completed lists

function formatDuration(seconds) {
    const total = Math.max(0, Math.round(seconds));
    const hours = Math.floor(total / 3600);
    const mins = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
    const secs = String(total % 60).padStart(2, "0");
    return hours > 0 ? `${hours}:${mins}:${secs}` : `${mins}:${secs}`;
}

function createSpan(className, text) {
    const span = document.createElement("span");
    span.className = className;
    span.textContent = text;
    return span;
}

function createTaskRow(name, time, maxTime, extraClass) {
    const row = document.createElement("div");
    row.className = extraClass ? `task-row ${extraClass}` : "task-row";
    const bar = document.createElement("span");
    if (maxTime !== null) {
        bar.className = "task-bar";
        const fill = createSpan("task-bar-fill", "");
        fill.style.width = maxTime > 0 ? `${(time / maxTime) * 100}%` : "0";
        bar.appendChild(fill);
    }
    row.append(createSpan("task-name", name), bar, createSpan("task-time", formatDuration(time)));
    return row;
}

function createCompletedListElement(completedListData) {
    const tasks = completedListData.tasks;
    const times = tasks.map(task => Number(task.timeSpent) || 0);
    const totalTime = Number(completedListData.totalTime) || times.reduce((a, b) => a + b, 0);
    const maxTime = Math.max(0, ...times);

    const entry = document.createElement("div");
    entry.className = "completed-entry";

    const header = document.createElement("div");
    header.className = "completed-list";

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "completed-toggle";
    toggle.setAttribute("aria-expanded", "false");
    const taskWord = tasks.length === 1 ? "task" : "tasks";
    toggle.append(
        createSpan("completed-date", completedListData.timestamp),
        createSpan("completed-meta", `${tasks.length} ${taskWord} · ${formatDuration(totalTime)}`),
    );

    const deleteButton = createIconButton("completed-delete-btn", "Delete completed list", "✖");

    const details = document.createElement("div");
    details.className = "completed-items";
    tasks.forEach((task, index) => {
        details.appendChild(createTaskRow(`${index + 1}. ${task.name}`, times[index], maxTime));
    });
    details.appendChild(createTaskRow("Total time", totalTime, null, "task-total"));

    toggle.addEventListener("click", () => {
        const open = toggle.getAttribute("aria-expanded") !== "true";
        toggle.setAttribute("aria-expanded", String(open));
        details.style.display = open ? "block" : "none";
    });

    deleteButton.addEventListener("click", () => {
        completedLists = completedLists.filter(list => list !== completedListData);
        saveCompletedLists();
        entry.remove();
        updateClearButton();
    });

    header.append(toggle, deleteButton);
    entry.append(header, details);
    return entry;
}

function renderCompletedLists() {
    completedTasksContainer.replaceChildren(...completedLists.map(createCompletedListElement));
    updateClearButton();
}

function collapseCompletedLists() {
    completedTasksContainer.querySelectorAll(".completed-toggle").forEach(toggle => {
        toggle.setAttribute("aria-expanded", "false");
    });
    completedTasksContainer.querySelectorAll(".completed-items").forEach(details => {
        details.style.display = "none";
    });
}

function updateClearButton() {
    clearCompletedBtn.style.display = completedLists.length > 0 ? "block" : "none";
}

function deleteAllCompletedItems() {
    if (!confirm("Delete all completed lists? This cannot be undone.")) return;
    completedLists = [];
    localStorage.removeItem("completedLists");
    renderCompletedLists();
}

// ---------------------------------------------------------- export / import

function exportData() {
    saveState();
    const data = {};
    STORAGE_KEYS.forEach(key => {
        const value = localStorage.getItem(key);
        if (value !== null) data[key] = value;
    });
    const backup = { app: "planiteer", version: 1, exportedAt: new Date().toISOString(), data: data };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `planiteer-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function parseBackup(text) {
    const backup = JSON.parse(text);
    if (backup?.app !== "planiteer" || typeof backup.data !== "object" || backup.data === null) {
        throw new Error("Not a Planiteer backup file.");
    }
    const entries = Object.entries(backup.data).filter(([key]) => STORAGE_KEYS.includes(key));
    entries.forEach(([key, value]) => {
        if (typeof value !== "string") throw new Error(`Invalid value for ${key}.`);
        if (["todoItems", "userPreferences", "completedLists"].includes(key)) JSON.parse(value);
    });
    return entries;
}

async function importData(file) {
    let entries;
    try {
        entries = parseBackup(await file.text());
    } catch (error) {
        alert(`Could not import this file: ${error.message}`);
        return;
    }
    if (!confirm("Replace your current lists, history and settings with this backup?")) return;

    storageLocked = true;
    STORAGE_KEYS.concat(LEGACY_KEYS).forEach(key => localStorage.removeItem(key));
    entries.forEach(([key, value]) => localStorage.setItem(key, value));
    location.reload();
}

// ---------------------------------------------------------- notifications & sound

function ensureNotificationPermission() {
    if (!("Notification" in window)) return;
    if (Notification.permission === "denied") {
        handleNotificationDenial();
    } else if (Notification.permission === "default") {
        try {
            Promise.resolve(Notification.requestPermission())
                .then(permission => {
                    if (permission === "denied") handleNotificationDenial();
                })
                .catch(() => {});
        } catch {
            return;
        }
    }
}

function handleNotificationDenial() {
    if (!localStorage.getItem("notificationAlertShown")) {
        alert("The popup notification is blocked by the browser. "
            + "Please allow it by clicking the bell icon on the URL bar.");
        localStorage.setItem("notificationAlertShown", "true");
    }
}

function notify(body, options = {}) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    try {
        const notification = new Notification("Planiteer", {
            body: body,
            icon: "assets/images/favicon.ico",
            ...options,
        });
        notification.onclick = event => {
            event.preventDefault();
            window.focus();
        };
    } catch (error) {
        console.warn("Notification not shown:", error);
    }
}

function playSound(sound) {
    if (!soundsToggle.checked) return;
    sound.currentTime = 0;
    sound.play().catch(error => console.warn("Failed to play sound:", error));
}

function setOffFireworks() {
    if (typeof confetti !== "function") return;
    const duration = 3000;
    const animationEnd = Date.now() + duration;
    const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };
    const randomInRange = (min, max) => Math.random() * (max - min) + min;

    const interval = setInterval(() => {
        const timeLeft = animationEnd - Date.now();
        if (timeLeft <= 0) {
            clearInterval(interval);
            return;
        }
        const particleCount = 50 * (timeLeft / duration);
        confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } });
        confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } });
    }, 250);
}

// ---------------------------------------------------------- layout & theme

function applyTheme(theme) {
    const dark = theme === "dark";
    document.body.classList.toggle("dark-theme", dark);
    darkModeToggle.checked = dark;
    logo.src = dark ? "assets/images/planiteer_light.webp" : "assets/images/planiteer.webp";
    setBackground(theme);
}

function backgroundStorageKey(theme) {
    return theme === "dark" ? "selectedDarkBackground" : "selectedLightBackground";
}

function showBackground(name) {
    document.body.style.backgroundImage = `url('assets/images/backgrounds/${name}.webp')`;
}

function setBackground(theme) {
    const names = [...(theme === "dark" ? BACKGROUNDS.dark : BACKGROUNDS.light)].sort();
    backgroundSelector.replaceChildren(...names.map(name => new Option(name, name)));

    const saved = localStorage.getItem(backgroundStorageKey(theme));
    const selected = names.includes(saved) ? saved : (theme === "dark" ? "leaves_dark" : "leaves");
    backgroundSelector.value = selected;
    showBackground(selected);
}

// ---------------------------------------------------------- events

itemInput.addEventListener("keydown", event => {
    if (event.key === "Enter") addFromInput();
});
addItemBtn.addEventListener("click", addFromInput);
pasteBtn.addEventListener("click", showPasteDropdown);
$("saveTasksBtn").addEventListener("click", savePastedTasks);
$("cancelPasteBtn").addEventListener("click", hidePasteDropdown);

goBtn.addEventListener("click", startFocusMode);
editBtn.addEventListener("click", exitFocusMode);
doneBtn.addEventListener("click", markAsDoneAndNext);
prevBtn.addEventListener("click", () => goToTask(-1));
nextBtn.addEventListener("click", () => goToTask(1));
takeBreakBtn.addEventListener("click", takeBreakOrResume);
clearCompletedBtn.addEventListener("click", deleteAllCompletedItems);
exportBtn.addEventListener("click", exportData);
importBtn.addEventListener("click", () => importInput.click());
importInput.addEventListener("change", () => {
    const file = importInput.files[0];
    importInput.value = "";
    if (file) importData(file);
});

darkModeToggle.addEventListener("change", () => {
    const theme = darkModeToggle.checked ? "dark" : "light";
    localStorage.setItem("theme", theme);
    applyTheme(theme);
});

soundsToggle.addEventListener("change", () => {
    localStorage.setItem("soundsEnabled", soundsToggle.checked);
});

backgroundSelector.addEventListener("change", () => {
    const theme = darkModeToggle.checked ? "dark" : "light";
    localStorage.setItem(backgroundStorageKey(theme), backgroundSelector.value);
    showBackground(backgroundSelector.value);
});

pomodoroCheckbox.addEventListener("change", () => {
    updatePomodoroSettingsVisibility();
    saveState();
});

[strictModeCheckbox, autoStartCheckbox, autoSwitchCheckbox].forEach(checkbox => {
    checkbox.addEventListener("change", saveState);
});

DURATION_DEFAULTS.forEach((fallback, input) => {
    input.addEventListener("input", () => {
        if (input.value && Number(input.value) < 1) input.value = 1;
    });
    input.addEventListener("change", () => {
        if (!(parseInt(input.value, 10) >= 1)) input.value = fallback;
        saveState();
    });
});

function updatePomodoroSettingsVisibility() {
    pomodoroSettings.hidden = !pomodoroCheckbox.checked;
}

Sortable.create(todoList, {
    animation: 150,
    handle: ".handle",
    onEnd: syncOrderFromDom,
});

// ---------------------------------------------------------- init

function init() {
    applyTheme(localStorage.getItem("theme") === "dark" ? "dark" : "light");
    const soundsEnabled = localStorage.getItem("soundsEnabled");
    soundsToggle.checked = soundsEnabled === null ? true : soundsEnabled === "true";

    loadState();
    renderCompletedLists();
    renderList();
    updatePomodoroSettingsVisibility();

    if (focusMode) resumeFocusMode();
    applyFocusUI();
    saveState();
    tick();
    setInterval(tick, 1000);
}

init();
