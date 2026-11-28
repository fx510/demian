function initSettings() {
    // Load settings from localStorage
    loadSettings();
    
    // Theme buttons
    document.getElementById('light-theme-btn')?.addEventListener('click', () => {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('color-theme', 'light');
        updateEditorTheme('vs');
    });
    
    document.getElementById('dark-theme-btn')?.addEventListener('click', () => {
        document.documentElement.classList.add('dark');
        localStorage.setItem('color-theme', 'dark');
        updateEditorTheme('vs-dark');
    });
    
    document.getElementById('system-theme-btn')?.addEventListener('click', () => {
        localStorage.removeItem('color-theme');
        // Use system preference
        if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
            document.documentElement.classList.add('dark');
            updateEditorTheme('vs-dark');
        } else {
            document.documentElement.classList.remove('dark');
            updateEditorTheme('vs');
        }
    });
    
    // Font size slider
    const fontSizeSlider = document.getElementById('font-size');
    if (fontSizeSlider) {
        fontSizeSlider.addEventListener('input', (e) => {
            const fontSize = e.target.value;
            document.documentElement.style.fontSize = fontSize + 'px';
            localStorage.setItem('font-size', fontSize);
        });
    }
    
    // Terminal font size slider
    const terminalFontSizeSlider = document.getElementById('terminal-font-size');
    if (terminalFontSizeSlider) {
        terminalFontSizeSlider.addEventListener('input', (e) => {
            const fontSize = e.target.value;
            const terminalContent = document.querySelector('terminal content');
            if (terminalContent) {
                terminalContent.style.fontSize = fontSize + 'px';
            }
            localStorage.setItem('terminal-font-size', fontSize);
        });
    }
    
    // UI Animation toggle
    const enableAnimations = document.getElementById('enable-animations');
    if (enableAnimations) {
        enableAnimations.addEventListener('change', (e) => {
            document.body.classList.toggle('disable-animations', !e.target.checked);
            localStorage.setItem('enable-animations', e.target.checked);
        });
    }

    // File Manager Settings
    const showHiddenFiles = document.getElementById('show-hidden');
    if (showHiddenFiles) {
        showHiddenFiles.addEventListener('change', (e) => {
            localStorage.setItem('show-hidden-files', e.target.checked);
            // Reload current directory to apply changes
            window.loadDirectory(window.fileManagerState?.currentDir || phpVars.currentDir, 1, getCsrfToken(), CryptoJS.enc.Utf8.parse(phpVars.encryptionKey), phpVars.isEnc);
        });
    }

    const showFileSize = document.getElementById('show-file-size');
    if (showFileSize) {
        showFileSize.addEventListener('change', (e) => {
            localStorage.setItem('show-file-size', e.target.checked);
            // Reload current directory to apply changes
            window.loadDirectory(window.fileManagerState?.currentDir || phpVars.currentDir, 1, getCsrfToken(), CryptoJS.enc.Utf8.parse(phpVars.encryptionKey), phpVars.isEnc);
        });
    }

    const showFileDate = document.getElementById('show-file-date');
    if (showFileDate) {
        showFileDate.addEventListener('change', (e) => {
            localStorage.setItem('show-file-date', e.target.checked);
            // Reload current directory to apply changes
            window.loadDirectory(window.fileManagerState?.currentDir || phpVars.currentDir, 1, getCsrfToken(), CryptoJS.enc.Utf8.parse(phpVars.encryptionKey), phpVars.isEnc);
        });
    }

    const defaultSort = document.getElementById('default-sort');
    if (defaultSort) {
        defaultSort.addEventListener('change', (e) => {
            localStorage.setItem('default-sort', e.target.value);
            // Reload current directory to apply changes
            window.loadDirectory(window.fileManagerState?.currentDir || phpVars.currentDir, 1, getCsrfToken(), CryptoJS.enc.Utf8.parse(phpVars.encryptionKey), phpVars.isEnc);
        });
    }

    // Terminal Settings
    const terminalWrap = document.getElementById('terminal-wrap');
    if (terminalWrap) {
        terminalWrap.addEventListener('change', (e) => {
            localStorage.setItem('terminal-wrap', e.target.checked);
            // Apply terminal wrap setting
            if (window.terminal) {
                window.terminal.setOption('wrap', e.target.checked);
            }
        });
    }

    const terminalBell = document.getElementById('terminal-bell');
    if (terminalBell) {
        terminalBell.addEventListener('change', (e) => {
            localStorage.setItem('terminal-bell', e.target.checked);
            // Apply terminal bell setting
            if (window.terminal) {
                window.terminal.setOption('bellStyle', e.target.checked ? 'sound' : 'none');
            }
        });
    }

    const terminalTheme = document.getElementById('terminal-theme');
    if (terminalTheme) {
        terminalTheme.addEventListener('change', (e) => {
            localStorage.setItem('terminal-theme', e.target.value);
            // Apply terminal theme
            if (window.terminal) {
                window.terminal.setOption('theme', e.target.value);
            }
        });
    }

    // Editor Settings
    const editorThemeSelect = document.getElementById('editor-theme');
    if (editorThemeSelect) {
        editorThemeSelect.addEventListener('change', (e) => {
            const theme = e.target.value;
            if (theme === 'system') {
                // Use system preference
                updateEditorTheme(window.matchMedia('(prefers-color-scheme: dark)').matches ? 'vs-dark' : 'vs');
                localStorage.setItem('editor-theme', 'system');
            } else {
                updateEditorTheme(theme);
                localStorage.setItem('editor-theme', theme);
            }
        });
    }
    
    // Tab size select
    const tabSizeSelect = document.getElementById('tab-size');
    if (tabSizeSelect) {
        tabSizeSelect.addEventListener('change', (e) => {
            const tabSize = e.target.value;
            if (window.editor) {
                window.editor.setOption('tabSize', parseInt(tabSize));
            }
            localStorage.setItem('tab-size', tabSize);
        });
    }
    
    // Editor options
    const wordWrapCheckbox = document.getElementById('word-wrap');
    if (wordWrapCheckbox) {
        wordWrapCheckbox.addEventListener('change', (e) => {
            if (window.editor) {
                window.editor.setOption('lineWrapping', e.target.checked);
            }
            localStorage.setItem('word-wrap', e.target.checked);
        });
    }

    const autoCloseBrackets = document.getElementById('auto-close-brackets');
    if (autoCloseBrackets) {
        autoCloseBrackets.addEventListener('change', (e) => {
            if (window.editor) {
                window.editor.setOption('autoCloseBrackets', e.target.checked);
            }
            localStorage.setItem('auto-close-brackets', e.target.checked);
        });
    }

    const highlightActiveLine = document.getElementById('highlight-active-line');
    if (highlightActiveLine) {
        highlightActiveLine.addEventListener('change', (e) => {
            if (window.editor) {
                window.editor.setOption('styleActiveLine', e.target.checked);
            }
            localStorage.setItem('highlight-active-line', e.target.checked);
        });
    }
    
    // Default items per page select
    const defaultItemsSelect = document.getElementById('default-items');
    if (defaultItemsSelect) {
        defaultItemsSelect.addEventListener('change', (e) => {
            const itemsPerPage = e.target.value;
            localStorage.setItem('default-items-per-page', itemsPerPage);
            
            // Update the current itemLimit dropdown
            const itemLimitElement = document.getElementById('itemLimit');
            if (itemLimitElement) {
                itemLimitElement.value = itemsPerPage;
                // Trigger change to refresh the view
                const event = new Event('change');
                itemLimitElement.dispatchEvent(event);
            }
        });
    }
    
    // Save settings button
    document.getElementById('save-settings')?.addEventListener('click', () => {
        saveSettings();
        triggerAlert('success', 'Settings saved successfully!');
    });
}

