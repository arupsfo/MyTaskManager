const storageKey = "myTaskManager.tasks";
const themeKey = "myTaskManager.theme";
const sampleTasks = [
  { id: "example-1", title: "Review this week's priorities", priority: "high", completed: false, example: true },
  { id: "example-2", title: "Organize project notes", priority: "medium", completed: false, example: true },
  { id: "example-3", title: "Set up the task dashboard", priority: "low", completed: true, example: true }
];

const priorityLabels = { high: "High", medium: "Medium", low: "Low" };
const form = document.querySelector("#task-form");
const titleInput = document.querySelector("#task-title");
const priorityInput = document.querySelector("#task-priority");
const titleError = document.querySelector("#title-error");
const taskList = document.querySelector("#task-list");
const emptyTasks = document.querySelector("#empty-tasks");
const taskTemplate = document.querySelector("#task-template");
const announcement = document.querySelector("#task-announcement");
const totalCount = document.querySelector("#total-count");
const completedCount = document.querySelector("#completed-count");
const remainingCount = document.querySelector("#remaining-count");
const storageMessage = document.querySelector("#storage-message");
const themeToggle = document.querySelector("#theme-toggle");
let savingPaused = false;
let lastSavedValue = null;
let nextEditErrorId = 1;
const tasks = loadTasks();

// The theme uses its own storage key so switching it never changes saved tasks.
function loadTheme() {
  try {
    return window.localStorage.getItem(themeKey) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
}

applyTheme(loadTheme());
themeToggle.addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(theme);
  try {
    window.localStorage.setItem(themeKey, theme);
  } catch {
    announcement.textContent = "Theme changed for this page. The preference could not be saved.";
  }
});

function pauseSaving(message) {
  savingPaused = true;
  storageMessage.textContent = message + " Changes are temporary until you resolve the issue and reload.";
}

function isValidTask(task) {
  return task && typeof task === "object" &&
    typeof task.id === "string" && task.id.trim() !== "" &&
    typeof task.title === "string" && task.title.trim() !== "" &&
    typeof task.priority === "string" &&
    Object.hasOwn(priorityLabels, task.priority) &&
    typeof task.completed === "boolean" &&
    (task.example === undefined || typeof task.example === "boolean");
}

// A missing key is first-time use. A saved empty array means all tasks were removed.
function loadTasks() {
  try {
    lastSavedValue = window.localStorage.getItem(storageKey);
  } catch {
    pauseSaving("Browser storage could not be read.");
    return sampleTasks;
  }
  if (lastSavedValue === null) {
    return sampleTasks;
  }

  let parsed;
  try {
    parsed = JSON.parse(lastSavedValue);
  } catch {
    pauseSaving("Saved tasks contain unreadable JSON. The saved copy has been kept.");
    return [];
  }
  if (!Array.isArray(parsed)) {
    pauseSaving("Saved tasks must be a list. The saved copy has been kept.");
    return [];
  }

  // Keep usable entries for this session and protect the original if any fail validation.
  const ids = new Set();
  const validTasks = [];
  for (const task of parsed) {
    if (isValidTask(task) && !ids.has(task.id)) {
      ids.add(task.id);
      validTasks.push(task);
    }
  }
  if (validTasks.length !== parsed.length) {
    pauseSaving("Some saved tasks are invalid or have duplicate IDs. The saved copy has been kept.");
  }
  return validTasks;
}

// localStorage holds text. Convert the entire list to JSON after each change.
function saveTasks() {
  if (savingPaused) {
    return;
  }
  try {
    const storage = window.localStorage;
    // Compare with the exact value this tab loaded or last saved before writing.
    if (storage.getItem(storageKey) !== lastSavedValue) {
      savingPaused = true;
      storageMessage.textContent = "Saved tasks changed outside this tab. This tab’s changes were not saved. Reload to load the saved list.";
      return;
    }
    const updatedValue = JSON.stringify(tasks);
    storage.setItem(storageKey, updatedValue);
    lastSavedValue = updatedValue;
    storageMessage.textContent = "";
  } catch {
    storageMessage.textContent = "Tasks could not be saved. Keep this page open and check browser storage.";
  }
}

function createTaskId() {
  return Array.from(window.crypto.getRandomValues(new Uint32Array(4)),
    (number) => number.toString(16).padStart(8, "0")).join("");
}

