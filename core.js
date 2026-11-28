// Shared state from the inline phpVars object (a global `const`, not a window property).
var __pv = (typeof phpVars !== 'undefined') ? phpVars : (window.phpVars || {});
// Read the live token: phpVars.csrf can be stale if the cookie was refreshed.
function getCsrfToken() {
    const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]*)/);
    return match ? decodeURIComponent(match[1]) : (__pv.csrf || '');
}
var csrf = getCsrfToken();
var currentDir = __pv.currentDir || '/';
var isEnc = __pv.isEnc || '0';
var key = __pv.encryptionKey ? CryptoJS.enc.Utf8.parse(__pv.encryptionKey) : null;
var homeDir = currentDir;
// Make the logo/home link point at the installed entry page, not a placeholder.
(function () {
    var link = document.getElementById('goHome');
    if (link) link.setAttribute('href', window.location.pathname + window.location.search);
})();
var updir = currentDir;
var currentPage = 1, totalPages = 1, currentSort = { column: 'name', direction: 'asc' };
var files = [], clipboard = { action: '', path: [] };

// isEnc can arrive as the string '1' or boolean true depending on PHP/json_encode.
function encOn(value) { return value === true || String(value) === '1'; }

// Parse the first JSON value in a response, ignoring any trailing PHP notices
// or stray bytes that would otherwise make JSON.parse throw.
function parseJsonResponse(text) {
    if (typeof text !== 'string') return text;
    const cleaned = text.trim();
    const start = cleaned.search(/[[{]/);
    if (start < 0) throw new Error('No JSON found in response');
    const open = cleaned[start];
    const close = open === '{' ? '}' : ']';
    const end = cleaned.lastIndexOf(close);
    return JSON.parse(cleaned.slice(start, end + 1));
}


/**
 * Escape a value before embedding it in an HTML string (text or quoted attribute).
 * Use for the few places where an HTML string is unavoidable (e.g. SweetAlert html).
 */
function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * TabManager Class - Modern Tab Management System
 * Provides a clean, consistent API for managing tabs
 */
class TabManager {
    constructor() {
        this.tabs = [];
        this.activeTabId = null;
        this.tabCounter = 0;
        this.containerId = 'location-tabs';
        this.contentContainerId = 'tabs-content';
        // Per-tab directory cache.  Key = tabId, Value = cache entry (see setTabCache).
        this._cache = new Map();
        // Max age in milliseconds before a cached listing is considered stale.
        this.CACHE_TTL = 60_000; // 60 s
    }

    /**
     * Initialize the tab manager
     * @param {Object} options - Initial options
     */
    init(options = {}) {
        this.containerId = options.containerId || this.containerId;
        this.contentContainerId = options.contentContainerId || this.contentContainerId;
        
        // Try to load saved tabs
        const loaded = this.loadFromStorage();
        
        // If no tabs loaded, create default tab
        if (!loaded || this.tabs.length === 0) {
            this.createTab({
                type: 'filemanager',
                path: options.currentDir || '/',
                name: 'Root',
                switchTo: true,
                skipInitialLoad: true // initializeFileManager() performs the first load
            });
        }
        
        this.render();
        this.attachEventListeners();
        
        return this;
    }

    /**
     * Create a new tab
     * @param {Object} options - Tab configuration
     * @param {string} options.type - 'filemanager' | 'editor' | 'search' | 'sql'
     * @param {string} options.path - Path/identifier for the tab
     * @param {string} options.name - Display name (optional, auto-generated if not provided)
     * @param {boolean} options.switchTo - Auto-switch to new tab (default: true)
     * @param {boolean} options.active - Whether tab is active (default: based on switchTo)
     * @returns {string} - The new tab ID
     */
    createTab(options = {}) {
        const defaults = {
            type: 'filemanager',
            path: '/',
            name: null,
            switchTo: true,
            active: undefined
        };
        
        const config = { ...defaults, ...options };
        
        // Generate unique ID
        const tabId = `tab-${Date.now()}-${++this.tabCounter}`;
        
        // Create tab object
        const tab = {
            id: tabId,
            type: config.type,
            path: config.path,
            name: config.name || this.getLastPathSegment(config.path),
            active: config.active !== undefined ? config.active : config.switchTo,
            createdAt: Date.now()
        };
        
        // Deactivate other tabs if this one should be active
        if (tab.active) {
            this.tabs.forEach(t => t.active = false);
        }
        
        // Add to tabs array
        this.tabs.push(tab);
        
        // Set as active if needed
        if (config.switchTo) {
            this.activeTabId = tabId;
        }
        
        // Update UI
        this.render();
        this.saveToStorage();
        
        // Show and load a new file-manager tab (editor tabs are shown by viewEditFile)
        if (config.switchTo && tab.type === 'filemanager' && !config.skipInitialLoad) {
            this.handleTabContent(tab);
        }
        
        console.log(`TabManager: Created tab ${tabId} of type '${config.type}' with path '${config.path}'`);
        
        return tabId;
    }

    /**
     * Switch to a specific tab
     * @param {string} tabId - The tab ID to activate
     * @returns {boolean} - Success status
     */
    activate(tabId) {
        const tab = this.tabs.find(t => t.id === tabId);
        if (!tab) {
            console.warn(`TabManager: Tab ${tabId} not found`);
            return false;
        }
        
        // Deactivate all tabs
        this.tabs.forEach(t => t.active = false);
        
        // Activate the selected tab
        tab.active = true;
        this.activeTabId = tabId;
        
        // Handle content visibility
        this.handleTabContent(tab);
        
        // Update UI
        this.render();
        this.saveToStorage();
        
        console.log(`TabManager: Activated tab ${tabId}`);
        
        return true;
    }

    /**
     * Close a tab
     * @param {string} tabId - The tab ID to close
     * @returns {boolean} - Success status
     */
    close(tabId) {
        // Don't close the last tab
        if (this.tabs.length <= 1) {
            console.warn('TabManager: Cannot close the last tab');
            return false;
        }
        
        const index = this.tabs.findIndex(t => t.id === tabId);
        if (index === -1) {
            console.warn(`TabManager: Tab ${tabId} not found`);
            return false;
        }
        
        const wasActive = this.tabs[index].active;
        const closedType = this.tabs[index].type;
        const closedPath = this.tabs[index].path;
        
        // Handle editor tab cleanup
        if (closedType === 'editor' && typeof window.saveOpenedFilesState === 'function') {
            window.saveOpenedFilesState(closedPath, 'remove');
        }

        // Evict cache entry for this tab
        this.invalidateTabCache(tabId);
        
        // Remove tab content element if it exists
        const contentEl = document.getElementById(`${tabId}-content`);
        if (contentEl) {
            contentEl.remove();
        }
        
        // Remove the tab
        this.tabs.splice(index, 1);
        
        // If closed tab was active, activate the previous tab
        if (wasActive && this.tabs.length > 0) {
            const newIndex = Math.min(index, this.tabs.length - 1);
            this.tabs[newIndex].active = true;
            this.activeTabId = this.tabs[newIndex].id;
            this.handleTabContent(this.tabs[newIndex]);
        }
        
        // Update UI
        this.render();
        this.saveToStorage();
        
        console.log(`TabManager: Closed tab ${tabId}`);
        
        return true;
    }

    /**
     * Update the path of a tab
     * @param {string} tabId - The tab ID (defaults to active tab)
     * @param {string} newPath - The new path
     * @param {string} newName - Optional new name
     */
    updatePath(newPath, tabId = null, newName = null) {
        const targetId = tabId || this.activeTabId;
        const tab = this.tabs.find(t => t.id === targetId);
        
        if (tab && !tabId && tab.type && tab.type !== 'filemanager') return; // never retarget an editor/sql/search tab to a directory
        if (tab) {
            tab.path = newPath;
            tab.name = newName || this.getLastPathSegment(newPath);
            this.render();
            this.saveToStorage();
            
            console.log(`TabManager: Updated tab ${targetId} path to '${newPath}'`);
        }
    }

    /**
     * Get the active tab
     * @returns {Object|null} - The active tab object
     */
    getActiveTab() {
        return this.tabs.find(t => t.id === this.activeTabId) || null;
    }

    /**
     * Get a tab by ID
     * @param {string} tabId - The tab ID
     * @returns {Object|null} - The tab object
     */
    getTab(tabId) {
        return this.tabs.find(t => t.id === tabId) || null;
    }

    /**
     * Get all tabs of a specific type
     * @param {string} type - Tab type
     * @returns {Array} - Array of tabs
     */
    getTabsByType(type) {
        return this.tabs.filter(t => t.type === type);
    }

    /**
     * Handle tab content visibility based on tab type
     * @param {Object} tab - The tab object
     */
    handleTabContent(tab) {
        // Hide all system tab panels (terminal, sql, network, config, setting, upload).
        // Exclude #file — that panel lives inside #fileManagerUI and must stay visible
        // whenever the file manager is active. Hiding it here is what caused files to
        // disappear until the user clicked the "Files" system tab button.
        document.querySelectorAll('[role="tabpanel"]').forEach(p => {
            if (p.id !== 'file') p.classList.add('hidden');
        });
        document.querySelectorAll('.tabs-panel').forEach(p => p.classList.add('hidden'));
        
        const fileManagerUI = document.getElementById('fileManagerUI');
        
        if (tab.type === 'filemanager') {
            // Show file manager UI
            if (fileManagerUI) {
                fileManagerUI.classList.remove('hidden');
                fileManagerUI.style.display = 'block';
            }
            
            // Selection belongs to the previous directory/tab
            if (typeof window.clearFileSelection === 'function') {
                window.clearFileSelection();
            }
            
            // Update current directory
            if (typeof window.setCurrentDir === 'function') {
                window.setCurrentDir(tab.path);
            } else {
                window.currentDir = tab.path;
            }
            
            // Update path display
            if (typeof window.updateCurrentPath === 'function') {
                window.updateCurrentPath();
            }
            
            // Update breadcrumbs
            if (typeof window.updateBreadcrumbs === 'function') {
                window.updateBreadcrumbs(tab.path);
            }

            // --- Tab cache check ---
            // Serve from cache if the listing for this tab is still fresh.
            // A network request is only sent when the cache is empty or stale.
            const cached = this.getTabCache(tab.id);
            if (cached && typeof window.renderFiles === 'function' && window.phpVars) {
                console.log(`TabManager: cache hit for tab ${tab.id} (${tab.path}), skipping loadDirectory`);

                // Re-populate fileManagerState from the snapshot
                if (window.fileManagerState) {
                    window.fileManagerState.files       = cached.files;
                    window.fileManagerState.totalPages  = cached.totalPages;
                    window.fileManagerState.totalItems  = cached.totalItems;
                    window.fileManagerState.itemsPerPage = cached.itemsPerPage;
                    window.fileManagerState.currentPage = 1;
                    window.fileManagerState.currentDir  = cached.dir;
                }

                // Render directly — no network round-trip
                window.renderFiles(
                    cached.files,
                    cached.dir,
                    window.getCsrfToken(),
                    __pv.encryptionKey,
                    window.phpVars.isEnc
                );

                if (typeof window.updateFileTableFooter === 'function') {
                    window.updateFileTableFooter();
                }
            } else {
                // Cache miss or stale — fetch from server
                if (typeof window.loadDirectory === 'function' && !!__pv.encryptionKey) {
                    const itemLimit = document.getElementById('itemLimit')?.value || '50';
                    window.loadDirectory(
                        tab.path,
                        1,
                        window.getCsrfToken(),
                        __pv.encryptionKey,
                        window.phpVars.isEnc,
                        itemLimit
                    );
                }
            }
        } else {
            // Hide file manager for editor/sql/search tabs
            if (fileManagerUI) {
                fileManagerUI.classList.add('hidden');
                fileManagerUI.style.display = 'none';
            }
            
            // Show specific tab content
            const contentEl = document.getElementById(`${tab.id}-content`);
            if (contentEl) {
                contentEl.classList.remove('hidden');
                
                // Refresh editor if needed
                if (tab.type === 'editor' && window.editor) {
                    setTimeout(() => {
                        if (window.editor.refresh) {
                            window.editor.refresh();
                        }
                    }, 10);
                }
            }
        }

        // Tab switches made through TabManager hide/show the terminal panel
        // without going through the [data-tabs-target] click handler. Re-evaluate
        // the document-level keydown listener here so Backspace/Enter are not
        // stolen by the terminal when it is no longer visible.
        if (typeof window.updateKeydownListener === 'function') {
            window.updateKeydownListener();
        }
    }

    /**
     * Render tabs to the DOM
     */
    render() {
        const container = document.getElementById(this.containerId);
        if (!container) {
            console.warn(`TabManager: Container ${this.containerId} not found`);
            return;
        }
        
        container.innerHTML = '';
        
        this.tabs.forEach(tab => {
            const li = document.createElement('li');
            li.className = 'mr-1 flex-shrink-0';
            li.setAttribute('role', 'presentation');
            
            const icon = this.getTabIcon(tab);
            const isActive = tab.active;
            
            const activeClasses = 'inline-flex items-center p-3 border-b-2 rounded-t-lg text-blue-600 border-blue-600 active dark:text-blue-500 dark:border-blue-500 bg-white dark:bg-gray-800 shadow-sm';
            const inactiveClasses = 'inline-flex items-center p-3 border-b-2 border-transparent rounded-t-lg hover:text-gray-600 hover:border-gray-300 dark:hover:text-gray-300 dark:hover:border-gray-300 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600';
            
            // Build the tab with DOM APIs so user-controlled filenames in
            // tab.name / tab.path can never be parsed as markup.
            const button = document.createElement('button');
            button.className = `${isActive ? activeClasses : inactiveClasses} transition-all duration-200 group`;
            button.setAttribute('data-tab-id', tab.id);
            button.type = 'button';
            button.setAttribute('role', 'tab');
            button.setAttribute('aria-selected', String(isActive));

            const iconEl = document.createElement('i');
            iconEl.className = `fas ${icon} mr-2 ${isActive ? 'text-blue-500' : 'group-hover:text-blue-400'} transition-colors`;
            button.appendChild(iconEl);

            const nameEl = document.createElement('span');
            nameEl.className = 'truncate max-w-[100px] md:max-w-[150px]';
            nameEl.setAttribute('title', tab.path);
            nameEl.textContent = tab.name;
            button.appendChild(nameEl);

            if (this.tabs.length > 1) {
                const closeIcon = document.createElement('i');
                closeIcon.className = 'fas fa-times ml-2 p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-full text-xs opacity-0 group-hover:opacity-100 hover:text-red-500 transition-all';
                closeIcon.setAttribute('data-close-tab', tab.id);
                closeIcon.setAttribute('title', 'Close tab');
                button.appendChild(closeIcon);
            }

            li.appendChild(button);
            container.appendChild(li);
        });
        
        // Scroll active tab into view
        this.scrollActiveTabIntoView();
        
        // Check for overflow
        this.checkOverflow();
    }

    /**
     * Get icon class based on tab type
     * @param {Object} tab - The tab object
     * @returns {string} - Font Awesome icon class
     */
    getTabIcon(tab) {
        switch (tab.type) {
            case 'filemanager':
                return tab.name === 'Root' || tab.name === 'Home' ? 'fa-home' : 'fa-folder';
            case 'editor':
                return 'fa-file-code';
            case 'sql':
                return 'fa-database';
            case 'search':
                return 'fa-search';
            case 'terminal':
                return 'fa-terminal';
            case 'network':
                return 'fa-network-wired';
            default:
                return 'fa-file';
        }
    }

    /**
     * Attach event listeners to tabs
     */
    attachEventListeners() {
        const container = document.getElementById(this.containerId);
        if (!container) return;
        
        // Remove existing listeners by cloning
        const newContainer = container.cloneNode(true);
        container.parentNode.replaceChild(newContainer, container);
        
        // Tab click handler
        newContainer.addEventListener('click', (e) => {
            const closeBtn = e.target.closest('[data-close-tab]');
            if (closeBtn) {
                e.stopPropagation();
                const tabId = closeBtn.dataset.closeTab;
                this.close(tabId);
                return;
            }
            
            const tabBtn = e.target.closest('button[data-tab-id]');
            if (tabBtn) {
                const tabId = tabBtn.dataset.tabId;
                this.activate(tabId);
            }
        });
        
        // Add new tab button
        const addTabBtn = document.getElementById('add-tab-btn');
        if (addTabBtn) {
            addTabBtn.onclick = () => {
                const currentDir = window.fileManagerState?.currentDir || window.currentDir || window.phpVars?.currentDir || '/';
                this.createTab({
                    type: 'filemanager',
                    path: currentDir,
                    switchTo: true
                });
            };
        }
    }

    /**
     * Scroll active tab into view
     */
    scrollActiveTabIntoView() {
        const container = document.getElementById(this.containerId);
        if (!container) return;
        
        const activeBtn = container.querySelector(`button[data-tab-id="${this.activeTabId}"]`);
        if (activeBtn) {
            requestAnimationFrame(() => {
                const tabRect = activeBtn.getBoundingClientRect();
                const containerRect = container.getBoundingClientRect();
                
                if (tabRect.left < containerRect.left) {
                    container.scrollLeft += tabRect.left - containerRect.left - 16;
                } else if (tabRect.right > containerRect.right) {
                    container.scrollLeft += tabRect.right - containerRect.right + 16;
                }
            });
        }
    }

    /**
     * Check for tab overflow and add scroll indicators
     */
    checkOverflow() {
        const container = document.getElementById(this.containerId);
        if (!container) return;
        
        const isOverflowing = container.scrollWidth > container.clientWidth;
        const parent = container.parentElement;
        
        if (isOverflowing && parent) {
            // Add scroll indicators if not present
            if (!document.getElementById('tab-scroll-left')) {
                const scrollLeftBtn = document.createElement('button');
                scrollLeftBtn.id = 'tab-scroll-left';
                scrollLeftBtn.className = 'absolute left-0 top-0 bottom-0 px-2 bg-gradient-to-r from-white to-transparent dark:from-gray-800 dark:to-transparent z-10 opacity-80 hover:opacity-100 transition-opacity';
                scrollLeftBtn.innerHTML = '<i class="fas fa-chevron-left"></i>';
                scrollLeftBtn.onclick = () => container.scrollBy({ left: -150, behavior: 'smooth' });
                
                const scrollRightBtn = document.createElement('button');
                scrollRightBtn.id = 'tab-scroll-right';
                scrollRightBtn.className = 'absolute right-0 top-0 bottom-0 px-2 bg-gradient-to-l from-white to-transparent dark:from-gray-800 dark:to-transparent z-10 opacity-80 hover:opacity-100 transition-opacity';
                scrollRightBtn.innerHTML = '<i class="fas fa-chevron-right"></i>';
                scrollRightBtn.onclick = () => container.scrollBy({ left: 150, behavior: 'smooth' });
                
                parent.style.position = 'relative';
                parent.appendChild(scrollLeftBtn);
                parent.appendChild(scrollRightBtn);
            }
        } else {
            // Remove scroll indicators if present
            document.getElementById('tab-scroll-left')?.remove();
            document.getElementById('tab-scroll-right')?.remove();
        }
    }

    /**
     * Get the last segment of a path
     * @param {string} path - The full path
     * @returns {string} - The last segment
     */
    getLastPathSegment(path) {
        if (!path) return 'Tab';
        
        // Remove trailing slash
        const cleanPath = path.endsWith('/') ? path.slice(0, -1) : path;
        
        // Check for root
        if (cleanPath === '' || cleanPath === '/') {
            return 'Root';
        }
        
        // Get last segment
        const segments = cleanPath.split('/');
        return segments[segments.length - 1] || 'Root';
    }

    /**
     * Store a directory listing snapshot for a tab.
     * Called by handleDirectoryResponse after a successful server round-trip.
     * @param {string} tabId
     * @param {Object} entry  { files, totalPages, totalItems, itemsPerPage, dir }
     */
    setTabCache(tabId, entry) {
        this._cache.set(tabId, {
            ...entry,
            // Snapshot the array: the live state and the response handler keep
            // using their own array, and sortFiles() sorts that array in place.
            files: Array.isArray(entry.files) ? entry.files.slice() : entry.files,
            cachedAt: Date.now()
        });
    }

    /**
     * Return the cached listing for a tab if it is still fresh, or null.
     * @param {string} tabId
     * @returns {Object|null}
     */
    getTabCache(tabId) {
        const entry = this._cache.get(tabId);
        if (!entry) return null;
        if (Date.now() - entry.cachedAt > this.CACHE_TTL) {
            this._cache.delete(tabId);
            return null;
        }
        // Hand out a copy so callers (e.g. handleTabContent assigning this to
        // fileManagerState.files) cannot mutate the stored server-order array.
        return { ...entry, files: Array.isArray(entry.files) ? entry.files.slice() : entry.files };
    }

    /**
     * Invalidate the cache for a tab (or all filemanager tabs).
     * Call this after any mutation: delete, rename, upload, mkdir, paste.
     * @param {string|null} tabId  Pass null to invalidate all filemanager tabs.
     */
    invalidateTabCache(tabId = null) {
        if (tabId) {
            this._cache.delete(tabId);
        } else {
            // Invalidate every filemanager tab (e.g. after a bulk delete)
            this.tabs.forEach(t => {
                if (t.type === 'filemanager') this._cache.delete(t.id);
            });
        }
    }

    /**
     * Save tabs to localStorage
     */
    saveToStorage() {
        try {
            const tabsToSave = this.tabs.map(tab => ({
                id: tab.id,
                type: tab.type,
                path: tab.path,
                name: tab.name,
                active: tab.active
            }));
            
            const data = {
                tabs: tabsToSave,
                activeTabId: this.activeTabId,
                tabCounter: this.tabCounter
            };
            
            localStorage.setItem('fileManager_tabs', JSON.stringify(data));
            
            // Also save editor file paths for session restore
            const editorTabs = this.tabs.filter(t => t.type === 'editor');
            if (editorTabs.length > 0) {
                const editorFiles = editorTabs.map(t => t.path);
                localStorage.setItem('fileManager_openFiles', JSON.stringify(editorFiles));
            } else {
                localStorage.removeItem('fileManager_openFiles');
            }
        } catch (error) {
            console.error('TabManager: Error saving to localStorage:', error);
        }
    }

    /**
     * Load tabs from localStorage
     * @returns {boolean} - Whether tabs were loaded
     */
    loadFromStorage() {
        try {
            const savedData = localStorage.getItem('fileManager_tabs');
            if (!savedData) {
                console.log('TabManager: No saved tabs found');
                return false;
            }
            
            const data = JSON.parse(savedData);
            
            if (!data.tabs || !Array.isArray(data.tabs) || data.tabs.length === 0) {
                console.log('TabManager: Invalid saved tabs data');
                return false;
            }
            
            this.tabs = data.tabs.map(t => ({
                ...t,
                active: t.id === data.activeTabId,
                createdAt: t.createdAt || Date.now()
            }));
            
            this.activeTabId = data.activeTabId || (this.tabs[0]?.id || null);
            this.tabCounter = data.tabCounter || this.tabs.length;
            
            // Ensure one tab is active
            if (this.activeTabId && this.tabs.find(t => t.id === this.activeTabId)) {
                this.tabs.forEach(t => t.active = t.id === this.activeTabId);
            } else if (this.tabs.length > 0) {
                this.tabs[0].active = true;
                this.activeTabId = this.tabs[0].id;
            }
            
            console.log(`TabManager: Loaded ${this.tabs.length} tabs from storage`);
            return true;
        } catch (error) {
            console.error('TabManager: Error loading from localStorage:', error);
            return false;
        }
    }
}

// Initialize global tab manager instance
window.tabManager = new TabManager();

// Expose convenience global functions for backward compatibility
window.createTab = function(options) {
    return window.tabManager.createTab(options);
};

window.switchToTab = function(tabId) {
    return window.tabManager.activate(tabId);
};

window.closeTab = function(tabId) {
    return window.tabManager.close(tabId);
};

window.updateActiveTabPath = function(newPath, tabId) {
    return window.tabManager.updatePath(newPath, tabId);
};

window.addNewTab = function(name, type, path) {
    // Backward compatible wrapper - fixes the bug where 3rd parameter was ignored
    return window.tabManager.createTab({
        name: name,
        type: type || 'filemanager',
        path: path || name || '/',
        switchTo: true
    });
};

window.saveTabsToLocalStorage = function() {
    return window.tabManager.saveToStorage();
};

window.loadTabsFromLocalStorage = function() {
    return window.tabManager.loadFromStorage();
};

/**
 * Invalidate the directory listing cache for the given tab (or all filemanager tabs).
 * Call this after any mutation: delete, rename, upload, mkdir, paste, extract.
 *   invalidateTabCache()           — clears every filemanager tab
 *   invalidateTabCache(tabId)      — clears only that tab
 */
window.invalidateTabCache = function(tabId = null) {
    return window.tabManager.invalidateTabCache(tabId);
};


function initThemeToggle() {
    const themeToggleBtn = document.getElementById('theme-toggle');
    
    // Check for saved theme preference or use system preference
    if (localStorage.getItem('color-theme') === 'dark' || 
        (!localStorage.getItem('color-theme') && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
        document.documentElement.classList.add('dark');
    } else {
        document.documentElement.classList.remove('dark');
    }
    
    // Add click event to toggle button
    themeToggleBtn.addEventListener('click', function() {
        // Toggle dark class on html element
        document.documentElement.classList.toggle('dark');
        
        // Update localStorage
        if (document.documentElement.classList.contains('dark')) {
            localStorage.setItem('color-theme', 'dark');
        } else {
            localStorage.setItem('color-theme', 'light');
        }
        
        // If editor is initialized, update its theme
        if (window.editor) {
            window.editor.updateOptions({
                theme: document.documentElement.classList.contains('dark') ? 'vs-dark' : 'vs'
            });
        }
    });
}

// Function to initialize enhanced tabs with vanilla JavaScript

function initEnhancedTabs() {
    console.log('Initializing vanilla JS tabs');
    
    // Get all tab buttons and content elements
    const tabButtons = document.querySelectorAll('#default-tab button[role="tab"]');
    const tabContents = document.querySelectorAll('#default-tab-content > div[role="tabpanel"]');
        
    if (tabButtons.length === 0 || tabContents.length === 0) {
        console.error('No tab elements found');
        return;
    }
    
    // Initialize tabs
    function initTabs() {
        // Set default active tab
        let activeTabId = 'file-tab';
        const savedActiveTab = localStorage.getItem('activeTab');
        if (savedActiveTab && document.getElementById(savedActiveTab)) {
            activeTabId = savedActiveTab;
        }
        
        // Clicks are handled once by the delegated listener below
        // (handleTabSwitch); activateTab is used here for initial setup only.
        
        // Activate the default tab
        activateTab(activeTabId);
    }
    
    // Function to activate a specific tab
    function activateTab(tabId) {
        // Get the button and target element
        const button = document.getElementById(tabId);
        if (!button) {
            console.warn(`Tab button ${tabId} not found`);
        return;
    }
    
        const target = button.getAttribute('data-tabs-target')?.substring(1);
        if (!target) {
            console.warn(`Tab target for ${tabId} not found`);
            return;
        }
        
        // Save active tab to localStorage
        localStorage.setItem('activeTab', tabId);
                        
                        // Hide all tab contents
                        tabContents.forEach(content => {
                            content.classList.add('hidden');
                            content.classList.remove('animate-fadeIn');
                        });
                        
        // Deactivate all tab buttons
                        tabButtons.forEach(btn => {
            btn.setAttribute('aria-selected', 'false');
                            btn.classList.remove('text-blue-600', 'border-blue-600');
                            btn.classList.add('border-transparent');
                        });
                        
        // Activate the selected tab
        button.setAttribute('aria-selected', 'true');
                        button.classList.add('text-blue-600', 'border-blue-600');
                        button.classList.remove('border-transparent');
        
        // Show the active tab content
        const activeContent = document.getElementById(target);
        if (activeContent) {
            activeContent.classList.remove('hidden');
            activeContent.classList.add('animate-fadeIn');
        }
                        
                        // Update navigation elements visibility
        updateNavigationVisibility(target);
        
        // Call our existing tab switch handler if available
        if (typeof handleTabSwitch === 'function') {
            handleTabSwitch('#' + target);
        }
        
        console.log(`Tab activated: ${tabId} -> #${target}`);
    }
    
    // Helper function to update navigation visibility based on active tab
    function updateNavigationVisibility(tabId) {
                        const locationTabsContainer = document.querySelector('.mb-4.border-b.border-gray-200.dark\\:border-gray-700');
                        const breadcrumbs = document.getElementById('breadcrumbs');
                        
                        if (locationTabsContainer && breadcrumbs) {
            if (tabId === 'terminal' || tabId === 'config' || tabId === 'setting' || tabId === 'modules') {
                                locationTabsContainer.classList.add('hidden');
                                breadcrumbs.classList.add('hidden');
                            } else {
                                locationTabsContainer.classList.remove('hidden');
                                breadcrumbs.classList.remove('hidden');
                            }
                        }
                    }
    
    // Initialize tabs
    try {
        initTabs();
    } catch (error) {
        console.error('Error initializing tabs:', error);
    
        // Fallback to basic tab initialization
        const firstTabButton = tabButtons[0];
        if (firstTabButton) {
            const firstTabTarget = firstTabButton.getAttribute('data-tabs-target');
            const firstTabContent = document.querySelector(firstTabTarget);
            
            if (firstTabContent) {
                // Hide all tab contents
                tabContents.forEach(content => {
                    content.classList.add('hidden');
                });
                
                // Show first tab
                firstTabContent.classList.remove('hidden');
                
                // Set first tab as active
                firstTabButton.setAttribute('aria-selected', 'true');
                firstTabButton.classList.add('text-blue-600', 'border-blue-600');
                firstTabButton.classList.remove('border-transparent');
                }
            }
        }
}

// Settings functionality

function initGlobalKeyboardShortcuts() {
    // Store shortcut help text for the help dialog
    const shortcutHelp = [
        { key: 'Delete', action: 'Delete selected files' },
        { key: 'Ctrl+A', action: 'Select all files' },
        { key: 'Ctrl+C', action: 'Copy selected files' },
        { key: 'Ctrl+X', action: 'Cut selected files' },
        { key: 'Ctrl+V', action: 'Paste files' },
        { key: 'Alt+F', action: 'Search files' },
        { key: 'F2', action: 'Rename selected file' },
        { key: 'F5', action: 'Refresh directory' },
        { key: 'Alt+Up', action: 'Navigate to parent directory' },
        { key: 'Escape', action: 'Deselect all files / Close dialogs' },
        { key: '?', action: 'Show this help dialog' }
    ];
    
    // Function to show the keyboard shortcuts help dialog
    function showKeyboardShortcutsHelp() {
        // Build the HTML for the shortcuts table
        let shortcutsHtml = '<div class="overflow-x-auto"><table class="w-full text-sm text-left">';
        shortcutsHtml += '<thead class="text-xs uppercase bg-gray-100 dark:bg-gray-700"><tr><th class="px-6 py-3">Key</th><th class="px-6 py-3">Action</th></tr></thead><tbody>';
        
        shortcutHelp.forEach(item => {
            shortcutsHtml += `<tr class="border-b dark:border-gray-700"><td class="px-6 py-4 font-medium">${item.key}</td><td class="px-6 py-4">${item.action}</td></tr>`;
        });
        
        shortcutsHtml += '</tbody></table></div>';
        
        // Show the shortcuts help dialog
        Swal.fire({
            title: 'Keyboard Shortcuts',
            html: shortcutsHtml,
            customClass: {
                popup: 'dark:bg-gray-800 dark:text-white'
            }
        });
    }
    
    // Add click event listener to the keyboard shortcuts button
    const keyboardShortcutsBtn = document.getElementById('keyboardShortcutsBtn');
    if (keyboardShortcutsBtn) {
        keyboardShortcutsBtn.addEventListener('click', showKeyboardShortcutsHelp);
    }
    
    // Create a global keyboard event listener
    document.addEventListener('keydown', function(e) {
        // Skip if we're in an input field, textarea, or editor is active
        if (e.target.tagName === 'INPUT' || 
            e.target.tagName === 'TEXTAREA' || 
            (e.target?.classList?.contains('CodeMirror')) ||
            document.querySelector('#terminal:not(.hidden)')) {
            return;
        }
        
        // Ensure fileManagerState exists and is initialized
        if (!window.fileManagerState) {
            console.error('fileManagerState is not initialized');
            return;
        }
        
        // Get current state
        const currentDir = window.fileManagerState?.currentDir || phpVars?.currentDir;
        const csrf = getCsrfToken();
        const key = phpVars?.encryptionKey ? CryptoJS.enc.Utf8.parse(phpVars.encryptionKey) : null;
        const isEnc = phpVars?.isEnc;
        
        // Ensure selectedFiles exists
        if (!window.fileManagerState.selectedFiles) {
            window.fileManagerState.selectedFiles = [];
        }
        
        // Get selected files
        const selectedFiles = window.fileManagerState.selectedFiles || [];
         
        // Handle various keyboard shortcuts
        switch (true) {
            // Delete - Delete selected files
            case e.key === 'Delete':
                console.log('Delete key pressed, selected files:', selectedFiles.length);
                if (selectedFiles.length > 0) {
                    e.preventDefault();
                    
                    // Make sure we're not in a text input field
                    if (document.activeElement.tagName === 'INPUT' || 
                        document.activeElement.tagName === 'TEXTAREA' || 
                        document.activeElement.isContentEditable) {
                        return; // Let the browser handle the delete in text fields
                    }
                    
                    // Create a copy of the array to prevent any issues
                    const filesToDelete = [...selectedFiles];
                    
                    window.showConfirmation(
                        'Delete Files',
                        `Are you sure you want to delete ${filesToDelete.length} file(s)?`,
                        'Delete',
                        () => {
                            console.log('Files to delete:', filesToDelete);
                            
                            // Use sendBulkActionRequest instead of performBulkAction for better reliability
                            if (typeof window.sendBulkActionRequest === 'function') {
                                window.sendBulkActionRequest({
                                    action: 'delete',
                                    files: filesToDelete,
                                    onSuccess: () => {
                                        // Clear selection after successful operation
                                        if (typeof window.clearFileSelection === 'function') {
                                            window.clearFileSelection();
                                        }
                                        
                                        window.triggerAlert('success', 'Files deleted successfully');
                                        window.loadDirectory(currentDir, 1, csrf, key, isEnc);
                                    }
                                });
                            } else {
                                // Fallback to old method
                                window.performBulkAction('delete', filesToDelete, currentDir, csrf, key, isEnc);
                            }
                        }
                    );
                }
                break;
            
          
            case e.ctrlKey && e.key === 'a':
                console.log('Alt+A pressed');
                e.preventDefault();
                const checkboxes = document.querySelectorAll('.file-checkbox');
                const selectAllCheckbox = document.getElementById('selectAll');
                
                // Check all checkboxes
                checkboxes.forEach(checkbox => {
                    checkbox.checked = true;
                    window.updateSelectedFiles(checkbox.dataset.file, true);
                });
                
                // Update "Select All" checkbox if it exists
                if (selectAllCheckbox) {
                    selectAllCheckbox.checked = true;
                }
                
                // Show success message
                window.triggerAlert('info', `Selected ${checkboxes.length} file(s)`);
                break;
            
             
            case e.ctrlKey && e.key === 'c':
                console.log('Alt+C pressed, selected files:', selectedFiles.length);
                if (selectedFiles.length > 0) {
                    e.preventDefault();
                    
                    // Convert filenames to full paths
                    const filesWithPaths = selectedFiles.map(file => {
                        if (!file.includes('/')) {
                            return `${currentDir}/${file}`;
                        }
                        return file;
                    });
                    
                    // Save to localStorage using our function
                    if (typeof window.saveToLocalStorage === 'function') {
                        window.saveToLocalStorage(filesWithPaths);
                        
                        // Remove any previous cut operation
                        localStorage.removeItem('clipboard-action');
                        
                        // Show success message
                        window.triggerAlert('success', `Copied ${selectedFiles.length} file(s) to clipboard`);
                    } else {
                        console.error('saveToLocalStorage function not found');
                        window.triggerAlert('warning', 'Copy operation failed');
                    }
                }
                break;
            
             
            case e.ctrlKey && e.key === 'x':
                console.log('Alt+X pressed, selected files:', selectedFiles.length);
                if (selectedFiles.length > 0) {
                    e.preventDefault();
                    
                    // Convert filenames to full paths
                    const filesWithPaths = selectedFiles.map(file => {
                        if (!file.includes('/')) {
                            return `${currentDir}/${file}`;
                        }
                        return file;
                    });
                    
                    // Save to localStorage using our function
                    if (typeof window.saveToLocalStorage === 'function') {
                        window.saveToLocalStorage(filesWithPaths);
                        
                        // Mark as cut operation
                        localStorage.setItem('clipboard-action', 'cut');
                        
                        // Show success message
                        window.triggerAlert('info', `Cut ${selectedFiles.length} file(s) to clipboard`);
                    } else {
                        console.error('saveToLocalStorage function not found');
                        window.triggerAlert('warning', 'Cut operation failed');
                    }
                }
                break;
            
            
            case e.ctrlKey && e.key === 'v':
                console.log('Alt+V pressed');
                e.preventDefault();
                
                // Get files from clipboard using our function
                if (typeof window.getFromLocalStorage === 'function') {
                    const files = window.getFromLocalStorage();
                    
                    if (files && files.length > 0) {
                        console.log('Pasting files:', files);
                        console.log('Current directory:', currentDir);
                        
                        // Show a loading indicator
                        window.triggerAlert('info', `Pasting ${files.length} item(s)...`);
                        
                        // Use sendBulkActionRequest instead of performBulkAction for better reliability
                        if (typeof window.sendBulkActionRequest === 'function') {
                            window.sendBulkActionRequest({
                                action: 'paste',
                                files: files,
                                onSuccess: () => {
                                    // Clear selection after successful operation
                                    if (typeof window.clearFileSelection === 'function') {
                                        window.clearFileSelection();
                                    }
                                    
                                    window.triggerAlert('success', 'Files pasted successfully');
                                    window.loadDirectory(currentDir, 1, csrf, key, isEnc);
                                    
                                    // Clear clipboard after paste if it was a cut operation
                                    if (localStorage.getItem('clipboard-action') === 'cut') {
                                        if (typeof window.freeclipbroad === 'function') {
                                            window.freeclipbroad();
                                        }
                                        localStorage.removeItem('clipboard-action');
                                    }
                                }
                            });
                        } else {
                            // Fallback to old method
                            window.performBulkAction('paste', files, currentDir, csrf, key, isEnc);
                            
                            // Clear clipboard after paste if it was a cut operation
                            if (localStorage.getItem('clipboard-action') === 'cut') {
                                if (typeof window.freeclipbroad === 'function') {
                                    window.freeclipbroad();
                                }
                                localStorage.removeItem('clipboard-action');
                            }
                        }
                    } else {
                        window.triggerAlert('warning', 'No items in clipboard');
                    }
                } else {
                    console.error('getFromLocalStorage function not found');
                    window.triggerAlert('warning', 'Paste operation failed');
                }
                break;
                
             case e.altKey && e.key === 'f':
                console.log('Alt+F pressed');
                e.preventDefault();
                
                // Open the advanced search
                if (typeof window.showAdvancedSearch === 'function') {
                    window.showAdvancedSearch();
                } else {
                    // Focus on search input if available
                    const searchInput = document.getElementById('searchInput');
                    if (searchInput) {
                        searchInput.focus();
                    } else {
                        window.triggerAlert('info', 'Search function not available');
                    }
                }
                break;
            
             case e.key === 'F2':
                console.log('F2 pressed, selected files:', selectedFiles.length);
                if (selectedFiles.length === 1) {
                    e.preventDefault();
                    window.renameFile(selectedFiles[0], csrf, currentDir, key, isEnc);
                } else if (selectedFiles.length > 1) {
                    window.triggerAlert('warning', 'Please select only one file to rename');
                }
                break;  
            
           
            case e.key === 'F5':
                console.log('F5 pressed');
                e.preventDefault();
                
                // Get current items per page setting
                let itemLimitElement = document.getElementById('itemLimit');
                let itemsPerPage = itemLimitElement ? itemLimitElement.value : '50';
                
                window.loadDirectory(currentDir, 1, csrf, key, isEnc, itemsPerPage);
                window.triggerAlert('info', 'Refreshing Files...');
                break;
            
            // Alt+Up - Navigate to parent directory
            case e.altKey && e.key === 'ArrowUp':
                console.log('Alt+Up pressed');
                e.preventDefault();
                
                // Access the current path from the global fileManagerState
                const currentPath = window.fileManagerState?.currentDir || phpVars?.currentDir || '/';
                
                // Get parent directory path
                const parts = currentPath.split('/').filter(part => part !== '');
                parts.pop(); // Remove the last part to get the parent directory
                const parentPath = parts.length > 0 ? '/' + parts.join('/') : '/';
                
                // Get current items per page setting
                const parentNavItemLimit = document.getElementById('itemLimit');
                const parentNavItemsPerPage = parentNavItemLimit ? parentNavItemLimit.value : '50';
                
                                // Load the parent directory and update UI
                window.loadDirectory(parentPath, 1, getCsrfToken(), 
                    phpVars.encryptionKey ? CryptoJS.enc.Utf8.parse(phpVars.encryptionKey) : null, 
                    phpVars.isEnc, parentNavItemsPerPage);
                
                
                // setCurrentDir syncs closure, updir, window.currentDir, fileManagerState + breadcrumbs
                if (typeof window.setCurrentDir === 'function') window.setCurrentDir(parentPath);

                // Update active tab path after the closure is in sync
                if (typeof window.updateActiveTabPath === 'function') {
                    window.updateActiveTabPath(parentPath);
                }
                
                // Show a notification
                window.triggerAlert('info', 'Navigated to parent directory');
                break;
            
             case e.key === 'Escape':
                console.log('Escape pressed');
                // First check if any modal or dialog is open
                const visibleModal = document.querySelector('.modal:not(.hidden)');
                const visibleContextMenu = document.querySelector('#context-menu:not(.hidden)');
                
                if (visibleModal || visibleContextMenu) {
                    // Let the modal/context menu handle the escape key
                    return;
                }
                
                e.preventDefault();
                // Uncheck all checkboxes
                document.querySelectorAll('.file-checkbox').forEach(checkbox => {
                    checkbox.checked = false;
                });
                
                // Update "Select All" checkbox if it exists
                const selectAllCheckboxEsc = document.getElementById('selectAll');
                if (selectAllCheckboxEsc) {
                    selectAllCheckboxEsc.checked = false;
                }
                
                // Clear selected files array
                window.fileManagerState.selectedFiles = [];
                
                // Show message
                window.triggerAlert('info', 'Deselected all files');
                break;
            
             case e.key === '?':
                console.log('? key pressed');
                e.preventDefault();
                showKeyboardShortcutsHelp();
                break;
        }
    });
    
 }

// Function to expose utility functions to global scope

function exposeUtilityFunctions() {
    // Expose necessary functions to the global scope for keyboard shortcuts
    window.updateSelectedFiles = typeof updateSelectedFiles === 'function' ? 
        updateSelectedFiles : function() { console.error('updateSelectedFiles not found'); };
        
    // The real function is exported from the first DOMContentLoaded callback;
    // never replace it with a no-op here.
    if (typeof window.updateBreadcrumbs !== 'function') {
        window.updateBreadcrumbs = function(path) {};
    }
        
    // Add advanced search function to global scope
    window.showAdvancedSearch = function() {
        // Check if phpVars is available
        if (!window.phpVars) {
            console.error('phpVars not found');
            triggerAlert('danger', 'Required configuration is missing. Please refresh the page and try again.');
            return;
        }
        
        // Create a new tab for advanced search if it doesn't exist
        const tabName = 'Advanced Search';
        const tabId = addNewTab(tabName, 'search');

        // createTab() only builds the tab button; panels such as
        // `${tabId}-content` are allocated on demand (the editor path does the
        // same in utils.js). Create it BEFORE switching so handleTabContent()
        // can find it and unhide it.
        let tabContent = document.getElementById(`${tabId}-content`);
        if (!tabContent) {
            const tabsContentEl = document.getElementById(window.tabManager?.contentContainerId || 'tabs-content');
            if (!tabsContentEl) {
                console.error('Tabs container not found; cannot create search tab content');
                triggerAlert('danger', 'Tabs container not found. Please refresh the page and try again.');
                return;
            }
            tabContent = document.createElement('div');
            tabContent.id = `${tabId}-content`;
            tabContent.className = 'tabs-panel w-full';
            tabsContentEl.appendChild(tabContent);
        }

        // Switch to the tab
        switchToTab(tabId);

        // Clear existing content
        tabContent.innerHTML = '';
        
        // Create search form
        const searchForm = document.createElement('div');
        searchForm.className = 'search-form bg-white dark:bg-gray-800 p-4 rounded-lg shadow mb-4';
        searchForm.innerHTML = `
            <h2 class="text-xl font-semibold mb-4 text-gray-800 dark:text-white">Advanced Search</h2>
            <form id="advanced-search-form" class="space-y-4" onsubmit="event.preventDefault(); performAdvancedSearch(); return false;">
                <!-- Search Mode Selector -->
                <div class="mb-6">
                    <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Search Mode</label>
                    <div class="flex space-x-4">
                        <label class="inline-flex items-center">
                            <input type="radio" name="search-mode" value="text" class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300" checked onchange="toggleSearchMode('text')">
                            <span class="ml-2 text-sm text-gray-700 dark:text-gray-300">Text Search</span>
                        </label>
                        <label class="inline-flex items-center">
                            <input type="radio" name="search-mode" value="permission" class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300" onchange="toggleSearchMode('permission')">
                            <span class="ml-2 text-sm text-gray-700 dark:text-gray-300">Permission Search</span>
                        </label>
                    </div>
                </div>

                <!-- Common Settings -->
                <div class="mb-4">
                    <div>
                        <label for="search-path" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Search Path</label>
                        <input type="text" id="search-path" name="search-path" class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white" placeholder="Directory path" value="${escapeHtml(window.fileManagerState?.currentDir || '.')}">
                    </div>
                </div>

                <!-- Text Search Section -->
                <div id="text-search-section" class="space-y-4">
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label for="search-query" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Search Query</label>
                            <input type="text" id="search-query" name="search-query" class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white" placeholder="Enter search text or pattern">
                        </div>
                    <div>
                        <label for="file-extensions" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">File Extensions</label>
                        <input type="text" id="file-extensions" name="file-extensions" class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white" placeholder="e.g. php,js,html,css">
                    </div>
                    </div>

                    <div class="bg-gray-50 dark:bg-gray-700 p-4 rounded-lg">
                        <h3 class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">Text Search Options</h3>
                        <div class="space-y-2">
                        <div class="flex items-center">
                            <input type="checkbox" id="case-sensitive" name="case-sensitive" class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded">
                            <label for="case-sensitive" class="ml-2 block text-sm text-gray-700 dark:text-gray-300">Case Sensitive</label>
                        </div>
                        <div class="flex items-center">
                            <input type="checkbox" id="use-regex" name="use-regex" class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded">
                            <label for="use-regex" class="ml-2 block text-sm text-gray-700 dark:text-gray-300">Use Regex</label>
                        </div>
                        </div>
                    </div>
                </div>

                <!-- Permission Search Section -->
                <div id="permission-search-section" class="space-y-4 hidden">
                    <div class="bg-gray-50 dark:bg-gray-700 p-4 rounded-lg">
                        <h3 class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">Permission Filters</h3>
                        <div class="space-y-2">
                        <div class="flex items-center">
                            <input type="checkbox" id="writable-only" name="writable-only" class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded">
                            <label for="writable-only" class="ml-2 block text-sm text-gray-700 dark:text-gray-300">Writable Files Only</label>
                        </div>
                            <div class="flex items-center">
                                <input type="checkbox" id="writable-folders" name="writable-folders" class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded">
                                <label for="writable-folders" class="ml-2 block text-sm text-gray-700 dark:text-gray-300">Writable Folders Only</label>
                            </div>
                            <div class="flex items-center">
                                <input type="checkbox" id="executable-only" name="executable-only" class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded">
                                <label for="executable-only" class="ml-2 block text-sm text-gray-700 dark:text-gray-300">Executable Files</label>
                            </div>
                            <div class="flex items-center">
                                <input type="checkbox" id="suid-binaries" name="suid-binaries" class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded">
                                <label for="suid-binaries" class="ml-2 block text-sm text-gray-700 dark:text-gray-300">SUID Binaries</label>
                            </div>
                            <div class="flex items-center">
                                <input type="checkbox" id="include-hidden" name="include-hidden" class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded">
                                <label for="include-hidden" class="ml-2 block text-sm text-gray-700 dark:text-gray-300">Include Hidden Files/Folders</label>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Common Options -->
                <div class="bg-gray-50 dark:bg-gray-700 p-4 rounded-lg">
                    <h3 class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">Search Settings</h3>
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label for="max-results" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Max Results</label>
                            <input type="number" id="max-results" name="max-results" class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white" value="1000" min="10" max="10000">
                        </div>
                        <div>
                            <label for="batch-size" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Batch Size</label>
                            <input type="number" id="batch-size" name="batch-size" class="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white" value="200" min="50" max="1000" title="Number of files to process per batch">
                        </div>
                        <div class="flex items-center pt-6">
                            <input type="checkbox" id="recursive-search" name="recursive-search" class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded" checked>
                            <label for="recursive-search" class="ml-2 block text-sm text-gray-700 dark:text-gray-300">Recursive Search</label>
                        </div>
                    </div>
                </div>
                <div class="flex justify-end">
                    <button type="submit" class="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500">
                        <svg class="mr-2 -ml-1 h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                        Search
                    </button>
                </div>
            </form>
        `;
        
        // Create results container
        const resultsContainer = document.createElement('div');
        resultsContainer.id = 'search-results-container';
        resultsContainer.className = 'search-results bg-white dark:bg-gray-800 p-4 rounded-lg shadow';
        resultsContainer.innerHTML = `
            <div class="flex justify-between items-center mb-4">
                <h2 class="text-xl font-semibold text-gray-800 dark:text-white">Search Results</h2>
                <div id="search-stats" class="text-sm text-gray-500 dark:text-gray-400"></div>
            </div>
            <div id="search-results" class="space-y-4">
                <div class="text-gray-500 dark:text-gray-400 text-center py-8">Enter a search query and click Search</div>
            </div>
        `;
        
        // Append form and results to tab content
        tabContent.appendChild(searchForm);
        tabContent.appendChild(resultsContainer);
        
        // Add event listener to form submission
        const form = document.getElementById('advanced-search-form');
        if (form) {
            form.addEventListener('submit', function(e) {
                e.preventDefault();
                performAdvancedSearch();
                return false;
            });
        }
    };
    
    // Function to validate search path before sending request
    function validateSearchPath(path) {
        // Check if path is empty
        if (!path || path.trim() === '') {
            return { valid: false, message: 'Search path cannot be empty' };
        }
        
        // We'll let the server handle path validation for security
        // Just provide a warning for absolute paths but still allow them
        if (path.startsWith('/')) {
            console.warn("Using absolute path for search: " + path);
        }
        
        return { valid: true };
    }
    
    // Function to toggle between search modes
    window.toggleSearchMode = function(mode) {
        const textSection = document.getElementById('text-search-section');
        const permissionSection = document.getElementById('permission-search-section');
        const searchQuery = document.getElementById('search-query');
        
        if (mode === 'text') {
            textSection.classList.remove('hidden');
            permissionSection.classList.add('hidden');
            searchQuery.setAttribute('required', '');
        } else {
            textSection.classList.add('hidden');
            permissionSection.classList.remove('hidden');
            searchQuery.removeAttribute('required');
        }
    };
    
    // Function to perform the advanced search
    window.performAdvancedSearch = function(searchToken = null) {
        const searchMode = document.querySelector('input[name="search-mode"]:checked').value;
        const searchPath = document.getElementById('search-path')?.value || '.';
        const fileExtensions = document.getElementById('file-extensions')?.value || '';
        const maxResults = document.getElementById('max-results')?.value || 1000;
        const recursive = document.getElementById('recursive-search')?.checked ?? true;
        const batchSize = parseInt(document.getElementById('batch-size')?.value || '200', 10);

        // Text search specific parameters
        const searchQuery = document.getElementById('search-query')?.value || '';
        const caseSensitive = document.getElementById('case-sensitive')?.checked || false;
        const useRegex = document.getElementById('use-regex')?.checked || false;

        // Permission search specific parameters
        const writableOnly = document.getElementById('writable-only')?.checked || false;
        const writableFolders = document.getElementById('writable-folders')?.checked || false;
        const executableOnly = document.getElementById('executable-only')?.checked || false;
        const suidBinaries = document.getElementById('suid-binaries')?.checked || false;
        const includeHidden = document.getElementById('include-hidden')?.checked || false;

        // Validate based on search mode
        if (searchMode === 'text' && !searchQuery && !searchToken) {
            triggerAlert('warning', 'Please enter a search query for text search');
            return;
        } else if (searchMode === 'permission' && !writableOnly && !writableFolders && !executableOnly && !suidBinaries) {
            triggerAlert('warning', 'Please select at least one permission filter');
            return;
        }
        
        // Validate search path if this is a new search
        if (!searchToken) {
            const pathValidation = validateSearchPath(searchPath);
            if (!pathValidation.valid) {
                triggerAlert('warning', pathValidation.message);
                return;
            }
        }
        
        // Get CSRF token and encryption settings from phpVars
        const csrf = getCsrfToken() || '';
        const key = window.phpVars?.encryptionKey || '';
        const isEnc = window.phpVars?.isEnc || false;
        
        // Check if CSRF token is available
        if (!csrf) {
            console.error('CSRF token not found in phpVars');
            triggerAlert('danger', 'Security token missing. Please refresh the page and try again.');
            return;
        }
        
        // Show loading indicator if this is the first search request
        const resultsContainer = document.getElementById('search-results');
        if (resultsContainer && !searchToken) {
            resultsContainer.innerHTML = `
                <div class="flex justify-center items-center py-8">
                    <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                    <span class="ml-2 text-gray-600 dark:text-gray-300">Searching...</span>
                </div>
            `;
            
            // Store the search parameters in the window object for continuation
            window.currentSearch = {
                query: searchQuery,
                path: searchPath,
                extensions: fileExtensions,
                maxResults: maxResults,
                caseSensitive: caseSensitive,
                useRegex: useRegex,
                recursive: recursive,
                writableOnly: writableOnly,
                writableFolders: writableFolders,
                executableOnly: executableOnly,
                suidBinaries: suidBinaries,
                includeHidden: includeHidden,
                results: {},
                totalMatches: 0
            };
        } else if (!searchToken) {
            // If no search token but we're calling this function again, it might be a new search
            // Clear previous search results
            window.currentSearch = {
                query: searchQuery,
                path: searchPath,
                extensions: fileExtensions,
                maxResults: maxResults,
                caseSensitive: caseSensitive,
                useRegex: useRegex,
                recursive: recursive,
                writableOnly: writableOnly,
                writableFolders: writableFolders,
                executableOnly: executableOnly,
                suidBinaries: suidBinaries,
                includeHidden: includeHidden,
                results: {},
                totalMatches: 0
            };
        }
        
        // Update progress indicator if this is a continuation
        if (searchToken) {
            const progressElement = document.getElementById('search-progress');
            if (progressElement) {
                progressElement.innerHTML = `
                    <div class="flex items-center">
                        <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-500 mr-2"></div>
                        <span>Continuing search...</span>
                    </div>
                `;
            }
        }
        
        console.log('Sending advanced search request:', {
            searchQuery,
            searchPath,
            fileExtensions,
            maxResults,
            caseSensitive,
            useRegex,
            recursive,
            writableOnly,
            writableFolders,
            executableOnly,
            suidBinaries,
            includeHidden,
            searchToken,
            batchSize
        });
        
        // Send search request
        // Format the encryption key properly for CryptoJS
        let encryptionKey = key;
        if (encOn(isEnc) && typeof key === 'string') {
            encryptionKey = CryptoJS.enc.Utf8.parse(key);
            console.log('Using formatted encryption key for advanced search');
        }
        
        sendRequest({
            csrf,
            action: 'advanced_search',
            search_mode: searchMode,
            search_query: searchMode === 'text' ? searchQuery : '',  // Only send query for text mode
            search_path: searchPath,
            file_extensions: fileExtensions,
            max_results: maxResults,
            case_sensitive: caseSensitive,
            use_regex: useRegex,
            recursive: recursive,
            writable_only: writableOnly,
            writable_folders: writableFolders,
            executable_only: executableOnly,
            suid_binaries: suidBinaries,
            include_hidden: includeHidden,
            search_token: searchToken,
            batch_size: batchSize
        }, encryptionKey, isEnc)
        .then(response => {
            console.log('Search response received:', response);
            displaySearchResults(response, searchToken !== null);
        })
        .catch(error => {
            console.error('Search error:', error);
            
            if (resultsContainer) {
                resultsContainer.innerHTML = `
                    <div class="text-red-500 dark:text-red-400 text-center py-4">
                        Error: ${error.message || 'Failed to perform search'}
                    </div>
                    <div class="mt-4 p-4 bg-red-50 dark:bg-red-900 border border-red-200 dark:border-red-800 rounded-md">
                        <h3 class="font-medium text-red-800 dark:text-red-300 mb-2">Troubleshooting tips:</h3>
                        <ul class="list-disc pl-5 text-sm text-red-700 dark:text-red-400 space-y-1">
                            <li>Check if the search path exists and is accessible</li>
                            <li>Try using a relative path like "./subdirectory" instead of an absolute path</li>
                            <li>If using regex, verify your pattern is valid</li>
                            <li>Try reducing the batch size if searching many files</li>
                            <li>Check browser console for more detailed error information</li>
                        </ul>
                    </div>
                `;
            }
            
            triggerAlert('danger', 'Search failed: ' + (error.message || 'Unknown error'));
        });
    };
    
    // Function to display search results
    window.displaySearchResults = function(response, isIncremental = false) {
        const resultsContainer = document.getElementById('search-results');
        const searchStats = document.getElementById('search-stats');
        
        if (!resultsContainer) {
            console.error('Results container not found');
            return;
        }
        // A response may arrive after the user switched away from the search tab.
        if (resultsContainer.closest('.hidden') || resultsContainer.closest('.tabs-panel.hidden')) return;

        if (response.error) {
            resultsContainer.innerHTML = `
                <div class="text-red-500 dark:text-red-400 text-center py-4">
                    Error: ${escapeHtml(response.error)}
                </div>
            `;
            return;
        }
        
        // If this is an incremental update, merge the results with the existing ones
        if (isIncremental && window.currentSearch) {
            // Merge new results with existing ones
            Object.assign(window.currentSearch.results, response.results);
            window.currentSearch.totalMatches = response.total_matches;
        } else {
            // Initialize or reset current search data
            if (!window.currentSearch) {
                window.currentSearch = {};
            }
            window.currentSearch.results = response.results;
            window.currentSearch.totalMatches = response.total_matches;
        }
        
        // Update stats
        if (searchStats) {
            searchStats.textContent = `Found ${window.currentSearch.totalMatches} matches in ${Object.keys(window.currentSearch.results).length} files`;
            
            // Add warning if results were truncated due to memory limits
            if (response.memory_limit_reached) {
                searchStats.innerHTML += `
                    <div class="mt-2 text-amber-600 dark:text-amber-400">
                        <svg class="inline-block w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path>
                        </svg>
                        Search was truncated due to memory limits. Try narrowing your search or searching in smaller directories.
                    </div>
                `;
            }
            
            // Add progress information if search is not complete
            if (!response.search_complete) {
                const filesRemaining = response.files_remaining || 0;
                const filesProcessed = response.files_processed || 0;
                const totalFiles = filesProcessed + filesRemaining;
                const progressPercent = totalFiles > 0 ? Math.round((filesProcessed / totalFiles) * 100) : 0;
                
                searchStats.innerHTML += `
                    <div id="search-progress" class="mt-2">
                        <div class="flex items-center justify-between mb-1">
                            <span class="text-sm text-gray-700 dark:text-gray-300">
                                Processed ${filesProcessed} of ${totalFiles} files (${progressPercent}%)
                            </span>
                        </div>
                        <div class="w-full bg-gray-200 rounded-full h-2.5 dark:bg-gray-700">
                            <div class="bg-blue-600 h-2.5 rounded-full" style="width: ${progressPercent}%"></div>
                        </div>
                        <div class="flex justify-between mt-2">
                            <div class="flex items-center">
                                <input type="checkbox" id="auto-continue-search" class="mr-2">
                                <label for="auto-continue-search" class="text-sm text-gray-700 dark:text-gray-300">Auto-continue</label>
                            </div>
                            <button id="continue-search" class="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 dark:bg-blue-600 dark:hover:bg-blue-700">
                                Continue Search
                            </button>
                        </div>
                    </div>
                `;
            }
        }
        
        if (window.currentSearch.totalMatches === 0 && response.search_complete) {
            resultsContainer.innerHTML = `
                <div class="text-gray-500 dark:text-gray-400 text-center py-8">
                    No results found for "${escapeHtml(response.search_query)}"
                </div>
            `;
            return;
        }
        
        // Generate results HTML
        let resultsHTML = '';
        
        // Sort files by number of matches (most matches first)
        const sortedFiles = Object.keys(window.currentSearch.results).sort((a, b) => {
            return window.currentSearch.results[b].length - window.currentSearch.results[a].length;
        });
        
        sortedFiles.forEach(filePath => {
            const matches = window.currentSearch.results[filePath];
            const fileName = filePath.split('/').pop();
            
            // Check if file is writable
            const isWritable = response.writable_files && response.writable_files.includes(filePath);
            const writableBadge = isWritable ? 
                `<span class="ml-2 px-2 py-0.5 text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300 rounded">Writable</span>` : 
                '<span class="ml-2 px-2 py-0.5 text-xs font-medium bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300 rounded">No Writable</span>';
            
            resultsHTML += `
                <div class="file-result border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden mb-4">
                    <div class="file-header bg-gray-100 dark:bg-gray-700 px-4 py-2 flex justify-between items-center">
                        <div class="flex items-center">
                            <span class="font-medium text-gray-800 dark:text-white">${escapeHtml(fileName)}</span>
                            <span class="ml-2 text-sm text-gray-500 dark:text-gray-400">${matches.length} matches</span>
                            ${writableBadge}
                        </div>
                        <div class="flex space-x-2">
                            <button class="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 text-sm edit-result" 
                                    data-edit-path="${escapeHtml(filePath)}">
                                Edit
                            </button>
                            <button class="text-gray-600 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-300 text-sm toggle-matches" 
                                    data-file="${escapeHtml(filePath)}">
                                Hide Matches
                            </button>
                        </div>
                    </div>
                    <div class="file-matches bg-white dark:bg-gray-800 p-2">
                        <div class="text-xs text-gray-500 dark:text-gray-400 mb-2">${escapeHtml(filePath)}</div>
                        <div class="matches-list space-y-1">
            `;
            
            matches.forEach(match => {
                // Escape HTML in line content
                const escapedContent = match.line_content
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;');
                
                // Highlight the match if not using regex
                let highlightedContent = escapedContent;
                if (!document.getElementById('use-regex')?.checked) {
                    const searchQuery = document.getElementById('search-query')?.value || '';
                    if (searchQuery) {
                        // Create a regex to highlight all occurrences, respecting case sensitivity
                        const flags = document.getElementById('case-sensitive')?.checked ? 'g' : 'gi';
                        const regex = new RegExp(searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
                        highlightedContent = escapedContent.replace(regex, '<mark class="bg-yellow-200 dark:bg-yellow-700">$&</mark>');
                    }
                }
                
                resultsHTML += `
                    <div class="match-line hover:bg-gray-50 dark:hover:bg-gray-700 p-1 rounded">
                        <a href="#" class="flex edit-result-line" data-edit-path="${escapeHtml(filePath)}" data-line-number="${Number(match.line_number) || 0}">
                            <span class="line-number w-12 inline-block text-right pr-2 text-gray-500 dark:text-gray-400 select-none">${Number(match.line_number) || 0}</span>
                            <span class="line-content font-mono text-gray-800 dark:text-gray-200 overflow-x-auto">${highlightedContent}</span>
                        </a>
                    </div>
                `;
            });
            
            resultsHTML += `
                        </div>
                    </div>
                </div>
            `;
        });
        
        // Update results container
        resultsContainer.innerHTML = resultsHTML;

        // Delegated handlers: paths live in data attributes instead of inline JS.
        resultsContainer.querySelectorAll('.edit-result').forEach(button => {
            button.addEventListener('click', (e) => {
                e.preventDefault();
                viewEditFile(
                    button.dataset.editPath,
                    getCsrfToken() || '',
                    window.phpVars?.encryptionKey || '',
                    window.phpVars?.isEnc ?? '0'
                );
            });
        });
        resultsContainer.querySelectorAll('.edit-result-line').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                window.viewEditFileAtLine(
                    link.dataset.editPath,
                    Number(link.dataset.lineNumber) || 0,
                    getCsrfToken() || '',
                    window.phpVars?.encryptionKey || '',
                    window.phpVars?.isEnc ?? '0'
                );
            });
        });

        // Add event listeners to toggle buttons
        document.querySelectorAll('.toggle-matches').forEach(button => {
            button.addEventListener('click', function() {
                const filePath = this.getAttribute('data-file');
                const matchesContainer = this.closest('.file-result').querySelector('.matches-list');
                
                if (matchesContainer.style.display === 'none') {
                    matchesContainer.style.display = 'block';
                    this.textContent = 'Hide Matches';
                } else {
                    matchesContainer.style.display = 'none';
                    this.textContent = 'Show Matches';
                }
            });
        });
        
        // Add event listener to continue search button if search is not complete
        if (!response.search_complete) {
            const continueButton = document.getElementById('continue-search');
            const autoContinueCheckbox = document.getElementById('auto-continue-search');
            
            if (continueButton) {
                continueButton.addEventListener('click', function() {
                    // Continue the search with the token
                    performAdvancedSearch(response.search_token);
                });
            }
            
            // Auto-continue if checkbox is checked
            if (autoContinueCheckbox) {
                // Restore auto-continue preference from localStorage
                const savedAutoContinue = localStorage.getItem('search-auto-continue');
                if (savedAutoContinue === 'true') {
                    autoContinueCheckbox.checked = true;
                }
                
                // Save preference when changed
                autoContinueCheckbox.addEventListener('change', function() {
                    localStorage.setItem('search-auto-continue', this.checked);
                });
                
                // Auto-continue if checked
                if (autoContinueCheckbox.checked) {
                    setTimeout(() => {
                        performAdvancedSearch(response.search_token);
                    }, 1000); // Small delay to allow UI to update
                }
            }
        }
    };
    
    // Function to open a file at a specific line
    window.viewEditFileAtLine = function(filePath, lineNumber, csrf, key, isEnc) {
        console.log(`Attempting to open ${filePath} at line ${lineNumber}`);
        
        // First open the file
        viewEditFile(filePath, csrf, key, isEnc);
        
        // Wait for the editor to initialize with a longer timeout and check for editor existence
        let attempts = 0;
        const maxAttempts = 20; // Increase max attempts
        const checkInterval = 300; // 300ms between checks
        
        const checkEditor = function() {
            console.log(`Checking for editor (attempt ${attempts + 1}/${maxAttempts})`);
            
            if (window.editor) {
                console.log(`Editor found, navigating to line ${lineNumber}`);
                try {
                    // Go to the specified line
                    window.editor.setCursor(lineNumber - 1, 0);
                    
                    // Highlight the line
                    window.editor.addLineClass(lineNumber - 1, 'background', 'bg-yellow-100');
                    
                    // Ensure the line is visible
                    window.editor.scrollIntoView({line: lineNumber - 1, ch: 0}, 100);
                    
                    console.log('Successfully positioned editor at line', lineNumber);
                } catch (error) {
                    console.error('Error positioning editor:', error);
                    triggerAlert('warning', 'Could not position to the selected line. Please try manually navigating to line ' + lineNumber);
                }
            } else {
                attempts++;
                if (attempts < maxAttempts) {
                    console.log(`Editor not ready yet, attempt ${attempts}/${maxAttempts}`);
                    setTimeout(checkEditor, checkInterval);
                } else {
                    console.error('Editor failed to initialize after multiple attempts');
                    triggerAlert('warning', 'Could not position to the selected line. Please try manually navigating to line ' + lineNumber);
                }
            }
        };
        
        // Start checking for editor after initial delay
        setTimeout(checkEditor, 800); // Increase initial delay
    };
    
    // Expose clipboard functions
    window.saveToLocalStorage = saveToLocalStorage;
    window.getFromLocalStorage = getFromLocalStorage;
        
    window.freeclipbroad = typeof freeclipbroad === 'function' ? 
        freeclipbroad : function() { console.error('freeclipbroad not found'); };
        
    window.performBulkAction = function(action, files, dir, csrf, key, isEnc) {
        window.sendBulkActionRequest({
            action: action,
            files: files,
            onSuccess: function(result) {
                if (typeof window.clearFileSelection === 'function') window.clearFileSelection();
                window.triggerAlert('success', (result && result.success) || 'Operation completed successfully');
                window.loadDirectory(window.fileManagerState?.currentDir || dir, 1, csrf, key, isEnc);
            }
        });
    };
        
    // Create a global wrapper for sendBulkActionRequest
    window.sendBulkActionRequest = function({ action, files, options = null, onSuccess = null, onError = null }) {
        // Get current state values
        const currentDir = window.fileManagerState?.currentDir || phpVars?.currentDir;
        const csrf = getCsrfToken();
        const key = phpVars?.encryptionKey ? CryptoJS.enc.Utf8.parse(phpVars.encryptionKey) : null;
        const isEnc = phpVars?.isEnc;
        
        // Show progress indicator
        if (typeof progr === 'function') progr();
        
        console.log(`Sending ${action} request for ${files.length} file(s)`);
        
        // Prepare data
        const data = {
            csrf: csrf,
            action: action,
            file: files,
            dir: currentDir
        };
        
        // Add options for specific actions
        if (action === 'zip' && options) {
            data.zipExt = options.zipFileName;
            data.compressionLevel = options.compressionLevel || '5';
            data.archiveFormat = options.archiveFormat || 'zip';
        }

        // Telegram settings saved in Settings (localStorage, no expiry).
        if (action === 'telegram_backup') {
            const tgEnabled = localStorage.getItem('telegram-enabled') === 'true';
            data.telegram_bot_token = tgEnabled ? (localStorage.getItem('telegram-bot-token') || '') : '';
            data.telegram_chat_id = tgEnabled ? (localStorage.getItem('telegram-chat-id') || '') : '';
        }

        // Convert to JSON and encrypt if needed
        const jsonData = JSON.stringify(data);
        const requestData = (encOn(isEnc)) ? encrypt(jsonData, key) : jsonData;
        
        // Send the request
        $.post('', requestData, function(response) {
            try {
                // Decrypt response if needed
                const decryptedResponse = (encOn(isEnc)) ? decrypt(response, key) : response;
                const result = parseJsonResponse(decryptedResponse);
                
                console.log('Response:', result);
                
                if (result.error) {
                    triggerAlert('warning', result.error);
                    if (onError) onError(result.error);
                } else if (result.success) {
                    if (onSuccess) onSuccess(result);
                    else triggerAlert('success', result.success);
                } else {
                    if (onSuccess) onSuccess(result);
                    else triggerAlert('success', 'Operation completed successfully');
                }
            } catch (error) {
                console.error('Error processing response:', error);
                triggerAlert('error', 'Failed to process server response');
                if (onError) onError(error);
            }
            
            // Hide progress indicator
            if (typeof dprogr === 'function') dprogr();
        }, 'text').fail(function(xhr, status, error) {
            console.error('Request failed:', status, error);
            triggerAlert('error', 'Request failed: ' + (error || 'Unknown error'));
            if (onError) onError(error);
            if (typeof dprogr === 'function') dprogr();
        });
    };
        
    window.renameFile = typeof renameFile === 'function' ? 
        renameFile : function() { console.error('renameFile not found'); };
        
    window.loadDirectory = typeof loadDirectory === 'function' ? 
        loadDirectory : function() { console.error('loadDirectory not found'); };
        
    window.triggerAlert = typeof triggerAlert === 'function' ? 
        triggerAlert : function() { console.error('triggerAlert not found'); };
        
    // showConfirmation is owned by utils.js (canonical merged version with iconColor + background).
    // Do not overwrite it here — utils.js exposeGlobalFunctions() already sets window.showConfirmation.
        
    // Expose encrypt and decrypt functions
    window.encrypt = typeof encrypt === 'function' ? 
        encrypt : function() { console.error('encrypt not found'); };
        
    window.decrypt = typeof decrypt === 'function' ? 
        decrypt : function() { console.error('decrypt not found'); };
        
    // Expose progress indicator functions
    window.progr = typeof progr === 'function' ? 
        progr : function() { console.error('progr not found'); };
        
    window.dprogr = typeof dprogr === 'function' ? 
        dprogr : function() { console.error('dprogr not found'); };
}