// Load settings from localStorage
function loadSettings() {
    // Font size
    const fontSize = localStorage.getItem('font-size') || '14';
    document.documentElement.style.fontSize = fontSize + 'px';
    const fontSizeSlider = document.getElementById('font-size');
    if (fontSizeSlider) fontSizeSlider.value = fontSize;
    
    // Terminal font size
    const terminalFontSize = localStorage.getItem('terminal-font-size') || '14';
    const terminalContent = document.querySelector('terminal content');
    if (terminalContent) terminalContent.style.fontSize = terminalFontSize + 'px';
    const terminalFontSizeSlider = document.getElementById('terminal-font-size');
    if (terminalFontSizeSlider) terminalFontSizeSlider.value = terminalFontSize;

    // UI Animations
    const enableAnimations = localStorage.getItem('enable-animations') !== 'false';
    document.body.classList.toggle('disable-animations', !enableAnimations);
    const animationsCheckbox = document.getElementById('enable-animations');
    if (animationsCheckbox) animationsCheckbox.checked = enableAnimations;

    // File Manager Settings
    const showHidden = localStorage.getItem('show-hidden-files') === 'true';
    const showHiddenCheckbox = document.getElementById('show-hidden');
    if (showHiddenCheckbox) showHiddenCheckbox.checked = showHidden;

    const showFileSize = localStorage.getItem('show-file-size') !== 'false';
    const showFileSizeCheckbox = document.getElementById('show-file-size');
    if (showFileSizeCheckbox) showFileSizeCheckbox.checked = showFileSize;

    const showFileDate = localStorage.getItem('show-file-date') !== 'false';
    const showFileDateCheckbox = document.getElementById('show-file-date');
    if (showFileDateCheckbox) showFileDateCheckbox.checked = showFileDate;

    const defaultSort = localStorage.getItem('default-sort') || 'date-desc';
    const defaultSortSelect = document.getElementById('default-sort');
    if (defaultSortSelect) defaultSortSelect.value = defaultSort;

    // Terminal Settings
    const terminalWrap = localStorage.getItem('terminal-wrap') !== 'false';
    const terminalWrapCheckbox = document.getElementById('terminal-wrap');
    if (terminalWrapCheckbox) terminalWrapCheckbox.checked = terminalWrap;

    const terminalBell = localStorage.getItem('terminal-bell') === 'true';
    const terminalBellCheckbox = document.getElementById('terminal-bell');
    if (terminalBellCheckbox) terminalBellCheckbox.checked = terminalBell;

    const terminalTheme = localStorage.getItem('terminal-theme') || 'default';
    const terminalThemeSelect = document.getElementById('terminal-theme');
    if (terminalThemeSelect) terminalThemeSelect.value = terminalTheme;
    
    // Editor theme
    const editorTheme = localStorage.getItem('editor-theme') || 'system';
    const editorThemeSelect = document.getElementById('editor-theme');
    if (editorThemeSelect) editorThemeSelect.value = editorTheme;
    
    // Tab size
    const tabSize = localStorage.getItem('tab-size') || '4';
    const tabSizeSelect = document.getElementById('tab-size');
    if (tabSizeSelect) tabSizeSelect.value = tabSize;
    
    // Editor options
    const wordWrap = localStorage.getItem('word-wrap') !== 'false';
    const wordWrapCheckbox = document.getElementById('word-wrap');
    if (wordWrapCheckbox) wordWrapCheckbox.checked = wordWrap;

    const autoCloseBrackets = localStorage.getItem('auto-close-brackets') !== 'false';
    const autoCloseBracketsCheckbox = document.getElementById('auto-close-brackets');
    if (autoCloseBracketsCheckbox) autoCloseBracketsCheckbox.checked = autoCloseBrackets;

    const highlightActiveLine = localStorage.getItem('highlight-active-line') !== 'false';
    const highlightActiveLineCheckbox = document.getElementById('highlight-active-line');
    if (highlightActiveLineCheckbox) highlightActiveLineCheckbox.checked = highlightActiveLine;
    
    // Default items per page
    const defaultItems = localStorage.getItem('default-items-per-page') || '50';
    const defaultItemsSelect = document.getElementById('default-items');
    if (defaultItemsSelect) defaultItemsSelect.value = defaultItems;
    
    // Apply items per page to current view
    const itemLimitElement = document.getElementById('itemLimit');
    if (itemLimitElement && defaultItems) {
        itemLimitElement.value = defaultItems;
    }

    // Telegram settings: localStorage has no expiry, so these survive reloads.
    const tgEnabled = document.getElementById('telegram-enabled');
    if (tgEnabled) tgEnabled.checked = localStorage.getItem('telegram-enabled') === 'true';
    const tgToken = document.getElementById('telegram-bot-token');
    if (tgToken) tgToken.value = localStorage.getItem('telegram-bot-token') || '';
    const tgChat = document.getElementById('telegram-chat-id');
    if (tgChat) tgChat.value = localStorage.getItem('telegram-chat-id') || '';
}