// Calculate the counts from the task array each time a task changes.
function updateCounts() {
  const completed = tasks.filter((task) => task.completed).length;
  const remaining = tasks.length - completed;

  totalCount.textContent = tasks.length;
  completedCount.textContent = completed;
  remainingCount.textContent = remaining;
  emptyTasks.hidden = tasks.length !== 0;
  return `${completed} completed, ${remaining} remaining.`;
}

function updateTaskStatus(task, row) {
  row.classList.toggle("is-complete", task.completed);
  row.querySelector(".task-status").textContent = task.completed ? "Completed" : "Incomplete";
}

// Copy the HTML template and connect the controls to this task.
function appendTask(task) {
  const row = taskTemplate.content.firstElementChild.cloneNode(true);
  const checkbox = row.querySelector("input");
  const priority = row.querySelector(".priority");
  const editButton = row.querySelector(".edit-task");
  const deleteButton = row.querySelector(".delete-task");
  const editor = row.querySelector(".task-editor");
  const editTitle = editor.elements.title;
  const editPriority = editor.elements.priority;
  const editError = editor.querySelector(".edit-error");
  editError.id = `edit-title-error-${nextEditErrorId++}`;
  editTitle.setAttribute("aria-describedby", editError.id);

  function updateTaskDetails() {
    // textContent displays the title as text, even when it contains HTML characters.
    row.querySelector(".task-title").textContent = task.title;
    priority.textContent = `${priorityLabels[task.priority]} priority`;
    priority.dataset.priority = task.priority;
    editButton.setAttribute("aria-label", `Edit task: ${task.title}`);
    deleteButton.setAttribute("aria-label", `Delete task: ${task.title}`);
  }

  updateTaskDetails();
  row.querySelector(".example").hidden = !task.example;
  checkbox.checked = task.completed;
  updateTaskStatus(task, row);

  checkbox.addEventListener("change", () => {
    task.completed = checkbox.checked;
    saveTasks();
    updateTaskStatus(task, row);
    announcement.textContent = updateCounts();
  });

  function closeEditor() {
    editor.hidden = true;
    editTitle.removeAttribute("aria-invalid");
    editError.textContent = "";
    editButton.focus();
  }

  editButton.addEventListener("click", () => {
    if (editor.hidden) {
      editTitle.value = task.title;
      editPriority.value = task.priority;
      editor.hidden = false;
    }
    editTitle.focus();
  });

  editor.querySelector(".cancel-edit").addEventListener("click", closeEditor);
  editTitle.addEventListener("input", () => {
    editTitle.removeAttribute("aria-invalid");
    editError.textContent = "";
  });
  editor.addEventListener("submit", (event) => {
    event.preventDefault();
    const title = editTitle.value.trim();
    if (!title) {
      editTitle.setAttribute("aria-invalid", "true");
      editError.textContent = "Enter a task title.";
      editTitle.focus();
      return;
    }
    task.title = title;
    task.priority = editPriority.value;
    saveTasks();
    updateTaskDetails();
    closeEditor();
    announcement.textContent = "Task updated.";
  });

  deleteButton.addEventListener("click", () => {
    if (!window.confirm(`Delete "${task.title}"?`)) {
      return;
    }

    // Find this task by its object so duplicate titles are handled independently.
    tasks.splice(tasks.indexOf(task), 1);
    saveTasks();
    const nextRow = row.nextElementSibling || row.previousElementSibling;
    row.remove();
    announcement.textContent = `Task deleted. ${updateCounts()}`;
    const nextControl = nextRow ? nextRow.querySelector(".delete-task") : titleInput;
    nextControl.focus();
  });

  taskList.append(row);
}

titleInput.addEventListener("input", () => {
  titleInput.removeAttribute("aria-invalid");
  titleError.textContent = "";
});

form.addEventListener("submit", (event) => {
  // Keep the page open and remove leading and trailing spaces from the title.
  event.preventDefault();
  const title = titleInput.value.trim();

  if (!title) {
    titleInput.setAttribute("aria-invalid", "true");
    titleError.textContent = "Enter a task title.";
    titleInput.focus();
    return;
  }

  const task = { id: createTaskId(), title, priority: priorityInput.value, completed: false, example: false };
  tasks.push(task);
  saveTasks();
  appendTask(task);
  announcement.textContent = `Task added. ${updateCounts()}`;
  form.reset();
  titleInput.focus();
});

tasks.forEach(appendTask);
updateCounts();
