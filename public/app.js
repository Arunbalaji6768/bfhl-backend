// ─── Config ──────────────────────────────────────────────────────────────────
const API_URL = window.location.origin;

// ─── DOM Refs ────────────────────────────────────────────────────────────────
const dataInput = document.getElementById("dataInput");
const submitBtn = document.getElementById("submitBtn");
const errorBox = document.getElementById("errorBox");
const errorMsg = document.getElementById("errorMsg");
const resultsDiv = document.getElementById("results");

// ─── Helpers ─────────────────────────────────────────────────────────────────

function showError(msg) {
  errorBox.style.display = "flex";
  errorMsg.textContent = msg;
  resultsDiv.style.display = "none";
}

function hideError() {
  errorBox.style.display = "none";
}

function setLoading(loading) {
  const content = submitBtn.querySelector(".btn-content");
  const loader = submitBtn.querySelector(".btn-loader");
  if (loading) {
    content.style.display = "none";
    loader.style.display = "flex";
    submitBtn.disabled = true;
    submitBtn.style.opacity = "0.7";
  } else {
    content.style.display = "flex";
    loader.style.display = "none";
    submitBtn.disabled = false;
    submitBtn.style.opacity = "1";
  }
}

// ─── Parse Input ─────────────────────────────────────────────────────────────
function parseInput(raw) {
  // Accept newlines, commas, or semicolons as delimiters
  return raw
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

// ─── Submit ──────────────────────────────────────────────────────────────────
async function submitData() {
  hideError();

  const raw = dataInput.value.trim();
  if (!raw) {
    showError("Please enter at least one node edge (e.g., A->B)");
    return;
  }

  const data = parseInput(raw);

  setLoading(true);
  try {
    const resp = await fetch(`${API_URL}/bfhl`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data }),
    });

    if (!resp.ok) {
      const errBody = await resp.json().catch(() => ({}));
      throw new Error(errBody.error || `Server returned ${resp.status}`);
    }

    const json = await resp.json();
    renderResults(json);
  } catch (err) {
    showError(`API call failed: ${err.message}`);
  } finally {
    setLoading(false);
  }
}

// ─── Render Results ──────────────────────────────────────────────────────────
function renderResults(data) {
  resultsDiv.style.display = "block";

  // Identity
  const identityGrid = document.getElementById("identityGrid");
  identityGrid.innerHTML = [
    { label: "User ID", value: data.user_id },
    { label: "Email", value: data.email_id },
    { label: "Roll Number", value: data.college_roll_number },
  ]
    .map(
      (item) => `
    <div class="identity-item">
      <div class="label">${item.label}</div>
      <div class="value">${item.value}</div>
    </div>`
    )
    .join("");

  // Summary
  const s = data.summary || {};
  const summaryGrid = document.getElementById("summaryGrid");
  summaryGrid.innerHTML = `
    <div class="summary-stat stat-trees">
      <div class="stat-value">${s.total_trees ?? 0}</div>
      <div class="stat-label">Trees</div>
    </div>
    <div class="summary-stat stat-cycles">
      <div class="stat-value">${s.total_cycles ?? 0}</div>
      <div class="stat-label">Cycles</div>
    </div>
    <div class="summary-stat stat-root">
      <div class="stat-value">${s.largest_tree_root || "—"}</div>
      <div class="stat-label">Largest Root</div>
    </div>`;

  // Hierarchies
  const hierarchiesSection = document.getElementById("hierarchiesSection");
  const hierarchiesGrid = document.getElementById("hierarchiesGrid");
  if (data.hierarchies && data.hierarchies.length > 0) {
    hierarchiesSection.style.display = "block";
    hierarchiesGrid.innerHTML = data.hierarchies.map(renderHierarchy).join("");
  } else {
    hierarchiesSection.style.display = "none";
  }

  // Invalid entries
  const invalidSection = document.getElementById("invalidSection");
  const invalidList = document.getElementById("invalidList");
  if (data.invalid_entries && data.invalid_entries.length > 0) {
    invalidSection.style.display = "block";
    invalidList.innerHTML = data.invalid_entries
      .map((e) => `<span class="entry-tag invalid">${escapeHtml(e)}</span>`)
      .join("");
  } else {
    invalidSection.style.display = "none";
  }

  // Duplicate edges
  const duplicateSection = document.getElementById("duplicateSection");
  const duplicateList = document.getElementById("duplicateList");
  if (data.duplicate_edges && data.duplicate_edges.length > 0) {
    duplicateSection.style.display = "block";
    duplicateList.innerHTML = data.duplicate_edges
      .map((e) => `<span class="entry-tag duplicate">${escapeHtml(e)}</span>`)
      .join("");
  } else {
    duplicateSection.style.display = "none";
  }

  // Raw JSON
  document.getElementById("rawJson").textContent = JSON.stringify(data, null, 2);

  // Scroll into view
  resultsDiv.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ─── Render a single hierarchy ───────────────────────────────────────────────
function renderHierarchy(h) {
  const isCycle = h.has_cycle === true;

  let tagsHtml = "";
  if (isCycle) {
    tagsHtml = `<span class="tag tag-cycle">Cycle</span>`;
  } else {
    tagsHtml = `
      <span class="tag tag-tree">Tree</span>
      <span class="tag tag-depth">Depth: ${h.depth}</span>`;
  }

  let bodyHtml = "";
  if (isCycle) {
    bodyHtml = `<div class="cycle-notice">⚠ Cycle detected — tree cannot be rendered</div>`;
  } else {
    bodyHtml = `<div class="tree-view">${renderTree(h.tree, 0)}</div>`;
  }

  return `
    <div class="hierarchy-card">
      <div class="hierarchy-header">
        <span class="hierarchy-root">
          Root: <span class="tree-node">${h.root}</span>
        </span>
        <div style="display:flex;gap:6px;">${tagsHtml}</div>
      </div>
      ${bodyHtml}
    </div>`;
}

// ─── Render nested tree as indented text ─────────────────────────────────────
function renderTree(treeObj, depth) {
  if (!treeObj || typeof treeObj !== "object") return "";

  const keys = Object.keys(treeObj).sort();
  let html = "";

  for (const key of keys) {
    const indent = "&nbsp;&nbsp;".repeat(depth);
    const prefix =
      depth === 0
        ? ""
        : `<span class="tree-branch">${depth > 0 ? "├── " : ""}</span>`;

    html += `<div>${indent}${prefix}<span class="tree-node">${key}</span></div>`;

    const children = treeObj[key];
    if (children && typeof children === "object" && Object.keys(children).length > 0) {
      html += renderTree(children, depth + 1);
    }
  }

  return html;
}

// ─── Utilities ───────────────────────────────────────────────────────────────
function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function copyJSON() {
  const text = document.getElementById("rawJson").textContent;
  navigator.clipboard.writeText(text).then(() => {
    const btn = document.querySelector(".btn-small");
    const orig = btn.textContent;
    btn.textContent = "Copied!";
    setTimeout(() => (btn.textContent = orig), 1500);
  });
}

function loadExample() {
  dataInput.value = [
    "A->B",
    "A->C",
    "B->D",
    "E->F",
    "X->Y",
    "Y->Z",
    "Z->X",
    "P->Q",
    "Q->R",
    "G->H",
    "G->H",
    "G->I",
    "hello",
    "1->2",
    "A->",
  ].join("\n");
  dataInput.focus();
}

function clearAll() {
  dataInput.value = "";
  hideError();
  resultsDiv.style.display = "none";
  dataInput.focus();
}

// ─── Enter key submit ────────────────────────────────────────────────────────
dataInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    submitData();
  }
});