// Function to handle tab switching and ensure navigation elements visibility is updated

function handleTabSwitch(tabId) {
     
    // Get the tab container and content elements
    const tabButton = document.querySelector(`[data-tabs-target="${tabId}"]`);
    const tabContent = document.querySelector(tabId);
    
    if (!tabButton || !tabContent) {
        console.error('Tab elements not found:', tabId);
        return;
    }
    
    // Deactivate all tabs
    document.querySelectorAll('[role="tab"]').forEach(tab => {
        tab.setAttribute('aria-selected', 'false');
        tab.classList.remove('text-blue-600', 'border-blue-600');
        tab.classList.add('border-transparent');
    });
    
    // Hide all system tab contents
    document.querySelectorAll('[role="tabpanel"]').forEach(panel => {
        panel.classList.add('hidden');
    });
    
    // Activate the selected tab
    tabButton.setAttribute('aria-selected', 'true');
    tabButton.classList.add('text-blue-600', 'border-blue-600');
    tabButton.classList.remove('border-transparent');
    
    // Show the selected tab content
    tabContent.classList.remove('hidden');
    tabContent.classList.add('animate-fadeIn');
    
    // Update navigation elements visibility
    const locationTabsContainer = document.querySelector('.mb-4.border-b.border-gray-200.dark\\:border-gray-700');
    const breadcrumbs = document.getElementById('breadcrumbs');
    
    if (locationTabsContainer && breadcrumbs) {
        // Hide for terminal, config, setting, sql, network and modules tabs
        if (tabId === '#terminal' || tabId === '#config' || tabId === '#setting' || tabId === '#sql' || tabId === '#network' || tabId === '#modules') {
            console.log('Hiding navigation elements for tab:', tabId);
            locationTabsContainer.classList.add('hidden');
            breadcrumbs.classList.add('hidden');
            
            // Hide fileManagerUI when switching to system tabs
            const fileManagerUI = document.getElementById('fileManagerUI');
            if (fileManagerUI) {
                fileManagerUI.style.display = 'none';
                fileManagerUI.classList.add('hidden');
            }
            
            // Also hide custom tab content panels
            document.querySelectorAll('.tabs-panel').forEach(panel => {
                panel.classList.add('hidden');
            });
        } else {
             locationTabsContainer.classList.remove('hidden');
            breadcrumbs.classList.remove('hidden');
            
            // If it's the file tab, make sure fileManagerUI is visible
            if (tabId === '#file') {
                const fileManagerUI = document.getElementById('fileManagerUI');
                if (fileManagerUI) {
                    fileManagerUI.style.display = 'block';
                    fileManagerUI.classList.remove('hidden');
                    
                    // Make sure all editor panels are hidden
                    document.querySelectorAll('.tabs-panel').forEach(panel => {
                        panel.classList.add('hidden');
                    });
                }
            }
        }
    }
    // TabManager.handleTabContent() and the click.terminal handler below keep
    // the terminal keydown listener in sync; no extra timer is needed here.
}

