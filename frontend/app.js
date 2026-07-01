// ===================================================================
// Task Manager frontend — plain JS, no build step required.
// Talks to the backend REST API defined in /backend.
// Tokens are kept in memory + localStorage so a page refresh doesn't
// force a re-login (fine for a demo; a production app would prefer
// httpOnly cookies for the refresh token).
// ===================================================================

const DEFAULT_API_BASE = "http://localhost:5000/api/v1";

const state = {
  apiBase: localStorage.getItem("apiBase") || DEFAULT_API_BASE,
  accessToken: localStorage.getItem("accessToken") || null,
  refreshToken: localStorage.getItem("refreshToken") || null,
  user: JSON.parse(localStorage.getItem("user") || "null"),
  page: 1,
  statusFilter: "",
};

const $ = (id) => document.getElementById(id);
const authView = $("authView");
const dashboardView = $("dashboardView");
const toast = $("toast");
async function apiFetch(path, options = {}, { retry = true } = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (state.accessToken) headers.Authorization = `Bearer ${state.accessToken}`;

  const res = await fetch(`${state.apiBase}${path}`, { ...options, headers });
  let body = null;
  try {
    body = await res.json();
  } catch (_) {
    /* non-JSON response */
  }

  if (res.status === 401 && retry && state.refreshToken && path !== "/auth/refresh") {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      return apiFetch(path, options, { retry: false });
    }
  }

  if (!res.ok) {
    const message = body?.message || `Request failed with status ${res.status}`;
    const err = new Error(message);
    err.status = res.status;
    err.errors = body?.errors;
    throw err;
  }
  return body;
}

async function tryRefreshToken() {
  try {
    const res = await fetch(`${state.apiBase}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: state.refreshToken }),
    });
    if (!res.ok) throw new Error("refresh failed");
    const body = await res.json();
    state.accessToken = body.data.accessToken;
    localStorage.setItem("accessToken", state.accessToken);
    return true;
  } catch (_) {
    logout();
    return false;
  }
}

let toastTimer;
function showToast(message, type = "success") {
  toast.textContent = message;
  toast.className = `toast ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add("hidden"), 3500);
}

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const tab = btn.dataset.tab;
    $("loginForm").classList.toggle("hidden", tab !== "login");
    $("registerForm").classList.toggle("hidden", tab !== "register");
  });
});

$("apiBaseInput").value = state.apiBase;
$("apiBaseLabel").textContent = state.apiBase;
$("saveApiBase").addEventListener("click", () => {
  const val = $("apiBaseInput").value.trim();
  if (!val) return;
  state.apiBase = val.replace(/\/$/, "");
  localStorage.setItem("apiBase", state.apiBase);
  $("apiBaseLabel").textContent = state.apiBase;
  showToast("API base URL updated", "success");
});

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const body = await apiFetch("/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: $("loginEmail").value.trim(),
        password: $("loginPassword").value,
      }),
    });
    onAuthSuccess(body.data);
    showToast(`Welcome back, ${body.data.user.name}!`, "success");
  } catch (err) {
    showToast(err.message, "error");
  }
});

$("registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const body = await apiFetch("/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: $("registerName").value.trim(),
        email: $("registerEmail").value.trim(),
        password: $("registerPassword").value,
      }),
    });
    onAuthSuccess(body.data);
    showToast(`Account created — welcome, ${body.data.user.name}!`, "success");
  } catch (err) {
    showToast(err.errors ? err.errors.join(", ") : err.message, "error");
  }
});

function onAuthSuccess({ user, accessToken, refreshToken }) {
  state.user = user;
  state.accessToken = accessToken;
  state.refreshToken = refreshToken;
  localStorage.setItem("user", JSON.stringify(user));
  localStorage.setItem("accessToken", accessToken);
  localStorage.setItem("refreshToken", refreshToken);
  renderApp();
  loadTasks();
}

function logout() {
  state.user = null;
  state.accessToken = null;
  state.refreshToken = null;
  localStorage.removeItem("user");
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  renderApp();
}
$("logoutBtn").addEventListener("click", () => {
  logout();
  showToast("Logged out", "success");
});

function renderApp() {
  const loggedIn = !!state.accessToken && !!state.user;
  authView.classList.toggle("hidden", loggedIn);
  dashboardView.classList.toggle("hidden", !loggedIn);
  $("logoutBtn").classList.toggle("hidden", !loggedIn);
  $("userBadge").classList.toggle("hidden", !loggedIn);
  $("adminSummaryLink").classList.toggle("hidden", !(loggedIn && state.user.role === "admin"));

  if (loggedIn) {
    $("userBadge").innerHTML = `${state.user.name} <span class="role-pill">${state.user.role}</span>`;
  }
}

