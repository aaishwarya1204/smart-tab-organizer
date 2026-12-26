// Central app state: holds the editable preview before anything touches Chrome
let state = {
  groups: [],
  ungrouped: [],
  skippedCount: 0
};

// Helper 1: Check if a tab is a normal webpage we can safely organize
function isOrganizableTab(tab) {
  if (tab.pinned) return false;
  if (!tab.url) return false;
  return tab.url.startsWith("http://") || tab.url.startsWith("https://");
}

// Helper 2: Pull just the clean website name from a full URL
function getDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "unknown";
  }
}

// Move a tab out of a group into Ungrouped (never closes the tab!)
function removeTabFromGroup(groupId, tabId) {
  const group = state.groups.find((g) => g.id === groupId);
  if (!group) return;

  const tabIndex = group.tabs.findIndex((t) => t.id === tabId);
  if (tabIndex === -1) return;

  const [movedTab] = group.tabs.splice(tabIndex, 1);
  state.ungrouped.push(movedTab);

  // If that was the last tab in the group, remove the empty group card
  if (group.tabs.length === 0) {
    state.groups = state.groups.filter((g) => g.id !== groupId);
  }

  render();
}

// Move an ungrouped tab into an existing group
function addUngroupedTabToGroup(tabId, targetGroupId) {
  const tabIndex = state.ungrouped.findIndex((t) => t.id === tabId);
  const targetGroup = state.groups.find((g) => g.id === targetGroupId);
  if (tabIndex === -1 || !targetGroup) return;

  const [movedTab] = state.ungrouped.splice(tabIndex, 1);
  targetGroup.tabs.push(movedTab);

  render();
}

// Build one row for a single tab
// If groupId is provided, show an "×" button to ungroup it.
// If groupId is null (meaning it's Ungrouped), show a dropdown to add it to a group.
function createTabRow(tab, groupId) {
  const item = document.createElement("li");
  item.className = "tab-item";

  const icon = document.createElement("img");
  icon.className = "tab-item__icon";
  icon.alt = "";
  icon.src = tab.favIconUrl || "";
  icon.onerror = () => {
    icon.style.visibility = "hidden";
  };

  const textBox = document.createElement("div");
  textBox.className = "tab-item__text";

  const title = document.createElement("div");
  title.className = "tab-item__title";
  title.textContent = tab.title || "Untitled tab";

  const domain = document.createElement("div");
  domain.className = "tab-item__domain";
  domain.textContent = getDomain(tab.url);

  textBox.appendChild(title);
  textBox.appendChild(domain);
  item.appendChild(icon);
  item.appendChild(textBox);

  if (groupId) {
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "icon-btn";
    removeBtn.title = "Move to Ungrouped";
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => removeTabFromGroup(groupId, tab.id));
    item.appendChild(removeBtn);
  } else if (state.groups.length > 0) {
    const select = document.createElement("select");
    select.className = "move-select";
    select.title = "Add to a group";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "+ Add to…";
    select.appendChild(placeholder);

    for (const group of state.groups) {
      const option = document.createElement("option");
      option.value = group.id;
      option.textContent = group.name || "Untitled";
      select.appendChild(option);
    }

    select.addEventListener("change", (e) => {
      if (e.target.value) {
        addUngroupedTabToGroup(tab.id, e.target.value);
      }
    });

    item.appendChild(select);
  }

  return item;
}

// Build an editable card for a suggested group
function createEditableGroupCard(group) {
  const card = document.createElement("section");
  card.className = group.enabled ? "group-card" : "group-card group-card--disabled";

  const header = document.createElement("div");
  header.className = "group-card__header";

  // Checkbox to include or skip this group
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.className = "group-checkbox";
  checkbox.checked = group.enabled;
  checkbox.title = "Include this group when applying";
  checkbox.addEventListener("change", (e) => {
    group.enabled = e.target.checked;
    render();
  });

  const dot = document.createElement("span");
  dot.className = `group-dot group-dot--${group.color}`;

  // Editable text box for renaming the group
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.className = "group-name-input";
  nameInput.value = group.name;
  nameInput.placeholder = "Group name";
  nameInput.addEventListener("input", (e) => {
    // Update state while typing without redrawing (so the cursor stays put!)
    group.name = e.target.value;
  });
  nameInput.addEventListener("change", () => {
    // Refresh dropdown labels after the user finishes typing
    render();
  });

  const count = document.createElement("span");
  count.className = "group-card__count";
  count.textContent = `${group.tabs.length} tab${group.tabs.length === 1 ? "" : "s"}`;

  header.appendChild(checkbox);
  header.appendChild(dot);
  header.appendChild(nameInput);
  header.appendChild(count);

  card.appendChild(header);

  if (group.tabs.length === 0) {
    const hint = document.createElement("p");
    hint.className = "empty-group-hint";
    hint.textContent = 'Add tabs here using "+ Add to…" on any ungrouped tab.';
    card.appendChild(hint);
  } else {
    const list = document.createElement("ul");
    list.className = "tab-list";
    for (const tab of group.tabs) {
      list.appendChild(createTabRow(tab, group.id));
    }
    card.appendChild(list);
  }

  return card;
}