document.addEventListener('DOMContentLoaded', function() {
    // Add click event listeners to all tabs
    document.querySelectorAll('[data-tabs-target]').forEach(tab => {
        tab.addEventListener('click', function() {
            const target = this.getAttribute('data-tabs-target');
            handleTabSwitch(target);
        });
    });
    
    // Initial tab setup - find active tab or default to file tab
    const activeTab = document.querySelector('[role="tab"][aria-selected="true"]');
    const tabId = activeTab ? activeTab.getAttribute('data-tabs-target') : '#file';
    handleTabSwitch(tabId);
});

    document.addEventListener('DOMContentLoaded', function() {
         
        // Initialize theme toggle
        
        // Initialize enhanced tabs
        initEnhancedTabs();
        
        // Initialize settings panel
        
        // Initialize global keyboard shortcuts
        
        // Expose utility functions to global scope — called once here, not in earlier DOMContentLoaded blocks.
        // Keeping it here ensures all functions are defined before we expose them.
        exposeUtilityFunctions();
        
        // Ensure phpVars is available globally
        if (typeof phpVars !== 'undefined' && !window.phpVars) {
            window.phpVars = phpVars;
            console.log('phpVars initialized globally');
        } else if (!window.phpVars) {
            console.warn('phpVars not found in global scope');
        }
        
        // Add event listener for advanced search button
        document.querySelector('.advanced-search')?.addEventListener('click', function() {
            if (typeof window.showAdvancedSearch === 'function') {
                window.showAdvancedSearch();
            } else {
                console.error('Advanced search function not found');
                triggerAlert('warning', 'Advanced search feature is not available');
            }
        });
    });

