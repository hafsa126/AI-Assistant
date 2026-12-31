
"use strict";

/**
 * AI ASSISTANT — WORKSPACE APPLICATION
 * ------------------------------------
 * Architecture:
 * 1. Configuration
 * 2. Application state
 * 3. DOM and formatting utilities
 * 4. Notifications
 * 5. API client
 * 6. Navigation
 * 7. Projects
 * 8. Saved items
 * 9. Activity history
 * 10. Project builder
 * 11. Service finder
 * 12. Product comparison
 * 13. Career tracker
 * 14. Account
 * 15. Settings
 * 16. Dashboard
 * 17. Chat and attachments
 * 18. Modal
 * 19. Event registration
 * 20. Initialization
 *
 * Backend routes required are documented at the bottom.
 */


/* =========================================================
   1. CONFIGURATION
========================================================= */

const CONFIG = Object.freeze({
    api: {
        projects: "/api/projects",
        savedItems: "/api/saved-items",
        history: "/api/history",
        jobs: "/jobs",
        addJob: "/add-job",
        generateProject: "/generate-project",
        findService: "/find-service"
    },

    limits: {
        projectTitle: 150,
        projectDescription: 5000,
        savedItemTitle: 200,
        accountName: 100,
        accountEmail: 150,
        fileSize: 5 * 1024 * 1024
    },

    allowedFiles: [
        "application/pdf",
        "image/png",
        "image/jpeg"
    ],

    projectStatuses: [
        "Planning",
        "In Progress",
        "Completed",
        "On Hold"
    ],

    jobStatuses: [
        "Saved",
        "Applied",
        "Interview",
        "Selected",
        "Rejected"
    ],

    storageKeys: {
        profile: "assistantProfile",
        settings: "assistantSettings",
        visited: "assistantVisited"
    },

    requestTimeout: 15000
});


/* =========================================================
   2. APPLICATION STATE
========================================================= */

const state = {
    currentPage: "dashboard",

    projects: [],
    savedItems: [],
    jobs: [],
    history: [],

    editingProjectId: null,
    editingJobId: null,

    isProjectSaving: false,
    isItemSaving: false,
    isJobSaving: false,

    dashboardLoaded: false
};


const pageElements = {
    dashboard: document.getElementById("welcomeSection"),
    projects: document.getElementById("projectsPage"),
    saved: document.getElementById("savedPage"),
    history: document.getElementById("historyPage"),

    "project-builder": document.getElementById("projectBuilderPage"),
    "service-finder": document.getElementById("serviceFinderPage"),
    comparison: document.getElementById("comparisonPage"),
    "career-tracker": document.getElementById("careerTrackerPage"),
    "ai-chat": document.getElementById("aiChatPage"),

    settings: document.getElementById("settingsPage"),
    account: document.getElementById("accountPage")
};


/* =========================================================
   3. DOM UTILITIES
========================================================= */

const DOM = {
    get(id) {
        return document.getElementById(id);
    },

    query(selector, parent = document) {
        return parent.querySelector(selector);
    },

    queryAll(selector, parent = document) {
        return [...parent.querySelectorAll(selector)];
    },

    text(id, value) {
        const element = this.get(id);

        if (element) {
            element.textContent = String(value ?? "");
        }
    },

    value(id) {
        return this.get(id)?.value?.trim() ?? "";
    },

    hidden(element, value) {
        if (element) {
            element.hidden = Boolean(value);
        }
    },

    clear(element) {
        element?.replaceChildren();
    },

    element(tag, className = "", text = null) {
        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== null && text !== undefined) {
            element.textContent = String(text);
        }

        return element;
    },

    button(label, action, id, className = "secondary-button") {
        const button = this.element("button", className, label);

        button.type = "button";
        button.dataset.action = action;

        if (id !== undefined && id !== null) {
            button.dataset.id = String(id);
        }

        return button;
    }
};


function isValidId(id) {
    return (
        (typeof id === "number" && Number.isSafeInteger(id) && id > 0) ||
        (typeof id === "string" && /^[1-9]\d*$/.test(id))
    );
}


function formatDate(value) {
    if (!value) {
        return "Date unavailable";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
    }).format(date);
}


function getInitials(name) {
    const parts = String(name || "User")
        .trim()
        .split(/\s+/)
        .filter(Boolean);

    return parts
        .slice(0, 2)
        .map(part => part.charAt(0).toUpperCase())
        .join("") || "U";
}


function safeUrl(value) {
    if (!value) {
        return null;
    }

    try {
        const url = new URL(value);

        if (url.protocol !== "https:" && url.protocol !== "http:") {
            return null;
        }

        return url.href;
    } catch {
        return null;
    }
}


function getArrayResponse(data, property) {
    if (Array.isArray(data)) {
        return data;
    }

    if (data && Array.isArray(data[property])) {
        return data[property];
    }

    return [];
}


function validateRequired(values) {
    return Object.values(values).every(
        value => typeof value === "string" && value.trim().length > 0
    );
}


/* =========================================================
   4. NOTIFICATION SYSTEM
========================================================= */

const Notifications = {
    timers: new WeakMap(),

    show(message, type = "success") {
        const container = DOM.get("notificationContainer");

        if (!container) {
            console[type === "error" ? "error" : "log"](message);
            return;
        }

        const settings = Storage.getSettings();

        if (!settings.notifications && type === "success") {
            return;
        }

        const notification = DOM.element(
            "div",
            `notification notification-${type}`,
            message
        );

        notification.setAttribute("role", "status");

        container.appendChild(notification);

        const timer = window.setTimeout(() => {
            notification.remove();
            this.timers.delete(notification);
        }, 3500);

        this.timers.set(notification, timer);
    },

    error(message) {
        this.show(message, "error");
    },

    success(message) {
        this.show(message, "success");
    }
};