async function loadTasks() {
  const list = $("taskList");
  list.innerHTML = `<div class="empty-state">Loading tasks…</div>`;
  try {
    const qs = new URLSearchParams({ page: state.page, limit: 6 });
    if (state.statusFilter) qs.set("status", state.statusFilter);
    const body = await apiFetch(`/tasks?${qs.toString()}`);
    renderTasks(body.data.tasks, body.data.pagination);
  } catch (err) {
    list.innerHTML = `<div class="empty-state">Could not load tasks: ${escapeHtml(err.message)}</div>`;
  }
}

function renderTasks(tasks, pagination) {
  const list = $("taskList");
  if (!tasks.length) {
    list.innerHTML = `<div class="empty-state">No tasks yet. Click "+ New Task" to create one.</div>`;
  } else {
    list.innerHTML = tasks
      .map(
        (t) => `
      <div class="task-card" data-id="${t._id}">
        <div class="task-main">
          <h3>${escapeHtml(t.title)}</h3>
          ${t.description ? `<p>${escapeHtml(t.description)}</p>` : ""}
          <div class="tag-row">
            <span class="tag tag-${t.status}">${t.status}</span>
            <span class="tag tag-${t.priority}">${t.priority}</span>
          </div>
        </div>
        <div class="task-actions">
          <button class="btn btn-ghost btn-sm" data-action="edit" data-id="${t._id}">Edit</button>
          <button class="btn btn-danger btn-sm" data-action="delete" data-id="${t._id}">Delete</button>
        </div>
      </div>`
      )
      .join("");
  }
  renderPagination(pagination);
}

function renderPagination({ page, totalPages }) {
  const el = $("pagination");
  if (totalPages <= 1) {
    el.innerHTML = "";
    return;
  }
  let html = "";
  for (let i = 1; i <= totalPages; i++) {
    html += `<button class="${i === page ? "active" : ""}" data-page="${i}">${i}</button>`;
  }
  el.innerHTML = html;
  el.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.page = Number(btn.dataset.page);
      loadTasks();
    });
  });
}

$("taskList").addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const id = btn.dataset.id;

  if (btn.dataset.action === "delete") {
    if (!confirm("Delete this task?")) return;
    try {
      await apiFetch(`/tasks/${id}`, { method: "DELETE" });
      showToast("Task deleted", "success");
      loadTasks();
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  if (btn.dataset.action === "edit") {
    try {
      const body = await apiFetch(`/tasks/${id}`);
      openTaskModal(body.data.task);
    } catch (err) {
      showToast(err.message, "error");
    }
  }
});

$("statusFilter").addEventListener("change", (e) => {
  state.statusFilter = e.target.value;
  state.page = 1;
  loadTasks();
});
$("refreshBtn").addEventListener("click", loadTasks);

function openTaskModal(task = null) {
  $("modalTitle").textContent = task ? "Edit Task" : "New Task";
  $("taskId").value = task?._id || "";
  $("taskTitle").value = task?.title || "";
  $("taskDescription").value = task?.description || "";
  $("taskStatus").value = task?.status || "pending";
  $("taskPriority").value = task?.priority || "medium";
  $("taskModal").classList.remove("hidden");
}
function closeTaskModal() {
  $("taskModal").classList.add("hidden");
}
$("newTaskBtn").addEventListener("click", () => openTaskModal());
$("cancelModal").addEventListener("click", closeTaskModal);

$("taskForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = $("taskId").value;
  const payload = {
    title: $("taskTitle").value.trim(),
    description: $("taskDescription").value.trim(),
    status: $("taskStatus").value,
    priority: $("taskPriority").value,
  };
  try {
    if (id) {
      await apiFetch(`/tasks/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      showToast("Task updated", "success");
    } else {
      await apiFetch("/tasks", { method: "POST", body: JSON.stringify(payload) });
      showToast("Task created", "success");
    }
    closeTaskModal();
    loadTasks();
  } catch (err) {
    showToast(err.errors ? err.errors.join(", ") : err.message, "error");
  }
});

$("adminSummaryLink").addEventListener("click", async () => {
  try {
    const body = await apiFetch("/tasks/admin/summary");
    const rows = body.data.summary
      .map((s) => `<div>${s._id || "unspecified"}: <strong>${s.count}</strong></div>`)
      .join("");
    $("summaryContent").innerHTML = rows || "<p>No task data yet.</p>";
    $("summaryModal").classList.remove("hidden");
  } catch (err) {
    showToast(err.message, "error");
  }
});
$("closeSummary").addEventListener("click", () => $("summaryModal").classList.add("hidden"));

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

renderApp();
if (state.accessToken) loadTasks();