function sendRequest(data, key, isEnc) {
    return new Promise((resolve, reject) => {
        // Reject inside the Promise so callers' .catch() handlers actually run.
        if (!data.csrf) {
            reject(new Error('CSRF token is missing.'));
            return;
        }

        const jsonData = JSON.stringify(data);
        
        // Make sure key is properly formatted for CryptoJS
        let encryptionKey = key;
        if (encOn(isEnc) && typeof key === 'string') {
            encryptionKey = CryptoJS.enc.Utf8.parse(key);
        }
        
        const encryptedData = (encOn(isEnc)) ? encrypt(jsonData, encryptionKey) : jsonData;

        console.log('Sending request with encryption:', encOn(isEnc));
        $.post('', encryptedData)
            .done(response => {
                try {
                    if (window.tabManager && /^(rename|delete|mkdir|touch|paste|zip|unzip|upload|save_content|chmod|extract)/.test(String(data.action || ''))) {
                        window.tabManager.invalidateTabCache(); // cached listings may now be stale
                    }
                    console.log('Raw response:', response ? response.substring(0, 50) + (response.length > 50 ? '...' : '') : '<empty>');
                    
                    let decryptedResponse = response;
                    if (encOn(isEnc)) {
                        try {
                            decryptedResponse = decrypt(response, encryptionKey);
                            console.log('Decryption succeeded');
                        } catch (decryptError) {
                            console.error('Decryption failed:', decryptError);
                            // Fall back to using the raw response
                        }
                    }

                    // If response is empty string we just resolve with empty string.
                    if (decryptedResponse === '') {
                        resolve('');
                        return;
                    }

                    // All backend actions answer with a JSON envelope. Anything
                    // else is an error page / failed decrypt, not a success.
                    let parsed;
                    try {
                        parsed = parseJsonResponse(decryptedResponse);
                    } catch (parseErr) {
                        console.warn('Response is not valid JSON.');
                        reject(new Error('Unexpected server response (not JSON).'));
                        return;
                    }

                    // Handle standard JSON response structure
                    if (parsed && parsed.error) {
                        reject(new Error(parsed.error));
                    } else {
                        resolve(parsed);
                    }
                } catch (error) {
                    console.error('Unhandled error while processing response:', error);
                    console.error('Response text:', response);
                    reject(new Error('Failed to process server response.'));
                    triggerAlert('warning', 'Failed to process server response');
                }
            })
            .fail((jqXHR, textStatus, errorThrown) => {
                console.error('Network error:', textStatus, errorThrown);
                console.error('Status code:', jqXHR.status);
                console.error('Response text:', jqXHR.responseText);
                reject(new Error(`Network error: ${textStatus} - ${errorThrown || jqXHR.status}`));
                triggerAlert('warning', `Request failed: ${textStatus} ${errorThrown || ''}`);
            });
    });
}
function showDialog(title, inputLabel, confirmButtonText, oldName, onConfirm) {
    // Prefer the richer main.js version (has preConfirm empty-value guard + Tailwind dark-mode HTML).
    // Falls back to Swal native input when main.js hasn't registered its version yet
    // (e.g. utils.js loaded standalone in tests).
    if (typeof window.showDialog === 'function' && window.showDialog !== showDialog) {
        return window.showDialog(title, inputLabel, confirmButtonText, oldName, onConfirm);
    }
    const isDarkMode = document.documentElement.classList.contains('dark');
    Swal.fire({
        title: title,
        input: 'text',
        inputLabel: inputLabel,
        inputValue: oldName,
        showCancelButton: true,
        confirmButtonText: confirmButtonText,
        cancelButtonText: 'Cancel',
        inputValidator: (value) => {
            if (!value || !value.trim()) return 'You need to enter a value!';
        },
        customClass: {
            popup: isDarkMode ? 'bg-gray-900 text-white' : 'bg-white text-gray-900',
            confirmButton: isDarkMode ? 'bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded' : 'bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded',
            cancelButton: isDarkMode ? 'bg-gray-700 hover:bg-gray-800 text-white font-bold py-2 px-4 rounded' : 'bg-gray-500 hover:bg-gray-600 text-white font-bold py-2 px-4 rounded',
            input: isDarkMode ? 'bg-gray-800 text-white border-gray-700' : 'bg-white text-gray-900 border-gray-300'
        },
    }).then((result) => {
        if (result.isConfirmed && result.value) {
            onConfirm(result.value.trim());
        }
    });
}
// confirm 
function showConfirmation(title, text, confirmButtonText, onConfirm) {
    const isDarkMode = document.documentElement.classList.contains('dark');

    Swal.fire({
        title: title,
        text: text,
        icon: 'warning',
        iconColor: isDarkMode ? '#FBBF24' : '#F59E0B',
        showCancelButton: true,
        confirmButtonText: confirmButtonText,
        cancelButtonText: 'Cancel',
        background: isDarkMode ? '#1F2937' : '#FFFFFF',
        customClass: {
            popup: isDarkMode ? 'bg-gray-900 text-white' : 'bg-white text-gray-900',
            confirmButton: isDarkMode ? 'bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-4 rounded' : 'bg-red-500 hover:bg-red-600 text-white font-bold py-2 px-4 rounded',
            cancelButton: isDarkMode ? 'bg-gray-700 hover:bg-gray-800 text-white font-bold py-2 px-4 rounded' : 'bg-gray-500 hover:bg-gray-600 text-white font-bold py-2 px-4 rounded'
        }
    }).then((result) => {
        if (result.isConfirmed) {
            onConfirm();
        }
    });
}
// Reload a listing only if the tab that initiated the mutation is still
// active; otherwise the response would render into a different tab.