/* =========================================================
   5. CENTRALIZED API CLIENT
========================================================= */

const API = {
    async request(url, options = {}) {
        const controller = new AbortController();

        const timeout = window.setTimeout(
            () => controller.abort(),
            CONFIG.requestTimeout
        );

        const method = options.method || "GET";

        const headers = {
            "Accept": "application/json",
            ...(options.headers || {})
        };

        const requestOptions = {
            method,
            headers,
            signal: controller.signal
        };

        if (options.body !== undefined) {
            headers["Content-Type"] = "application/json";
            requestOptions.body = JSON.stringify(options.body);
        }

        try {
            const response = await fetch(url, requestOptions);

            const contentType =
                response.headers.get("content-type") || "";

            let data;

            if (contentType.includes("application/json")) {
                data = await response.json();
            } else {
                const message = await response.text();

                data = {
                    error: message || "Unexpected server response."
                };
            }

            if (!response.ok) {
                throw new Error(
                    data.error ||
                    data.message ||
                    `Server error: ${response.status}`
                );
            }

            return data;

        } catch (error) {
            if (error.name === "AbortError") {
                throw new Error(
                    "The request timed out. Please try again."
                );
            }

            if (error instanceof TypeError) {
                throw new Error(
                    "Unable to reach the server. Check your connection and Flask server."
                );
            }

            throw error;

        } finally {
            window.clearTimeout(timeout);
        }
    },

    get(url) {
        return this.request(url);
    },

    post(url, body) {
        return this.request(url, {
            method: "POST",
            body
        });
    },

    put(url, body) {
        return this.request(url, {
            method: "PUT",
            body
        });
    },

    delete(url) {
        return this.request(url, {
            method: "DELETE"
        });
    }
};


/* =========================================================
   6. BUTTON LOADING STATE
========================================================= */

function setButtonBusy(button, busy, busyText = "Please wait...") {
    if (!button) {
        return;
    }

    if (busy) {
        if (!button.dataset.idleLabel) {
            button.dataset.idleLabel = button.textContent;
        }

        button.disabled = true;
        button.textContent = busyText;

    } else {
        button.disabled = false;

        if (button.dataset.idleLabel) {
            button.textContent = button.dataset.idleLabel;
            delete button.dataset.idleLabel;
        }
    }
}


/* =========================================================
   7. BROWSER STORAGE
========================================================= */

const Storage = {
    read(key, fallback) {
        try {
            const value = localStorage.getItem(key);

            return value === null
                ? fallback
                : JSON.parse(value);

        } catch (error) {
            console.warn(`Could not read storage key: ${key}`, error);
            return fallback;
        }
    },

    write(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;

        } catch (error) {
            console.error("Browser storage failed:", error);
            Notifications.error(
                "Could not save information in browser storage."
            );
            return false;
        }
    },

    getProfile() {
        const profile = this.read(
            CONFIG.storageKeys.profile,
            {}
        );

        return {
            name: profile.name || "Workspace User",
            email: profile.email || ""
        };
    },

    saveProfile(profile) {
        return this.write(
            CONFIG.storageKeys.profile,
            profile
        );
    },

    getSettings() {
        const settings = this.read(
            CONFIG.storageKeys.settings,
            {}
        );

        return {
            theme: settings.theme === "dark" ? "dark" : "light",
            compactMode: Boolean(settings.compactMode),
            notifications: settings.notifications !== false
        };
    },

    saveSettings(settings) {
        return this.write(
            CONFIG.storageKeys.settings,
            settings
        );
    },

    hasVisited() {
        try {
            return localStorage.getItem(
                CONFIG.storageKeys.visited
            ) === "true";
        } catch {
            return true;
        }
    },

    markVisited() {
        try {
            localStorage.setItem(
                CONFIG.storageKeys.visited,
                "true"
            );
        } catch (error) {
            console.warn("Could not save welcome status.", error);
        }
    }
};


/* =========================================================
   8. NAVIGATION
========================================================= */

const Navigation = {
    show(pageName) {
        if (!pageElements[pageName]) {
            console.warn("Unknown page:", pageName);
            return;
        }

        state.currentPage = pageName;

        Object.entries(pageElements).forEach(([name, element]) => {
            if (element) {
                element.hidden = name !== pageName;
            }
        });

        DOM.queryAll("[data-page]").forEach(button => {
            const active = button.dataset.page === pageName;

            button.classList.toggle("active", active);

            if (button.classList.contains("nav-item")) {
                if (active) {
                    button.setAttribute("aria-current", "page");
                } else {
                    button.removeAttribute("aria-current");
                }
            }
        });

        const isDashboard = pageName === "dashboard";

        DOM.hidden(DOM.get("menuButton"), !isDashboard);
        DOM.hidden(DOM.get("backButton"), isDashboard);

        this.closeSidebar();

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });

        this.loadPageData(pageName);
    },

    async loadPageData(pageName) {
        switch (pageName) {
            case "dashboard":
                await Dashboard.load();
                break;

            case "projects":
                await Projects.load();
                break;

            case "saved":
                await SavedItems.load();
                break;

            case "history":
                await History.load();
                break;

            case "career-tracker":
                await CareerTracker.load();
                break;

            case "account":
                Account.load();
                break;

            case "settings":
                Settings.load();
                break;
        }
    },

    openSidebar() {
        const sidebar = DOM.get("sidebar");

        if (!sidebar) return;

        sidebar.classList.add("active");

        DOM.get("menuButton")?.setAttribute(
            "aria-expanded",
            "true"
        );
    },

    closeSidebar() {
        DOM.get("sidebar")?.classList.remove("active");

        DOM.get("menuButton")?.setAttribute(
            "aria-expanded",
            "false"
        );
    },

    toggleSidebar() {
    const sidebar = DOM.get("sidebar");
    const mainContent = document.querySelector(".main-content");

    if (!sidebar) return;

    if (window.innerWidth <= 768) {
        sidebar.classList.toggle("active");

        DOM.get("menuButton")?.setAttribute(
            "aria-expanded",
            sidebar.classList.contains("active") ? "true" : "false"
        );
    } else {
        sidebar.classList.toggle("collapsed");
        mainContent?.classList.toggle("sidebar-collapsed");

        DOM.get("menuButton")?.setAttribute(
            "aria-expanded",
            sidebar.classList.contains("collapsed") ? "false" : "true"
        );
    }
    }
};