// Save all settings to localStorage
function saveSettings() {
    // Font size
    const fontSizeSlider = document.getElementById('font-size');
    if (fontSizeSlider) localStorage.setItem('font-size', fontSizeSlider.value);
    
    // Terminal font size
    const terminalFontSizeSlider = document.getElementById('terminal-font-size');
    if (terminalFontSizeSlider) localStorage.setItem('terminal-font-size', terminalFontSizeSlider.value);

    // UI Animations
    const enableAnimations = document.getElementById('enable-animations');
    if (enableAnimations) localStorage.setItem('enable-animations', enableAnimations.checked);

    // File Manager Settings
    const showHidden = document.getElementById('show-hidden');
    if (showHidden) localStorage.setItem('show-hidden-files', showHidden.checked);

    const showFileSize = document.getElementById('show-file-size');
    if (showFileSize) localStorage.setItem('show-file-size', showFileSize.checked);

    const showFileDate = document.getElementById('show-file-date');
    if (showFileDate) localStorage.setItem('show-file-date', showFileDate.checked);

    const defaultSort = document.getElementById('default-sort');
    if (defaultSort) localStorage.setItem('default-sort', defaultSort.value);

    // Terminal Settings
    const terminalWrap = document.getElementById('terminal-wrap');
    if (terminalWrap) localStorage.setItem('terminal-wrap', terminalWrap.checked);

    const terminalBell = document.getElementById('terminal-bell');
    if (terminalBell) localStorage.setItem('terminal-bell', terminalBell.checked);

    const terminalTheme = document.getElementById('terminal-theme');
    if (terminalTheme) localStorage.setItem('terminal-theme', terminalTheme.value);
    
    // Editor theme
    const editorThemeSelect = document.getElementById('editor-theme');
    if (editorThemeSelect) localStorage.setItem('editor-theme', editorThemeSelect.value);
    
    // Tab size
    const tabSizeSelect = document.getElementById('tab-size');
    if (tabSizeSelect) localStorage.setItem('tab-size', tabSizeSelect.value);
    
    // Editor options
    const wordWrapCheckbox = document.getElementById('word-wrap');
    if (wordWrapCheckbox) localStorage.setItem('word-wrap', wordWrapCheckbox.checked);

    const autoCloseBrackets = document.getElementById('auto-close-brackets');
    if (autoCloseBrackets) localStorage.setItem('auto-close-brackets', autoCloseBrackets.checked);

    const highlightActiveLine = document.getElementById('highlight-active-line');
    if (highlightActiveLine) localStorage.setItem('highlight-active-line', highlightActiveLine.checked);
    
    // Default items per page
    const defaultItemsSelect = document.getElementById('default-items');
    if (defaultItemsSelect) localStorage.setItem('default-items-per-page', defaultItemsSelect.value);

    // Telegram credentials stay in localStorage (no TTL) and are never
    // rendered by PHP into the HTML source.
    const tgEnabled = document.getElementById('telegram-enabled');
    if (tgEnabled) localStorage.setItem('telegram-enabled', tgEnabled.checked);
    const tgToken = document.getElementById('telegram-bot-token');
    if (tgToken) localStorage.setItem('telegram-bot-token', tgToken.value.trim());
    const tgChat = document.getElementById('telegram-chat-id');
    if (tgChat) localStorage.setItem('telegram-chat-id', tgChat.value.trim());
}