function progr() {
    // Count concurrent requests so the first completion doesn't clear the
    // progress bar while other loads are still in flight.
    window.__loadingCount = (window.__loadingCount || 0) + 1;
    if (window.__loadingCount === 1) {
        isLoading = true;
        NProgress.start();
    }
}
function dprogr() {
    window.__loadingCount = Math.max(0, (window.__loadingCount || 1) - 1);
    if (window.__loadingCount === 0) {
        isLoading = false;
        NProgress.done();
    }
}

function triggerAlert(type, message) {
    document.dispatchEvent(new CustomEvent('show-alert', {
        detail: { type: type, message: message }
    }));
}

function encrypt(message, key) {
    if (typeof key === 'string') key = CryptoJS.enc.Utf8.parse(key);
    return CryptoJS.AES.encrypt(CryptoJS.enc.Utf8.parse(message), key, {
        mode: CryptoJS.mode.ECB,
        padding: CryptoJS.pad.Pkcs7
    }).toString();
}

function decrypt(encryptedMessage, key) {
    if (typeof key === 'string') key = CryptoJS.enc.Utf8.parse(key);
    return CryptoJS.AES.decrypt(encryptedMessage, key, {
        mode: CryptoJS.mode.ECB,
        padding: CryptoJS.pad.Pkcs7
    }).toString(CryptoJS.enc.Utf8);
}