/* =========================================================
   9. PROJECT MANAGEMENT
========================================================= */

const Projects = {
    async load() {
        const container = DOM.get("projectsList");

        if (container) {
            container.textContent = "Loading projects...";
        }

        try {
            const data = await API.get(CONFIG.api.projects);

            state.projects = getArrayResponse(data, "projects");

            this.render();
            Dashboard.updateCounts();

        } catch (error) {
            if (container) {
                container.textContent = error.message;
            }

            Notifications.error(error.message);
        }
    },

    render() {
        const container = DOM.get("projectsList");

        if (!container) return;

        DOM.clear(container);

        if (!state.projects.length) {
            container.appendChild(
                DOM.element(
                    "p",
                    "empty-state",
                    "No projects yet. Create your first project above."
                )
            );
            return;
        }

        state.projects.forEach(project => {
            const card = DOM.element("article", "project-card");

            card.appendChild(
                DOM.element("h3", "", project.title || "Untitled Project")
            );

            card.appendChild(
                DOM.element(
                    "p",
                    "",
                    project.description || "No description."
                )
            );

            card.appendChild(
                DOM.element(
                    "span",
                    "project-category",
                    project.category || "Uncategorized"
                )
            );

            card.appendChild(
                DOM.element(
                    "span",
                    "project-status",
                    project.status || "Planning"
                )
            );

            card.appendChild(
                DOM.element(
                    "small",
                    "item-date",
                    `Created: ${formatDate(project.created_at)}`
                )
            );

            const actions = DOM.element("div", "item-actions");

            actions.appendChild(
                DOM.button(
                    "Edit",
                    "edit-project",
                    project.id
                )
            );

            actions.appendChild(
                DOM.button(
                    "Delete",
                    "delete-project",
                    project.id,
                    "danger-button"
                )
            );

            card.appendChild(actions);
            container.appendChild(card);
        });
    },

    resetForm() {
        DOM.get("projectForm")?.reset();

        state.editingProjectId = null;

        DOM.text("projectFormHeading", "Create a Project");
        DOM.text("saveProjectButton", "Save Project");
    },

    async save(event) {
        event.preventDefault();

        if (state.isProjectSaving) return;

        const button = DOM.get("saveProjectButton");

        const project = {
            title: DOM.value("projectTitle"),
            description: DOM.value("projectDescription"),
            category: DOM.value("projectCategory"),
            status: DOM.value("projectStatus")
        };

        if (!validateRequired(project)) {
            Notifications.error("Complete all required project fields.");
            return;
        }

        if (project.title.length > CONFIG.limits.projectTitle) {
            Notifications.error("Project title is too long.");
            return;
        }

        if (
            project.description.length >
            CONFIG.limits.projectDescription
        ) {
            Notifications.error("Project description is too long.");
            return;
        }

        if (!CONFIG.projectStatuses.includes(project.status)) {
            Notifications.error("Invalid project status.");
            return;
        }

        const editing = state.editingProjectId !== null;

        const url = editing
            ? `${CONFIG.api.projects}/${state.editingProjectId}`
            : CONFIG.api.projects;

        state.isProjectSaving = true;
        setButtonBusy(button, true, "Saving...");

        try {
            if (editing) {
                await API.put(url, project);
            } else {
                await API.post(url, project);
            }

            Notifications.success(
                editing
                    ? "Project updated successfully."
                    : "Project created successfully."
            );

            this.resetForm();

            await this.load();
            await History.load();
            await Dashboard.load();

        } catch (error) {
            Notifications.error(error.message);

        } finally {
            state.isProjectSaving = false;

            if (button) {
                button.disabled = false;
                button.textContent = state.editingProjectId
                    ? "Update Project"
                    : "Save Project";
            }
        }
    },

    edit(id) {
        const project = state.projects.find(
            item => String(item.id) === String(id)
        );

        if (!project) {
            Notifications.error("Project not found.");
            return;
        }

        state.editingProjectId = project.id;

        DOM.get("projectTitle").value = project.title || "";
        DOM.get("projectDescription").value =
            project.description || "";

        DOM.get("projectCategory").value =
            project.category || "";

        DOM.get("projectStatus").value =
            project.status || "Planning";

        DOM.text("projectFormHeading", "Edit Project");
        DOM.text("saveProjectButton", "Update Project");

        DOM.get("projectForm")?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    },

    async delete(id) {
        if (!isValidId(id)) {
            Notifications.error("Invalid project identifier.");
            return;
        }

        if (!window.confirm("Delete this project permanently?")) {
            return;
        }

        try {
            await API.delete(`${CONFIG.api.projects}/${id}`);

            Notifications.success("Project deleted.");

            await this.load();
            await History.load();
            await Dashboard.load();

        } catch (error) {
            Notifications.error(error.message);
        }
    }
};