// Build the read-only header card for Ungrouped tabs
function createUngroupedCard(tabs) {
  const card = document.createElement("section");
  card.className = "group-card";

  const header = document.createElement("div");
  header.className = "group-card__header";

  const dot = document.createElement("span");
  dot.className = "group-dot group-dot--grey";

  const name = document.createElement("span");
  name.className = "group-card__name";
  name.textContent = "Ungrouped";

  const count = document.createElement("span");
  count.className = "group-card__count";
  count.textContent = `${tabs.length} tab${tabs.length === 1 ? "" : "s"}`;

  header.appendChild(dot);
  header.appendChild(name);
  header.appendChild(count);

  const list = document.createElement("ul");
  list.className = "tab-list";
  for (const tab of tabs) {
    list.appendChild(createTabRow(tab, null));
  }

  card.appendChild(header);
  card.appendChild(list);
  return card;
}

// Redraw the entire popup UI from `state`
function render() {
  const content = document.getElementById("content");
  const statusBadge = document.getElementById("status-badge");
  const applyBtn = document.getElementById("apply-btn");

  const activeGroups = state.groups.filter((g) => g.enabled && g.tabs.length > 0);

  statusBadge.textContent = `${activeGroups.length} group${activeGroups.length === 1 ? "" : "s"}`;
  statusBadge.classList.add("badge--ready");

  // Enable the Apply button only when at least 1 group is checked
  applyBtn.disabled = activeGroups.length === 0;
  applyBtn.textContent =
    activeGroups.length > 0
      ? `Apply ${activeGroups.length} Group${activeGroups.length === 1 ? "" : "s"}`
      : "Apply Groups";

  content.innerHTML = "";

  if (state.groups.length === 0 && state.ungrouped.length === 0) {
    content.innerHTML = `
      <section class="empty-state">
        <p class="empty-state__title">No organizable tabs found</p>
        <p class="empty-state__hint">
          Open a few websites in this window to see suggested groups.
        </p>
      </section>
    `;
    return;
  }

  if (state.skippedCount > 0) {
    const note = document.createElement("p");
    note.className = "summary-note";
    note.textContent = `Skipping ${state.skippedCount} pinned or internal Chrome tab(s).`;
    content.appendChild(note);
  }

  const container = document.createElement("div");
  container.className = "group-list";

  for (const group of state.groups) {
    container.appendChild(createEditableGroupCard(group));
  }

  if (state.ungrouped.length > 0) {
    container.appendChild(createUngroupedCard(state.ungrouped));
  }

  content.appendChild(container);
}

// Main function that runs when the popup opens
async function initPopup() {
  const statusBadge = document.getElementById("status-badge");

  try {
    const allTabs = await chrome.tabs.query({ currentWindow: true });
    const organizableTabs = allTabs.filter(isOrganizableTab);

    const saved = await chrome.storage.local.get({ domainRules: {} });
    const result = groupTabs(organizableTabs, saved.domainRules);

    state = {
      groups: result.groups,
      ungrouped: result.ungrouped,
      skippedCount: allTabs.length - organizableTabs.length
    };

    render();
  } catch (error) {
    console.error("Failed to initialize popup:", error);
    statusBadge.textContent = "Error";
  }
}

// Show a clean success or error banner at the top of the popup content
function showBanner(message, type) {
  const content = document.getElementById("content");
  const existing = content.querySelector(".status-banner");
  if (existing) existing.remove();

  const banner = document.createElement("div");
  banner.className = `status-banner status-banner--${type}`;
  banner.textContent = message;
  content.prepend(banner);
}