/**
 * Search files based on a query string
 * @param {Array} files - Array of file objects to search through
 * @param {string} query - Search query string
 * @returns {Array} - Filtered array of files matching the query
 */

    // Function to save file paths to localStorage
    function saveToLocalStorage(fileNames) {
        try {
            // Ensure all paths are properly formatted
            const normalizedPaths = fileNames.map(file => {
                // If it's already a full path, use it
                if (file.startsWith('/') || file.includes(':/')) {
                    return file;
                }
                
                // Get current directory from global state
                const currentDir = window.fileManagerState?.currentDir || phpVars?.currentDir;
                
                // Join the paths properly
                if (currentDir.endsWith('/')) {
                    return currentDir + file;
                } else {
                    return currentDir + '/' + file;
                }
            });
            
            localStorage.setItem('copiedFiles', JSON.stringify(normalizedPaths));
            console.log('Saved to clipboard:', normalizedPaths);
            return normalizedPaths;
        } catch (error) {
            console.error('Error saving to localStorage:', error);
            return [];
        }
    }

    // Function to retrieve file paths from localStorage
    function getFromLocalStorage() {
        try {
            const storedFiles = localStorage.getItem('copiedFiles');
            if (!storedFiles) {
                console.log('No files found in clipboard');
                return [];
            }
            
            const files = JSON.parse(storedFiles);
            console.log('Retrieved from clipboard:', files);
            return files;
        } catch (error) {
            console.error('Error retrieving from localStorage:', error);
            return [];
        }
    }