/* =========================================================
   10. SAVED ITEMS
========================================================= */

const SavedItems = {
    async load() {
        const container = DOM.get("savedItemsList");

        if (container) {
            container.textContent = "Loading saved items...";
        }

        try {
            const data = await API.get(CONFIG.api.savedItems);

            state.savedItems = getArrayResponse(data, "items");

            this.render();
            Dashboard.updateCounts();

        } catch (error) {
            if (container) {
                container.textContent = error.message;
            }

            Notifications.error(error.message);
        }
    },

    render() {
        const container = DOM.get("savedItemsList");

        if (!container) return;

        DOM.clear(container);

        if (!state.savedItems.length) {
            container.appendChild(
                DOM.element(
                    "p",
                    "empty-state",
                    "You have not saved any items yet."
                )
            );
            return;
        }

        state.savedItems.forEach(item => {
            const card = DOM.element("article", "saved-item-card");

            card.appendChild(
                DOM.element("h3", "", item.title || "Untitled")
            );

            card.appendChild(
                DOM.element(
                    "p",
                    "",
                    item.description || "No notes added."
                )
            );

            card.appendChild(
                DOM.element(
                    "span",
                    "item-category",
                    item.item_type || "General"
                )
            );

            card.appendChild(
                DOM.element(
                    "small",
                    "item-date",
                    formatDate(item.created_at)
                )
            );

            const url = safeUrl(item.source_url);

            if (url) {
                const link = DOM.element("a", "", "Open source");

                link.href = url;
                link.target = "_blank";
                link.rel = "noopener noreferrer";

                card.appendChild(link);
            }

            card.appendChild(
                DOM.button(
                    "Delete",
                    "delete-saved-item",
                    item.id,
                    "danger-button"
                )
            );

            container.appendChild(card);
        });
    },

    async save(event) {
        event.preventDefault();

        if (state.isItemSaving) return;

        const button = DOM.get("saveItemButton");

        const item = {
            title: DOM.value("savedItemTitle"),
            description: DOM.value("savedItemDescription"),
            item_type: DOM.value("savedItemType"),
            source_url: DOM.value("savedItemUrl")
        };

        if (!item.title) {
            Notifications.error("Enter an item title.");
            return;
        }

        if (item.title.length > CONFIG.limits.savedItemTitle) {
            Notifications.error("The title is too long.");
            return;
        }

        if (item.source_url && !safeUrl(item.source_url)) {
            Notifications.error("Enter a valid HTTP or HTTPS URL.");
            return;
        }

        state.isItemSaving = true;
        setButtonBusy(button, true, "Saving...");

        try {
            await API.post(CONFIG.api.savedItems, item);

            DOM.get("savedItemForm")?.reset();

            Notifications.success("Item saved successfully.");

            await this.load();
            await History.load();
            await Dashboard.load();

        } catch (error) {
            Notifications.error(error.message);

        } finally {
            state.isItemSaving = false;
            setButtonBusy(button, false);
        }
    },

    async delete(id) {
        if (!isValidId(id)) {
            Notifications.error("Invalid item identifier.");
            return;
        }

        if (!window.confirm("Delete this saved item?")) {
            return;
        }

        try {
            await API.delete(`${CONFIG.api.savedItems}/${id}`);

            Notifications.success("Saved item deleted.");

            await this.load();
            await History.load();
            await Dashboard.load();

        } catch (error) {
            Notifications.error(error.message);
        }
    }
};


/* =========================================================
   11. ACTIVITY HISTORY
========================================================= */

const History = {
    async load() {
        const container = DOM.get("historyList");

        if (container) {
            container.textContent = "Loading history...";
        }

        try {
            const data = await API.get(CONFIG.api.history);

            state.history = getArrayResponse(data, "history");

            this.render();
            this.renderPreview();

        } catch (error) {
            if (container) {
                container.textContent = error.message;
            }
        }
    },

    render() {
        const container = DOM.get("historyList");

        if (!container) return;

        DOM.clear(container);

        if (!state.history.length) {
            container.appendChild(
                DOM.element(
                    "p",
                    "empty-state",
                    "Your activity timeline is empty."
                )
            );
            return;
        }

        state.history.forEach(item => {
            const entry = DOM.element("article", "history-item");

            entry.appendChild(
                DOM.element(
                    "h3",
                    "",
                    item.description || item.activity_type || "Activity"
                )
            );

            entry.appendChild(
                DOM.element(
                    "small",
                    "item-date",
                    formatDate(item.created_at)
                )
            );

            container.appendChild(entry);
        });
    },

    renderPreview() {
        const container = DOM.get("activityPreview");

        if (!container) return;

        DOM.clear(container);

        if (!state.history.length) {
            container.appendChild(
                DOM.element(
                    "p",
                    "",
                    "Your recent activity will appear here."
                )
            );
            return;
        }

        state.history.slice(0, 3).forEach(item => {
            const row = DOM.element("div", "activity-item");

            row.appendChild(
                DOM.element(
                    "span",
                    "",
                    item.description || item.activity_type || "Activity"
                )
            );

            row.appendChild(
                DOM.element(
                    "small",
                    "",
                    formatDate(item.created_at)
                )
            );

            container.appendChild(row);
        });
    }
};