// Apply the user's reviewed groups directly to the current Chrome window
async function applyGroups() {
  const applyBtn = document.getElementById("apply-btn");
  const activeGroups = state.groups.filter((g) => g.enabled && g.tabs.length > 0);
  if (activeGroups.length === 0) return;

  applyBtn.disabled = true;
  applyBtn.textContent = "Applying…";

  try {
    // Re-check live open tabs in this window so we never reference a closed tab
    const liveTabs = await chrome.tabs.query({ currentWindow: true });
    const pinnedCount = liveTabs.filter((t) => t.pinned).length;
    const validTabIdSet = new Set(
      liveTabs.filter((t) => !t.pinned).map((t) => t.id)
    );

    // Start placing organized groups immediately after any pinned tabs
    let nextIndex = pinnedCount;
    let createdGroups = 0;
    let organizedTabs = 0;

    for (const group of activeGroups) {
      const tabIds = group.tabs
        .map((t) => t.id)
        .filter((id) => validTabIdSet.has(id));

      if (tabIds.length === 0) continue;

      // 1. Move these tabs next to each other
      await chrome.tabs.move(tabIds, { index: nextIndex });

      // 2. Put them into a new native Chrome Tab Group
      const chromeGroupId = await chrome.tabs.group({ tabIds });
      const shouldCollapse = document.getElementById("collapse-toggle").checked || false;
      // 3. Name and color the Chrome Tab Group
      await chrome.tabGroups.update(chromeGroupId, {
        title: (group.name || "Group").trim(),
        color: group.color,
        collapsed: shouldCollapse
      });

      nextIndex += tabIds.length;
      createdGroups++;
      organizedTabs += tabIds.length;
    }
    // Remember each website's chosen group name for future sessions
    const saved = await chrome.storage.local.get({ domainRules: {} });
    const updatedRules = { ...saved.domainRules };
    for (const group of activeGroups) {
      const cleanName = (group.name || "Group").trim();
      for (const tab of group.tabs) {
        const domain = getDomain(tab.url);
        if (domain && domain !== "unknown") {
          updatedRules[domain] = cleanName;
        }
      }
    }
    await chrome.storage.local.set({ domainRules: updatedRules });
    applyBtn.textContent = "Applied ✓";
    showBanner(
      `Organized ${organizedTabs} tab${organizedTabs === 1 ? "" : "s"} into ${createdGroups} Chrome group${createdGroups === 1 ? "" : "s"}!`,
      "success"
    );
  } catch (error) {
    console.error("Failed to apply groups:", error);
    applyBtn.disabled = false;
    applyBtn.textContent = "Try Again";
    showBanner("Could not apply tab groups. Check console for details.", "error");
  }
}

// Load saved preferences from chrome.storage.local
async function loadPreferences() {
  const collapseToggle = document.getElementById("collapse-toggle");
  if (!collapseToggle) return;

  const saved = await chrome.storage.local.get({ collapseOnApply: false });
  collapseToggle.checked = Boolean(saved.collapseOnApply);

  collapseToggle.addEventListener("change", () => {
    chrome.storage.local.set({ collapseOnApply: collapseToggle.checked });
  });
}

// Ungroup all grouped tabs in the current window (never closes any tab)
async function ungroupAllTabs() {
  try {
    const liveTabs = await chrome.tabs.query({ currentWindow: true });
    const groupedTabIds = liveTabs
      .filter((t) => t.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE)
      .map((t) => t.id);

    if (groupedTabIds.length === 0) {
      showBanner("No Chrome tab groups to ungroup in this window.", "success");
      return;
    }

    await chrome.tabs.ungroup(groupedTabIds);
    showBanner(`Ungrouped ${groupedTabIds.length} tab(s).`, "success");
  } catch (error) {
    console.error("Failed to ungroup tabs:", error);
    showBanner("Could not ungroup tabs.", "error");
  }
}

// Add a brand-new empty custom group at the top of the list
function createCustomGroup() {
  const color = CHROME_GROUP_COLORS[state.groups.length % CHROME_GROUP_COLORS.length];
  const newGroup = {
    id: `group-${Date.now()}`,
    name: "Custom Group",
    color,
    enabled: true,
    tabs: []
  };

  state.groups.unshift(newGroup);
  render();

  // Auto-focus the new group's name box so the user can type right away
  const firstInput = document.querySelector(".group-name-input");
  if (firstInput) {
    firstInput.focus();
    firstInput.select();
  }
}

// Clear all remembered domain -> group preferences
async function clearMemory() {
  await chrome.storage.local.set({ domainRules: {} });
  await initPopup();
  showBanner("Remembered group preferences cleared.", "success");
}

document.addEventListener("DOMContentLoaded", () => {
  loadPreferences();
  initPopup();

  const applyBtn = document.getElementById("apply-btn");
  if (applyBtn) applyBtn.addEventListener("click", applyGroups);

  const ungroupBtn = document.getElementById("ungroup-btn");
  if (ungroupBtn) ungroupBtn.addEventListener("click", ungroupAllTabs);

  const newGroupBtn = document.getElementById("new-group-btn");
  if (newGroupBtn) newGroupBtn.addEventListener("click", createCustomGroup);

  const clearMemoryBtn = document.getElementById("clear-memory-btn");
  if (clearMemoryBtn) clearMemoryBtn.addEventListener("click", clearMemory);
});