// Update editor theme
function updateEditorTheme(theme) {
    // Store theme preference globally
    window.editorThemePreference = theme;
    
    // Map Monaco themes to CodeMirror themes
    // Monaco: 'vs' (light), 'vs-dark' (dark), or 'system'
    let codeMirrorTheme = 'eclipse'; // default light theme
    
    if (theme === 'vs-dark' || 
        (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
        codeMirrorTheme = 'dracula'; // dark theme
    }
    
    // Apply theme to CodeMirror editor if it's available
    if (window.editor && typeof window.editor.setOption === 'function') {
        try {
            window.editor.setOption('theme', codeMirrorTheme);
            
            // Update theme-related UI elements
            const editorContainer = document.getElementById('editorContainer');
            if (editorContainer) {
                if (codeMirrorTheme === 'dracula') {
                    editorContainer.classList.add('dark-editor');
                    editorContainer.classList.remove('light-editor');
                } else {
                    editorContainer.classList.add('light-editor');
                    editorContainer.classList.remove('dark-editor');
                }
            }
            
            // Update bottom status bar if it exists
            const editorStatus = document.getElementById('editorStatus');
            if (editorStatus) {
                if (codeMirrorTheme === 'dracula') {
                    editorStatus.classList.add('dark-status');
                    editorStatus.classList.remove('light-status');
                } else {
                    editorStatus.classList.add('light-status');
                    editorStatus.classList.remove('dark-status');
                }
            }
            
            console.log('Editor theme updated to:', codeMirrorTheme);
        } catch (error) {
            console.error('Error updating editor theme:', error);
        }
    } else {
        console.log('CodeMirror editor not available, theme will be applied when editor loads');
    }
}

window.initEditorLanguageSelector = function() {
    const languageSelector = document.getElementById('editorLanguage');
    if (!languageSelector || languageSelector.dataset.initialized) return;
    
    // Add event listener to update editor mode on language change
    languageSelector.addEventListener('change', function() {
        const selectedMode = this.value;
        if (window.editor && selectedMode) {
            try {
                window.editor.setOption('mode', selectedMode);
                console.log('Editor mode changed to:', selectedMode);
                
                // Update status bar
                const statusEl = document.getElementById('editorStatus');
                if (statusEl) {
                    const currentText = statusEl.textContent || '';
                    // Replace just the language part
                    const updatedText = currentText.replace(/\|.*\|/, `| ${selectedMode} |`);
                    statusEl.textContent = updatedText;
                }
            } catch (error) {
                console.error('Error changing editor mode:', error);
            }
        }
    });
    
    languageSelector.dataset.initialized = 'true';
    console.log('Editor language selector initialized');
};

// Function to initialize global keyboard shortcuts