/* =========================================================
   12. PROJECT BUILDER
========================================================= */

const ProjectBuilder = {
    /**
     * The existing Flask route returns HTML.
     * This parser copies only approved tags and text.
     * Attributes, scripts and event handlers are discarded.
     */

    renderSafeHTML(container, html) {
        const parsed = new DOMParser().parseFromString(
            String(html || ""),
            "text/html"
        );

        const allowedTags = new Set([
            "H2", "H3", "P", "STRONG",
            "EM", "OL", "UL", "LI"
        ]);

        const copyNode = (source, destination) => {
            if (source.nodeType === Node.TEXT_NODE) {
                destination.appendChild(
                    document.createTextNode(source.textContent)
                );
                return;
            }

            if (source.nodeType !== Node.ELEMENT_NODE) {
                return;
            }

            if (!allowedTags.has(source.tagName)) {
                source.childNodes.forEach(child => {
                    copyNode(child, destination);
                });
                return;
            }

            const safe = document.createElement(
                source.tagName.toLowerCase()
            );

            source.childNodes.forEach(child => {
                copyNode(child, safe);
            });

            destination.appendChild(safe);
        };

        DOM.clear(container);

        parsed.body.childNodes.forEach(node => {
            copyNode(node, container);
        });
    },

    async generate(event) {
        event.preventDefault();

        const button = DOM.get("generateProject");
        const result = DOM.get("projectResult");

        const idea = DOM.value("projectIdea");
        const projectType = DOM.value("projectType");

        if (!idea) {
            Notifications.error("Describe your project idea first.");
            return;
        }

        setButtonBusy(button, true, "Generating...");

        try {
            const data = await API.post(
                CONFIG.api.generateProject,
                {
                    idea,
                    project_type: projectType
                }
            );

            this.renderSafeHTML(result, data.result);

            DOM.hidden(result, false);

            Notifications.success(
                data.message || "Project plan generated."
            );

            await History.load();
            await Dashboard.load();

        } catch (error) {
            Notifications.error(error.message);

        } finally {
            setButtonBusy(button, false);
        }
    }
};


/* =========================================================
   13. SERVICE FINDER
========================================================= */

const ServiceFinder = {
    async find(event) {
        event.preventDefault();

        const button = DOM.get("findServiceButton");
        const result = DOM.get("serviceResult");

        const problem = DOM.value("businessProblem");
        const budget = DOM.value("businessBudget");

        if (!problem || !budget) {
            Notifications.error("Select a business need and budget.");
            return;
        }

        setButtonBusy(button, true, "Finding solutions...");

        try {
            const data = await API.post(
                CONFIG.api.findService,
                {
                    problem,
                    budget
                }
            );

            DOM.clear(result);

            result.appendChild(
                DOM.element("h2", "", "Recommended Solution")
            );

            result.appendChild(
                DOM.element("p", "", data.recommendation)
            );

            DOM.hidden(result, false);

            Notifications.success(
                data.message || "Recommendation generated."
            );

            await History.load();

        } catch (error) {
            Notifications.error(error.message);

        } finally {
            setButtonBusy(button, false);
        }
    }
};


/* =========================================================
   14. PRODUCT COMPARISON
========================================================= */

const ProductComparison = {
    readProduct(prefix) {
        return {
            name: DOM.value(`${prefix}Name`),
            price: Number(DOM.value(`${prefix}Price`)),
            rating: Number(DOM.value(`${prefix}Rating`)),
            features: DOM.value(`${prefix}Features`)
        };
    },

    validate(product) {
        return (
            product.name.length > 0 &&
            Number.isFinite(product.price) &&
            product.price >= 0 &&
            Number.isFinite(product.rating) &&
            product.rating >= 0 &&
            product.rating <= 5
        );
    },

    createTable(products) {
        const table = document.createElement("table");
        table.className = "comparison-table";

        const rows = [
            ["Metric", products[0].name, products[1].name],
            [
                "Price",
                `₹${products[0].price.toFixed(2)}`,
                `₹${products[1].price.toFixed(2)}`
            ],
            [
                "Rating",
                `${products[0].rating}/5`,
                `${products[1].rating}/5`
            ],
            [
                "Features",
                products[0].features || "Not provided",
                products[1].features || "Not provided"
            ]
        ];

        rows.forEach((row, index) => {
            const tr = document.createElement("tr");

            row.forEach(value => {
                const cell = document.createElement(
                    index === 0 ? "th" : "td"
                );

                cell.textContent = value;
                tr.appendChild(cell);
            });

            table.appendChild(tr);
        });

        return table;
    },

    getConclusion(a, b) {
        if (a.price === b.price && a.rating === b.rating) {
            return "Both products have the same price and rating. Compare their features.";
        }

        const aDominates =
            a.price <= b.price &&
            a.rating >= b.rating &&
            (a.price < b.price || a.rating > b.rating);

        const bDominates =
            b.price <= a.price &&
            b.rating >= a.rating &&
            (b.price < a.price || b.rating > a.rating);

        if (aDominates) {
            return `${a.name} has a better price-rating combination based on your entries.`;
        }

        if (bDominates) {
            return `${b.name} has a better price-rating combination based on your entries.`;
        }

        if (a.price < b.price) {
            return `${a.name} is cheaper. ${b.name} may still offer better value depending on features and ratings.`;
        }

        if (b.price < a.price) {
            return `${b.name} is cheaper. ${a.name} may still offer better value depending on features and ratings.`;
        }

        return "The products have different ratings. Compare their features and suitability.";
    },

    compare(event) {
        event.preventDefault();

        const a = this.readProduct("productA");
        const b = this.readProduct("productB");

        if (!this.validate(a) || !this.validate(b)) {
            Notifications.error(
                "Enter valid names, prices and ratings between 0 and 5."
            );
            return;
        }

        const result = DOM.get("comparisonResult");

        DOM.clear(result);

        result.appendChild(
            DOM.element("h2", "", "Comparison Results")
        );

        result.appendChild(
            this.createTable([a, b])
        );

        result.appendChild(
            DOM.element(
                "p",
                "comparison-conclusion",
                this.getConclusion(a, b)
            )
        );

        result.appendChild(
            DOM.element(
                "small",
                "",
                "This comparison uses only the information you entered. It does not independently verify prices, specifications or reviews."
            )
        );

        DOM.hidden(result, false);

        result.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }
};


/* =========================================================
   15. CAREER TRACKER
========================================================= */

const CareerTracker = {
    async load() {
        const container = DOM.get("jobList");

        if (container) {
            container.textContent = "Loading applications...";
        }

        try {
            const data = await API.get(CONFIG.api.jobs);

            state.jobs = getArrayResponse(data, "jobs");

            this.render();
            Dashboard.updateCounts();

        } catch (error) {
            if (container) {
                container.textContent = error.message;
            }

            Notifications.error(error.message);
        }
    },

    render() {
        const container = DOM.get("jobList");

        if (!container) return;

        DOM.clear(container);

        if (!state.jobs.length) {
            container.appendChild(
                DOM.element(
                    "p",
                    "empty-state",
                    "No opportunities added yet."
                )
            );
            return;
        }

        state.jobs.forEach(job => {
            const card = DOM.element("article", "job-card");

            card.appendChild(
                DOM.element("h3", "", job.job_title || "Untitled role")
            );

            card.appendChild(
                DOM.element("p", "", job.company || "Unknown company")
            );

            card.appendChild(
                DOM.element("span", "job-status", job.status || "Saved")
            );

            card.appendChild(
                DOM.element(
                    "small",
                    "item-date",
                    formatDate(job.created_at)
                )
            );

            const actions = DOM.element("div", "item-actions");

            actions.appendChild(
                DOM.button("Edit", "edit-job", job.id)
            );

            actions.appendChild(
                DOM.button(
                    "Delete",
                    "delete-job",
                    job.id,
                    "danger-button"
                )
            );

            card.appendChild(actions);
            container.appendChild(card);
        });
    },

    resetForm() {
        DOM.get("jobForm")?.reset();

        state.editingJobId = null;

        DOM.text("addJobButton", "Add Opportunity");
    },

    async save(event) {
        event.preventDefault();

        if (state.isJobSaving) return;

        const button = DOM.get("addJobButton");

        const job = {
            job_title: DOM.value("jobTitle"),
            company: DOM.value("companyName"),
            status: DOM.value("jobStatus")
        };

        if (!validateRequired(job)) {
            Notifications.error("Complete all job application fields.");
            return;
        }

        if (!CONFIG.jobStatuses.includes(job.status)) {
            Notifications.error("Invalid application status.");
            return;
        }

        const editing = state.editingJobId !== null;

        const url = editing
            ? `${CONFIG.api.jobs}/${state.editingJobId}`
            : CONFIG.api.addJob;

        state.isJobSaving = true;
        setButtonBusy(button, true, "Saving...");

        try {
            if (editing) {
                await API.put(url, job);
            } else {
                await API.post(url, job);
            }

            Notifications.success(
                editing
                    ? "Application updated."
                    : "Opportunity added."
            );

            this.resetForm();

            await this.load();
            await History.load();
            await Dashboard.load();

        } catch (error) {
            Notifications.error(error.message);

        } finally {
            state.isJobSaving = false;

            if (button) {
                button.disabled = false;
                button.textContent = state.editingJobId
                    ? "Update Opportunity"
                    : "Add Opportunity";
            }
        }
    },

    edit(id) {
        const job = state.jobs.find(
            item => String(item.id) === String(id)
        );

        if (!job) {
            Notifications.error("Application not found.");
            return;
        }

        state.editingJobId = job.id;

        DOM.get("jobTitle").value = job.job_title || "";
        DOM.get("companyName").value = job.company || "";
        DOM.get("jobStatus").value = job.status || "Saved";

        DOM.text("addJobButton", "Update Opportunity");

        DOM.get("jobForm")?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    },

    async delete(id) {
        if (!isValidId(id)) {
            Notifications.error("Invalid application identifier.");
            return;
        }

        if (!window.confirm("Delete this application?")) {
            return;
        }

        try {
            await API.delete(`${CONFIG.api.jobs}/${id}`);

            Notifications.success("Application deleted.");

            await this.load();
            await History.load();
            await Dashboard.load();

        } catch (error) {
            Notifications.error(error.message);
        }
    }
};


/* =========================================================
   16. ACCOUNT MANAGEMENT
========================================================= */

const Account = {
    load() {
        const profile = Storage.getProfile();

        DOM.get("accountName").value = profile.name;
        DOM.get("accountEmail").value = profile.email;

        this.render(profile);
    },

    render(profile) {
        const name = profile.name || "Workspace User";
        const email = profile.email || "No email provided";
        const initials = getInitials(name);

        DOM.text("sidebarUserName", name);
        DOM.text("accountInitials", initials);
        DOM.text("topbarInitials", initials);
        DOM.text("accountPageInitials", initials);

        DOM.text("accountDisplayName", name);
        DOM.text("accountDisplayEmail", email);
    },

    save(event) {
        event.preventDefault();

        const profile = {
            name: DOM.value("accountName"),
            email: DOM.value("accountEmail")
        };

        if (!profile.name) {
            Notifications.error("Enter your name.");
            return;
        }

        if (profile.name.length > CONFIG.limits.accountName) {
            Notifications.error("Your name is too long.");
            return;
        }

        if (profile.email.length > CONFIG.limits.accountEmail) {
            Notifications.error("Your email address is too long.");
            return;
        }

        if (!Storage.saveProfile(profile)) {
            return;
        }

        this.render(profile);

        Notifications.success("Profile updated successfully.");
    }
};


/* =========================================================
   17. SETTINGS
========================================================= */

const Settings = {
    load() {
        const settings = Storage.getSettings();

        DOM.get("themeSetting").value = settings.theme;
        DOM.get("compactModeSetting").checked =
            settings.compactMode;

        DOM.get("notificationsSetting").checked =
            settings.notifications;

        this.apply(settings);
    },

    apply(settings) {
        document.documentElement.dataset.theme = settings.theme;

        document.body.classList.toggle(
            "compact-mode",
            settings.compactMode
        );
    },

    save(event) {
        event.preventDefault();

        const settings = {
            theme: DOM.get("themeSetting").value,
            compactMode: DOM.get("compactModeSetting").checked,
            notifications: DOM.get("notificationsSetting").checked
        };

        if (!["light", "dark"].includes(settings.theme)) {
            Notifications.error("Invalid theme selection.");
            return;
        }

        if (!Storage.saveSettings(settings)) {
            return;
        }

        this.apply(settings);

        Notifications.success("Settings saved.");
    }
};


/* =========================================================
   18. DASHBOARD
========================================================= */

const Dashboard = {
    updateCounts() {
        DOM.text("projectCount", state.projects.length);
        DOM.text("savedCount", state.savedItems.length);
        DOM.text("jobCount", state.jobs.length);
    },

    async load() {
        const requests = [
            API.get(CONFIG.api.projects),
            API.get(CONFIG.api.savedItems),
            API.get(CONFIG.api.jobs),
            API.get(CONFIG.api.history)
        ];

        const results = await Promise.allSettled(requests);

        if (results[0].status === "fulfilled") {
            state.projects = getArrayResponse(
                results[0].value,
                "projects"
            );
        }

        if (results[1].status === "fulfilled") {
            state.savedItems = getArrayResponse(
                results[1].value,
                "items"
            );
        }

        if (results[2].status === "fulfilled") {
            state.jobs = getArrayResponse(
                results[2].value,
                "jobs"
            );
        }

        if (results[3].status === "fulfilled") {
            state.history = getArrayResponse(
                results[3].value,
                "history"
            );

            History.renderPreview();
        }

        this.updateCounts();

        const failed = results.some(
            result => result.status === "rejected"
        );

        if (failed && !state.dashboardLoaded) {
            console.warn(
                "Some dashboard data could not be loaded."
            );
        }

        state.dashboardLoaded = true;
    }
};


/* =========================================================
   19. CHAT INTERFACE
========================================================= */

/**
 * Important:
 * The current Flask backend does not contain a real AI model.
 * Therefore, this interface must not invent AI responses.
 * The actual AI endpoint will be added separately.
 */

const Chat = {
    addMessage(message, sender) {
        const container = DOM.get("chatMessages");

        if (!container) return;

        container.querySelector(".chat-welcome")?.remove();

        const bubble = DOM.element(
            "div",
            `chat-message chat-message-${sender}`
        );

        bubble.appendChild(
            DOM.element("p", "", message)
        );

        container.appendChild(bubble);

        container.scrollTop = container.scrollHeight;
    },

    send(event) {
        event.preventDefault();

        const input = DOM.get("chatInput");
        const message = input.value.trim();

        if (!message) return;

        this.addMessage(message, "user");

        input.value = "";

        this.addMessage(
            "The chat interface is ready, but no language model is connected yet. This is not an AI-generated response. A real AI backend still needs to be implemented.",
            "assistant"
        );
    }
};


/* =========================================================
   20. FILE ATTACHMENTS
========================================================= */

/**
 * Current functionality:
 * - File type validation
 * - File size validation
 * - Filename display
 *
 * Not implemented:
 * - Server upload
 * - PDF text extraction
 * - Image processing
 */

const Attachments = {
    select(event) {
        const file = event.target.files?.[0];

        if (!file) {
            DOM.text("fileName", "Attach a file");
            return;
        }

        if (!CONFIG.allowedFiles.includes(file.type)) {
            Notifications.error(
                "Only PDF, PNG and JPEG files are supported."
            );

            event.target.value = "";
            DOM.text("fileName", "Attach a file");
            return;
        }

        if (file.size > CONFIG.limits.fileSize) {
            Notifications.error(
                "File size must not exceed 5 MB."
            );

            event.target.value = "";
            DOM.text("fileName", "Attach a file");
            return;
        }

        DOM.text("fileName", file.name);

        Notifications.success(
            "File selected. Upload and processing are not connected yet."
        );
    }
};


/* =========================================================
   21. WELCOME MODAL
========================================================= */

const WelcomeModal = {
    show() {
        if (!Storage.hasVisited()) {
            DOM.hidden(DOM.get("welcomeModal"), false);
        }
    },

    close() {
        DOM.hidden(DOM.get("welcomeModal"), true);
        Storage.markVisited();
    }
};


/* =========================================================
   22. EVENT REGISTRATION
========================================================= */

function registerNavigationEvents() {
    DOM.queryAll("[data-page]").forEach(button => {
        button.addEventListener("click", () => {
            Navigation.show(button.dataset.page);
        });
    });

   DOM.get("menuButton")?.addEventListener("click", () => {
    const sidebar = DOM.get("sidebar");
    const mainContent = document.querySelector(".main-content");

    if (!sidebar || !mainContent) return;

    if (window.innerWidth <= 768) {
        sidebar.classList.toggle("active");
    } else {
        sidebar.classList.toggle("collapsed");
        mainContent.classList.toggle("sidebar-collapsed");
    }
});

    document.addEventListener("click", event => {
        const sidebar = DOM.get("sidebar");
        const menu = DOM.get("menuButton");

        if (
            sidebar?.classList.contains("active") &&
            !sidebar.contains(event.target) &&
            !menu?.contains(event.target)
        ) {
            Navigation.closeSidebar();
        }
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            Navigation.closeSidebar();

            if (!DOM.get("welcomeModal")?.hidden) {
                WelcomeModal.close();
            }
        }
    });
}


function registerFormEvents() {
    DOM.get("projectForm")?.addEventListener(
        "submit",
        event => Projects.save(event)
    );

    DOM.get("savedItemForm")?.addEventListener(
        "submit",
        event => SavedItems.save(event)
    );

    DOM.get("projectBuilderForm")?.addEventListener(
        "submit",
        event => ProjectBuilder.generate(event)
    );

    DOM.get("serviceFinderForm")?.addEventListener(
        "submit",
        event => ServiceFinder.find(event)
    );

    DOM.get("comparisonForm")?.addEventListener(
        "submit",
        event => ProductComparison.compare(event)
    );

    DOM.get("jobForm")?.addEventListener(
        "submit",
        event => CareerTracker.save(event)
    );

    DOM.get("accountForm")?.addEventListener(
        "submit",
        event => Account.save(event)
    );

    DOM.get("settingsForm")?.addEventListener(
        "submit",
        event => Settings.save(event)
    );

    DOM.get("chatForm")?.addEventListener(
        "submit",
        event => Chat.send(event)
    );

    DOM.queryAll("[data-action='cancel-project-edit']").forEach(button => {
        button.addEventListener("click", () => {
            Projects.resetForm();
        });
    });

    DOM.queryAll("[data-action='cancel-job-edit']").forEach(button => {
        button.addEventListener("click", () => {
            CareerTracker.resetForm();
        });
    });
}


function registerDynamicActions() {
    document.addEventListener("click", event => {
        const button = event.target.closest("[data-action]");

        if (!button) return;

        const { action, id } = button.dataset;

        switch (action) {
            case "edit-project":
                Projects.edit(id);
                break;

            case "delete-project":
                Projects.delete(id);
                break;

            case "delete-saved-item":
                SavedItems.delete(id);
                break;

            case "edit-job":
                CareerTracker.edit(id);
                break;

            case "delete-job":
                CareerTracker.delete(id);
                break;
        }
    });
}


function registerAttachmentEvents() {
    DOM.get("attachButton")?.addEventListener("click", () => {
        DOM.get("fileInput")?.click();
    });

    DOM.get("fileInput")?.addEventListener(
        "change",
        event => Attachments.select(event)
    );
}


function registerModalEvents() {
    DOM.get("closeModal")?.addEventListener(
        "click",
        () => WelcomeModal.close()
    );

    DOM.get("getStarted")?.addEventListener(
        "click",
        () => WelcomeModal.close()
    );
}


/* =========================================================
   23. APPLICATION INITIALIZATION
========================================================= */

function initializeApplication() {
    registerNavigationEvents();
    registerFormEvents();
    registerDynamicActions();
    registerAttachmentEvents();
    registerModalEvents();

    Account.render(Storage.getProfile());
    Settings.apply(Storage.getSettings());

    Navigation.show("dashboard");
    WelcomeModal.show();

    console.info("AI Assistant workspace initialized.");
}


/* =========================================================
   24. START APPLICATION
========================================================= */

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeApplication,
        { once: true }
    );
} else {
    initializeApplication();
}


/* =========================================================
   BACKEND INTEGRATION CONTRACT
========================================================= */

/*
Required Flask routes:

PROJECTS
GET    /api/projects
POST   /api/projects
PUT    /api/projects/<int:project_id>
DELETE /api/projects/<int:project_id>

SAVED ITEMS
GET    /api/saved-items
POST   /api/saved-items
DELETE /api/saved-items/<int:item_id>

HISTORY
GET    /api/history

CAREER TRACKER
GET    /jobs
POST   /add-job
PUT    /jobs/<int:job_id>
DELETE /jobs/<int:job_id>

EXISTING ROUTES
POST   /generate-project
POST   /find-service

RESPONSE FORMAT

Successful collection endpoints should return JSON arrays,
or objects containing the corresponding collection:

[
    {
        "id": 1,
        "title": "Example",
        "created_at": "2026-12-31 12:00:00"
    }
]

Error responses should use:

{
    "error": "A useful explanation."
}

The frontend is prepared for these routes. They must exist
in Flask before their respective features can work.
*/
