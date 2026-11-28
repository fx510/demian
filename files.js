function initializeFileManager(csrf, currentDir, isEnc, encryptionKey) {
    // Each call adds document-level handlers; initialize only once.
    if (window.__fileManagerInitialized) return;
    window.__fileManagerInitialized = true;

    const key = encOn(isEnc) ? (encryptionKey) : "null";


    // Event delegation for rename button
    document.addEventListener('click', function (event) {
        if (event.target.classList.contains('fa-edit')) {
            const oldName = event.target.dataset.file;
            renameFile(oldName, csrf, (window.fileManagerState && window.fileManagerState.currentDir) || currentDir, key, isEnc);
        }
    });

    // Event delegation for delete button
    document.addEventListener('click', function (event) {
        if (event.target.classList.contains('fa-trash-alt')) {
            const filePath = event.target.dataset.file;
            if (filePath) {
                deleteFile(filePath, csrf, (window.fileManagerState && window.fileManagerState.currentDir) || currentDir, key, isEnc);
            }
        }
    });



    // Event delegation for table row clicks to toggle checkboxes
    document.addEventListener('click', function (event) {
        // Find if we clicked on a table cell (td) that's part of the file list
        const td = event.target.closest('td');
        if (!td) return;
        
        // Skip if we clicked directly on a checkbox, link, or button
        if (event.target.tagName === 'INPUT' || 
            event.target.tagName === 'A' || 
            event.target.tagName === 'BUTTON' ||
            event.target.tagName === 'I' ||
            event.target.tagName === 'TH') {
            return;
        }
        
        // Skip if we clicked on a table header or if not in the fileList tbody
        if (td.closest('thead') || !td.closest('#fileList')) {
            return;
        }
        
        // Find the parent row
        const tr = td.closest('tr');
        if (!tr) return;
        
        // Find the checkbox in this row
        const checkbox = tr.querySelector('.file-checkbox');
        if (!checkbox) return;
        
        // Toggle the checkbox
        checkbox.checked = !checkbox.checked;
        
        // Update the selected files state
        if (checkbox.dataset.file) {
            updateSelectedFiles(checkbox.dataset.file, checkbox.checked);
            
            // Add visual feedback
            if (checkbox.checked) {
                tr.classList.add('bg-blue-50', 'dark:bg-blue-900/20');
            } else {
                tr.classList.remove('bg-blue-50', 'dark:bg-blue-900/20');
            }
        }
    });

   

    // Load the initial directory
    loadDirectory(currentDir, 1, csrf, key, isEnc);
}



function reloadIfOwnerUnchanged(ownerTabId, dir, csrf, key, isEnc) {
    if (ownerTabId && window.tabManager && window.tabManager.activeTabId !== ownerTabId) return;
    loadDirectory(dir, 1, csrf, key, isEnc);
}

function renameFile(oldName, csrf, currentDir, key, isEnc) {
    csrf = getCsrfToken() || csrf; // always use the live cookie token
     showDialog(
        'Rename File',  
        'Enter the new name for the file:',  
        'Rename', 
        oldName,  
        (newName) => {
            // Callback function executed when the user confirms
            if (newName && newName.trim() !== oldName) {
                const ownerTabId = window.tabManager ? window.tabManager.activeTabId : null;
                sendRequest({ csrf, action: 'rename', oldName, newName: newName.trim(), dir: currentDir }, key, isEnc)
                    .then(() => {
                        triggerAlert('success', 'File renamed successfully!');
                        reloadIfOwnerUnchanged(ownerTabId, currentDir, csrf, key, isEnc);
                    })
                    .catch(error => {
                        triggerAlert('warning', error); // Show error message
                        console.error('Error renaming file:', error); // Log error for debugging
                    });
            }
        }
    );
}
 


function deleteFile(fileName, csrf, currentDir, key, isEnc) {
    csrf = getCsrfToken() || csrf; // always use the live cookie token
    console.log("currentDir : "+currentDir);
    showConfirmation(
        'Delete File', // Title
        `Are you sure you want to delete "${fileName}"?`, // Text
        'Delete', // Confirm button text
        () => {
            // Callback function executed when the user confirms
            const ownerTabId = window.tabManager ? window.tabManager.activeTabId : null;
            sendRequest({ csrf, action: 'delete', file: fileName, dir: currentDir }, key, isEnc)
                .then(() => {
                    triggerAlert('success', `"${fileName}" has been deleted successfully!`);
                    reloadIfOwnerUnchanged(ownerTabId, currentDir, csrf, key, isEnc);
                })
                .catch(error => {
                    triggerAlert('warning', error); // Show error message
                    console.error('Error deleting file:', error); // Log error for debugging
                });
        }
    );
}
// function handleDirectoryResponse(response, isEnc, key, dir, page, csrf) {

//     let decryptedResponse = encOn(isEnc) ? decrypt(response, key) : response;
//     console.log(key);
//     const result = parseJsonResponse(decryptedResponse);

//     try {


//         // console.log(response);


//         if (result.error) {
//             triggerAlert('warning', result.error);
//         } else {
//             fileManagerState.totalPages = result.totalPages;

//             if (page === 1) {
//                 fileManagerState.files = result.files; // Reset files for the first page
//                 renderFiles(result.files, dir, csrf, key, isEnc);
//             } else {
//                 fileManagerState.files = fileManagerState.files.concat(result.files); // Append new files
//                 appendFiles(result.files, dir, csrf, key, isEnc);
//             }

//         }

//     } catch (error) {
//         // triggerAlert('warning', 'An error occurred while loading the directory.');
//         // Log detailed error information to the console for debugging
//         // console.error('POST Request Failed:',error);
//         console.error(error);


//         // console.error('Response Text:', error.message);
//     }
// }

function loadDirectory(dir, page, csrf, key, isEnc, itemsPerPage) {
    progr();
    
    // Get default items per page from localStorage if not provided
    if (!itemsPerPage) {
        const itemLimitElement = document.getElementById('itemLimit');
        if (itemLimitElement && itemLimitElement.value) {
            itemsPerPage = itemLimitElement.value;
        } else {
        const defaultItemsPerPage = localStorage.getItem('default-items-per-page');
            itemsPerPage = defaultItemsPerPage || '50';
        }
    }
    
    // For numeric values, ensure it's a valid number
    if (itemsPerPage !== 'all' && itemsPerPage !== 'infinity') {
        const parsedValue = parseInt(itemsPerPage, 10);
        if (isNaN(parsedValue) || parsedValue <= 0) {
            itemsPerPage = '50'; // Default to 50 if invalid
        }
    }
     
    const data = {
        csrf: csrf,
        action: 'list',
        dir: dir,
        page: page,
        itemsPerPage: itemsPerPage
    };
    const jsonData = JSON.stringify(data);

    const encryptedData = encOn(isEnc) ? encrypt(jsonData, key) : jsonData;

    // Capture the owning tab at request time — activeTabId is authoritative here
    // because loadDirectory is always called from handleTabContent or a navigation
    // action while that tab is active. Passing it through avoids a race condition
    // where the user switches tabs between the request and the response.
    const ownerTabId = window.tabManager ? window.tabManager.activeTabId : null;

    $.post('', encryptedData, function (response) {
        handleDirectoryResponse(response, isEnc, key, dir, page, csrf, ownerTabId);
        dprogr();
    }).fail(function () {
        triggerAlert('warning', 'An error occurred while loading the directory.');
        dprogr();
    });
}

function handleDirectoryResponse(response, isEnc, key, dir, page, csrf, ownerTabId = null) {
    let decryptedResponse = response;
    try {
        if (encOn(isEnc)) {
            try {
                decryptedResponse = decrypt(String(response).trim(), key);
            } catch (e) {
                decryptedResponse = '';
            }
        }
        // Empty decrypt result means the browser key does not match the server key.
        if (encOn(isEnc) && (!decryptedResponse || decryptedResponse.trim() === '')) {
            triggerAlert('warning', 'Encryption key mismatch. Hard-refresh the page and try again.');
            console.error('Key mismatch: phpVars.encryptionKey =', window.phpVars?.encryptionKey,
                'server response prefix =', String(response).slice(0, 40));
            return;
        }
        // Some responses arrive plaintext even when the page expects encryption.
        if (!decryptedResponse || !/[[{]/.test(String(decryptedResponse))) {
            decryptedResponse = response;
        }
        const result = parseJsonResponse(decryptedResponse);

        // Ensure fileManagerState is initialized
        if (!window.fileManagerState) {
            window.fileManagerState = {
                files: [],
                totalPages: 1,
                currentPage: 1,
                totalItems: 0,
                itemsPerPage: 50,
                currentSort: { column: 'name', direction: 'asc' },
                selectedFiles: []
            };
        }

        if (result.error) {
            triggerAlert('warning', result.error);
        } else {
            // Response belongs to a tab that is no longer active: cache it, leave UI/state/tab path alone.
            if (ownerTabId && window.tabManager && window.tabManager.activeTabId !== ownerTabId) {
                if (page === 1 && window.tabManager.tabs.some(t => t.id === ownerTabId)) {
                    window.tabManager.setTabCache(ownerTabId, {
                        dir: dir, files: result.files, totalPages: result.totalPages,
                        totalItems: result.totalItems || 0,
                        itemsPerPage: (document.getElementById('itemLimit') || {}).value || '50'
                    });
                }
                return;
            }

            // Update fileManagerState
            window.fileManagerState.files = result.files;
            window.fileManagerState.totalPages = result.totalPages;
            window.fileManagerState.currentPage = page;
            window.fileManagerState.currentDir = dir;
            window.fileManagerState.totalItems = result.totalItems || 0;
            
            // Get current items per page from the dropdown
            const itemLimitElement = document.getElementById('itemLimit');
            if (itemLimitElement) {
                const itemsPerPage = itemLimitElement.value;
                window.fileManagerState.itemsPerPage = itemsPerPage;
            }

            // Update current directory in global state.
            // Prefer setCurrentDir — it syncs the closure var + updir + breadcrumbs
            // with the dir we actually loaded, so callers don't have to keep
            // the closure in sync manually.
            if (typeof window.setCurrentDir === 'function') {
                window.setCurrentDir(dir);
            } else if (typeof window.updateCurrentPath === 'function') {
                window.updateCurrentPath();
            }

            // Render files
            renderFiles(result.files, dir, csrf, key, isEnc);
            
            // Update breadcrumbs
            if (typeof window.updateBreadcrumbs === 'function') {
                window.updateBreadcrumbs(dir);
            }
            
            // Update active tab path if available
            if (typeof window.updateActiveTabPath === 'function') {
                window.updateActiveTabPath(dir);
                
                // Save tabs state to localStorage after path update
                if (typeof window.saveTabsToLocalStorage === 'function') {
                    window.saveTabsToLocalStorage();
                }
            }
            
            // Update footer with item stats
            updateFileTableFooter();

            // --- Write to per-tab cache ---
            // Store the fetched listing so switching back to this tab is instant.
            // Only cache page-1 responses (we always reload from page 1 on tab switch).
            // Use ownerTabId (captured at request time) — not activeTabId — so a tab
            // switch that happens while the request is in-flight doesn't misdirect
            // the cache entry to the wrong tab.
            if (page === 1 && window.tabManager) {
                const targetTabId = ownerTabId || window.tabManager.activeTabId;
                if (targetTabId) {
                    const itemLimitEl = document.getElementById('itemLimit');
                    window.tabManager.setTabCache(targetTabId, {
                        dir:          dir,
                        files:        result.files,
                        totalPages:   result.totalPages,
                        totalItems:   result.totalItems || 0,
                        itemsPerPage: itemLimitEl ? itemLimitEl.value : '50'
                    });
                    console.log(`TabManager: cached listing for tab ${targetTabId} (${dir}, ${result.files.length} items)`);
                }
            }
        }
    } catch (error) {
        triggerAlert('warning', 'Failed to parse server response. Please reload the page.');
        console.error('Error parsing directory response:', error,
            'raw:', String(response).slice(0, 120),
            'decrypted:', String(decryptedResponse ?? '').slice(0, 120));
    }
}

function createFileRow(file, currentDir, csrf, key, isEnc) {
    let iconColorClass = 'text-blue-600 dark:text-blue-400';
    
    // Determine permission colors based on actual file access
    let permsColor;
    let permsTooltip;
    let rowBgClass;
    
    // Use file.wr to determine if file is writable
    if (file.wr) {
        permsColor = 'text-green-600 dark:text-green-400';
        permsTooltip = 'Writable';
        rowBgClass = 'bg-green-50 dark:bg-green-900/10';
    } 
    // If not writable but can read (assuming we can read it since we're seeing it)
    else if (file.perms && file.perms.includes('r')) {
        permsColor = 'text-yellow-600 dark:text-yellow-400';
        permsTooltip = 'Read Only';
        rowBgClass = 'bg-yellow-50 dark:bg-yellow-900/10';
    } 
    // No read/write permissions
    else {
        permsColor = 'text-blue-600 dark:text-blue-400';
        permsTooltip = 'No Read/Write Access';
        rowBgClass = 'bg-blue-50 dark:bg-blue-900/10';
    }
    
    let permsIcon = '';
    
    // Set icon color based on file type
    if (file.is_dir) {
        iconColorClass = 'text-yellow-600 dark:text-yellow-400';
    } else if (file.name.endsWith('.php') || file.name.endsWith('.py') || file.name.endsWith('.js')) {
        iconColorClass = 'text-green-600 dark:text-green-400';
    } else if (file.name.endsWith('.zip') || file.name.endsWith('.tar') || file.name.endsWith('.gz')) {
        iconColorClass = 'text-amber-600 dark:text-amber-400';
    }

    // Create full path for this file
    const fullPath = `${currentDir}/${file.name}`;
    
    // Create a unique ID for this file's checkbox
    // encodeURIComponent is collision-free (unlike replacing all non-alnum
    // with '_') and cannot inject markup into the id attribute.
    const checkboxId = `file-checkbox-${encodeURIComponent(file.name)}`;
    
    // Check if this file is in the selectedFiles array (by full path)
    const isSelected = window.fileManagerState && 
                      window.fileManagerState.selectedFiles && 
                      (window.fileManagerState.selectedFiles.includes(fullPath) || 
                       window.fileManagerState.selectedFiles.includes(file.name));
    
    const checkedAttr = isSelected ? 'checked' : '';
    
    // Create row class with permission-based colors
    let rowClass = 'border-b border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors duration-150';
    
    // If selected, use the selection color instead of permission color
    if (isSelected) {
        rowClass += ' bg-blue-50 dark:bg-blue-900/20';
    } else {
        rowClass += ' ' + rowBgClass;
    }

    return `
        <tr class="${rowClass}" data-file="${escapeHtml(file.name)}" data-full-path="${escapeHtml(fullPath)}">
            <td class="py-1 px-3 text-left">
                <input type="checkbox" id="${checkboxId}" 
                    class="file-checkbox w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 dark:focus:ring-blue-600 dark:ring-offset-gray-800 dark:focus:ring-offset-gray-800 focus:ring-2 dark:bg-gray-700 dark:border-gray-600" 
                    data-file="${escapeHtml(file.name)}" 
                    data-full-path="${escapeHtml(fullPath)}" 
                    ${checkedAttr} 
                />
            </td>
            <td class="py-3 px-6 text-left text-gray-900 dark:text-gray-300">
                <div class="flex items-center">
                    <i class="fas ${escapeHtml(file.icon)} mr-2 ${iconColorClass}"></i>
                ${file.is_dir
                        ? `<a href="#" class="font-medium directory-link hover:text-blue-600 dark:hover:text-blue-400 transition-colors duration-150" data-path="${escapeHtml(fullPath)}">${escapeHtml(file.name)}</a>`
                        : `<a href="#" class="font-medium file-link hover:text-blue-600 dark:hover:text-blue-400 transition-colors duration-150" data-file="${escapeHtml(fullPath)}">${escapeHtml(file.name)}</a>`
                }
                </div>
            </td>
            <td class="py-3 px-6 text-left text-gray-900 dark:text-gray-300">${escapeHtml(file.size)}</td>
            <td class="py-3 px-6 text-left text-gray-900 dark:text-gray-300">${escapeHtml(file.mtime)}</td>
            <td class="py-3 px-6 text-left text-gray-900 dark:text-gray-300">${escapeHtml(file.owner)}</td>
            <td class="py-3 px-6 text-left" title="${permsTooltip}">
                ${formatPermissions(file.perms, file.wr)}
            </td>
            <td class="py-3 px-6 text-left text-gray-900 dark:text-gray-300">
                <div class="flex space-x-2">
                ${!file.is_dir
                        ? `<button class="p-1 rounded-full hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors duration-150">
                              <i class="fas fa-edit text-yellow-600 dark:text-yellow-400" title="Rename" data-file="${escapeHtml(file.name)}"></i>
                           </button>
                           <button class="p-1 rounded-full hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors duration-150">
                              <i class="fas fa-trash-alt text-red-600 dark:text-red-400" title="Delete" data-file="${escapeHtml(fullPath)}"></i>
                           </button>
                           <button class="p-1 rounded-full hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors duration-150">
                       <i class="fas fa-download text-green-600 dark:text-green-400" title="Download" data-file="${escapeHtml(currentDir + '/' + file.name)}"></i>

                           </button>`
                        : `<button class="p-1 rounded-full hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors duration-150">
                              <i class="fas fa-edit text-yellow-600 dark:text-yellow-400" title="Rename" data-file="${escapeHtml(file.name)}"></i>
                           </button>
                           <button class="p-1 rounded-full hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors duration-150">
                              <i class="fas fa-trash-alt text-red-600 dark:text-red-400" title="Delete" data-file="${escapeHtml(fullPath)}"></i>
                           </button>`
                }
                </div>
            </td>
        </tr>
    `;
}

function searchFiles(files, query) {
    if (!files || !Array.isArray(files)) {
        console.error('Invalid files array provided to searchFiles');
        return [];
    }
    
    // If no query, return all files
    if (!query || query.trim() === '') {
        return files;
    }
    
    // Normalize the query
    const normalizedQuery = query.toLowerCase().trim();

    // Filter files based on the search query
    return files.filter(file => {
        if (!file) return false;
        
        // Search in all available properties
        return (
            // Always search in name
            (file.name && file.name.toLowerCase().includes(normalizedQuery)) ||
            // Search in other properties if they exist
            (file.owner && file.owner.toLowerCase().includes(normalizedQuery)) ||
            (file.perms && file.perms.toLowerCase().includes(normalizedQuery)) ||
            (file.size && file.size.toString().toLowerCase().includes(normalizedQuery)) ||
            (file.mtime && file.mtime.toLowerCase().includes(normalizedQuery))
        );
    });
}

/**
 * Update renderFiles to use the new searchFiles function
 * @param {Array} files - Array of file objects to render
 * @param {string} currentDir - Current directory
 * @param {string} csrf - CSRF token
 * @param {object} key - Encryption key
 * @param {string} isEnc - Whether encryption is enabled
 */
function renderFiles(files, currentDir, csrf, key, isEnc) {
    // Get search query from the search bar
    const searchBar = document.getElementById('searchBar') || document.querySelector('#searchBar');
    const searchQuery = searchBar ? searchBar.value.toLowerCase().trim() : '';
    
     
    // Get the file list element
    const fileList = document.getElementById('fileList');
    if (!fileList) {
        console.error('File list element not found');
        return;
    }
    
    // If no files, show a message
    if (!files || files.length === 0) {
        fileList.innerHTML = '<tr><td colspan="7" class="py-4 text-center text-gray-500">No files found</td></tr>';
        // Update footer with zero counts
        updateFileTableFooter();
        return;
    }

    // Filter files using the searchFiles function
    const filteredFiles = searchFiles(files, searchQuery);
 
    // Generate HTML for filtered files
    if (filteredFiles.length === 0) {
        fileList.innerHTML = '<tr><td colspan="7" class="py-4 text-center text-gray-500">No matching files found</td></tr>';
    } else {
        fileList.innerHTML = filteredFiles.map(file => createFileRow(file, currentDir, csrf, key, isEnc)).join('');
    }

    // Add event listeners for checkboxes
    addCheckboxEventListeners();
    
    // Update the table footer with item counts
    updateFileTableFooter();
}

/**
 * Update appendFiles to use the new searchFiles function
 * @param {Array} files - Array of file objects to append
 * @param {string} currentDir - Current directory
 * @param {string} csrf - CSRF token
 * @param {object} key - Encryption key
 * @param {string} isEnc - Whether encryption is enabled
 */
function appendFiles(files, currentDir, csrf, key, isEnc) {
    // Get search query from the search bar
    const searchBar = document.getElementById('searchBar') || document.querySelector('#searchBar');
    const searchQuery = searchBar ? searchBar.value.toLowerCase().trim() : '';
    
    console.log('Appending files with search query:', searchQuery);
    
    // Get the file list element
    const fileList = document.getElementById('fileList');
    if (!fileList) {
        console.error('File list element not found');
        return;
    }
    
    // If no files, do nothing
    if (!files || files.length === 0) {
        return;
    }

    // Filter files using the searchFiles function
    const filteredFiles = searchFiles(files, searchQuery);

    // Generate HTML for filtered files and append to the list
    if (filteredFiles.length > 0) {
    const html = filteredFiles.map(file => createFileRow(file, currentDir, csrf, key, isEnc)).join('');
    fileList.innerHTML += html;
        
        // Add event listeners for checkboxes
        addCheckboxEventListeners();
    }
}

// Function to add event listeners to checkboxes
function addCheckboxEventListeners() {
     const checkboxes = document.querySelectorAll('.file-checkbox');
     
    // Ensure fileManagerState exists
    if (!window.fileManagerState) {
        window.fileManagerState = { selectedFiles: [] };
    }
    
    // Ensure selectedFiles array exists
    if (!window.fileManagerState.selectedFiles) {
        window.fileManagerState.selectedFiles = [];
    }
    
     
    checkboxes.forEach(checkbox => {
        // Remove any existing event listeners
        checkbox.removeEventListener('change', checkboxChangeHandler);
        
        // Add the change event listener with a named function for easier removal
        checkbox.addEventListener('change', checkboxChangeHandler);
        
        // Apply initial state if this file should be checked according to fileManagerState
        const fullPath = checkbox.dataset.fullPath || checkbox.dataset.file;
        if (window.fileManagerState.selectedFiles.includes(fullPath)) {
            console.log(`Setting checkbox for ${fullPath} to checked based on fileManagerState`);
            checkbox.checked = true;
            const row = checkbox.closest('tr');
            if (row) {
                row.classList.add('bg-blue-50', 'dark:bg-blue-900/20');
            }
        } else {
            // If the file is not in selectedFiles, ensure the checkbox is unchecked
            checkbox.checked = false;
            const row = checkbox.closest('tr');
            if (row) {
                row.classList.remove('bg-blue-50', 'dark:bg-blue-900/20');
            }
        }
    });
    
    // Update the select all checkbox state
    updateSelectAllCheckbox();
}

// Function to update the state of the Select All checkbox based on current selections
function updateSelectAllCheckbox() {
    const selectAllCheckbox = document.getElementById('selectAll');
    if (!selectAllCheckbox) return;
    
    const fileCheckboxes = document.querySelectorAll('.file-checkbox');
    if (fileCheckboxes.length === 0) return;
    
    const allChecked = Array.from(fileCheckboxes).every(checkbox => checkbox.checked);
    const anyChecked = Array.from(fileCheckboxes).some(checkbox => checkbox.checked);
    
    selectAllCheckbox.checked = allChecked;
    selectAllCheckbox.indeterminate = !allChecked && anyChecked;
   
}

// Separate change handler function for checkboxes
function checkboxChangeHandler() {
    const row = this.closest('tr');
    const fileName = this.dataset.file;
    const fullPath = this.dataset.fullPath || fileName;
    
    console.log('Checkbox changed:', fileName);
    console.log('Checkbox state:', this.checked ? 'checked' : 'unchecked');
    console.log('Full path:', fullPath);
    
    // Print all selected files before update
    console.log('Selected files before update:', 
                window.fileManagerState?.selectedFiles ? 
                [...window.fileManagerState.selectedFiles] : []);
    
    if (this.checked) {
        row.classList.add('bg-blue-50', 'dark:bg-blue-900/20');
        updateSelectedFiles(fullPath, true, true);
    } else {
        row.classList.remove('bg-blue-50', 'dark:bg-blue-900/20');
        updateSelectedFiles(fullPath, false, true);
    }
    
    // Print all selected files after update
    console.log('Selected files after update:', 
                window.fileManagerState?.selectedFiles ? 
                [...window.fileManagerState.selectedFiles] : []);
    
    // Check if other checkboxes are also checked
    const checkedBoxes = document.querySelectorAll('.file-checkbox:checked');
    console.log('Total checked checkboxes:', checkedBoxes.length);
    
    // Update the select all checkbox state
    updateSelectAllCheckbox();
}

function sortFiles() {
    // Ensure fileManagerState is initialized
    if (!window.fileManagerState) {
        window.fileManagerState = {
            files: [],
            totalPages: 1,
            currentPage: 1,
            currentSort: { column: 'name', direction: 'asc' },
            selectedFiles: []
        };
        return; // Can't sort if there are no files
    }

    const { column, direction } = window.fileManagerState.currentSort;

    window.fileManagerState.files.sort((a, b) => {
        let valueA, valueB;

        // Handle different columns
        switch (column) {
            case 'name':
                valueA = a.name.toLowerCase();
                valueB = b.name.toLowerCase();
                break;
            case 'size':
                valueA = a.size === 'dir' ? -1 : parseFloat(a.size);
                valueB = b.size === 'dir' ? -1 : parseFloat(b.size);
                break;
            case 'mtime':
            case 'modified': // Add support for 'modified' column name from HTML
                valueA = new Date(a.mtime).getTime();
                valueB = new Date(b.mtime).getTime();
                break;
            case 'owner':
                valueA = a.owner.toLowerCase();
                valueB = b.owner.toLowerCase();
                break;
            case 'perms':
                valueA = a.perms;
                valueB = b.perms;
                break;
            default:
                valueA = a.name.toLowerCase();
                valueB = b.name.toLowerCase();
        }

        // Handle sorting direction
        if (direction === 'asc') {
            return valueA > valueB ? 1 : -1;
        } else {
            return valueA < valueB ? 1 : -1;
        }
    });
}

// Make sortFiles available globally
window.sortFiles = sortFiles;

function updateSelectedFiles(fileName, isChecked, isFullPath = false) {
    console.log(`updateSelectedFiles called: ${fileName}, checked: ${isChecked}, isFullPath: ${isFullPath}`);
    
    // Ensure fileManagerState is initialized
    if (!window.fileManagerState) {
        console.log('Initializing fileManagerState');
        window.fileManagerState = {
            selectedFiles: []
        };
    }
    
    // Ensure selectedFiles array exists
    if (!window.fileManagerState.selectedFiles) {
        console.log('Initializing selectedFiles array');
        window.fileManagerState.selectedFiles = [];
    }
    
    // If not a full path, try to find the checkbox to get the full path
    let fullPath = fileName;
    if (!isFullPath) {
        // Compare dataset values directly: filenames may contain quotes/brackets.
        const checkbox = Array.from(document.querySelectorAll('.file-checkbox'))
            .find(el => el.dataset.file === fileName);
        console.log('Checkbox found:', checkbox ? 'yes' : 'no');
        
        // If we found the checkbox and it has a full path attribute, use that
        if (checkbox && checkbox.dataset.fullPath) {
            fullPath = checkbox.dataset.fullPath;
            console.log(`Using fullPath from checkbox: ${fullPath}`);
        }
        // Otherwise, use the current directory to construct the path
        else if (!fileName.includes('/')) {
            const currentDir = window.fileManagerState.currentDir || '';
            if (currentDir) {
                fullPath = `${currentDir}/${fileName}`;
                console.log(`Constructed fullPath: ${fullPath}`);
            }
        }
    } else {
        console.log(`Using provided fullPath: ${fullPath}`);
    }
    
    if (isChecked) {
        // Only add if not already in the array
        if (!window.fileManagerState.selectedFiles.includes(fullPath)) {
            console.log(`Adding to selectedFiles: ${fullPath}`);
            window.fileManagerState.selectedFiles.push(fullPath);
        } else {
            console.log(`File already in selectedFiles: ${fullPath}`);
        }
    } else {
        console.log(`Removing from selectedFiles: ${fullPath}`);
        window.fileManagerState.selectedFiles = window.fileManagerState.selectedFiles.filter(file => file !== fullPath);
    }
    
    console.log('Selected Files after update:', window.fileManagerState.selectedFiles);
    console.log('Selected Files count:', window.fileManagerState.selectedFiles.length);
}

// Function to reset bulk actions dropdown
function resBulk() {
    // Reset to the default option
    let bulkActionsDropdown = document.getElementById('bulkActions');
    if (bulkActionsDropdown) {
    bulkActionsDropdown.value = '';
}
}

// Clear clipboard function
function freeclipbroad() {
    try {
        localStorage.removeItem('copiedFiles');
        console.log('Clipboard cleared');
    } catch (error) {
        console.error('Failed to clear clipboard:', error);
    }
}
function handleCreate(data, type, key, isEnc, currentDir, csrf) {
    csrf = getCsrfToken() || csrf; // always use the live cookie token
    if (!['file', 'folder'].includes(type)) {
        triggerAlert("warning", "Invalid type. Only file or folder are allowed");
        return;
    }

 
    const ownerTabId = window.tabManager ? window.tabManager.activeTabId : null;
    sendRequest(data, key, isEnc)

        .then(() => {
            reloadIfOwnerUnchanged(ownerTabId, currentDir, csrf, key, isEnc);
        })
        .catch(error => {
            triggerAlert('warning', error); // Show error message
        });


}


function viewEditFile(filePath, csrf, key, isEnc) {
    progr();

    try {
        const fileName      = filePath.split('/').pop();
        const fileExtension = (fileName.split('.').pop() || '').toLowerCase();

        const imageTypes    = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'];
        const videoTypes    = ['mp4', 'webm', 'ogg', 'avi', 'mov', 'wmv', 'flv', 'mkv'];
        const audioTypes    = ['mp3', 'wav', 'ogg', 'aac', 'flac', 'm4a'];
        const pdfTypes      = ['pdf'];
        const officeTypes   = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];

        // Preview-able types → modal, exit early
        const previewable = [...imageTypes, ...videoTypes, ...audioTypes, ...pdfTypes, ...officeTypes];
        if (previewable.includes(fileExtension) && typeof window.showFilePreviewModal === 'function') {
            window.showFilePreviewModal(filePath, fileName, fileExtension, csrf, key, isEnc);
            dprogr();
            return;
        }

        if (typeof window.addNewTab !== 'function') {
            triggerAlert('warning', 'Editor tab functionality is not available.');
            dprogr();
            return;
        }

        // --- Deduplication guard ---
        // If a tab for this exact file path already exists, switch to it instead
        // of opening a second one.  This prevents the duplicate-tab bug that
        // occurs on page reload when loadFromStorage() already re-created the
        // tab shell and restoreOpenEditorFiles() then calls viewEditFile() again.
        if (window.tabManager) {
            const existing = window.tabManager.tabs.find(
                t => t.type === 'editor' && t.path === filePath
            );
            if (existing) {
                // If the content div already has an editor inside it, just switch.
                const existingContent = document.getElementById(`${existing.id}-content`);
                if (existingContent && existingContent.querySelector('.CodeMirror')) {
                    window.tabManager.activate(existing.id);
                    dprogr();
                    return;
                }
                // Content div exists but editor not yet rendered — fall through
                // to render the editor into the existing tab, then activate it.
            }
        }

        // Reuse existing shell tab (restored from localStorage) or create a new one.
        const existingShell = window.tabManager
            ? window.tabManager.tabs.find(t => t.type === 'editor' && t.path === filePath)
            : null;
        const newTabId = existingShell
            ? existingShell.id
            : window.addNewTab(fileName, 'editor', filePath);

        if (window.saveOpenedFilesState) {
            window.saveOpenedFilesState(filePath, 'add');
        }

        let tabContent = document.getElementById(`${newTabId}-content`);
        if (!tabContent) {
            const tabsContentEl = document.getElementById('tabs-content');
            if (!tabsContentEl) {
                triggerAlert('warning', 'Tabs container not found.');
                dprogr();
                return;
            }
            tabContent = document.createElement('div');
            tabContent.id = `${newTabId}-content`;
            tabContent.className = 'tabs-panel w-full';
            tabsContentEl.appendChild(tabContent);
        }
        tabContent.dataset.filePath = filePath;

        // Editor container
        tabContent.innerHTML = '';
        const editorContainer = document.createElement('div');
        editorContainer.className = 'editor-container';
        editorContainer.style.width = '100%';
        editorContainer.style.height = '90vh';
        editorContainer.style.border = '1px solid #ddd';
        editorContainer.style.position = 'relative';
        tabContent.appendChild(editorContainer);

        // ── PORTED FROM File 2: file-type selector ──
        const typeSelector = document.createElement('div');
        typeSelector.className = 'file-type-selector fixed top-4 right-4 z-50';
        typeSelector.innerHTML = `
            <select id="file-type-select-${newTabId}" class="bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded px-3 py-2 text-sm">
                <option value="">Auto-detect</option>
                <option value="javascript">JavaScript</option>
                <option value="php">PHP</option>
                <option value="htmlmixed">HTML</option>
                <option value="css">CSS</option>
                <option value="application/json">JSON</option>
                <option value="xml">XML</option>
                <option value="markdown">Markdown</option>
                <option value="python">Python</option>
                <option value="text/x-java">Java</option>
                <option value="text/x-csrc">C</option>
                <option value="text/x-c++src">C++</option>
                <option value="sql">SQL</option>
                <option value="shell">Shell/Bash</option>
                <option value="yaml">YAML</option>
                <option value="text">Plain Text</option>
            </select>
        `;
        tabContent.appendChild(typeSelector);

        // Activate the tab (File 1's reliable mechanism)
        if (typeof window.switchToTab === 'function') {
            window.switchToTab(newTabId);
        }
        document.querySelectorAll('.tabs-panel').forEach(p => p.classList.add('hidden'));
        tabContent.classList.remove('hidden');

        // ── CLEAN request (removed junk Connection header) ──
        // Ignore responses for files that were superseded while loading.
        const requestToken = (window.__editorRequestToken || 0) + 1;
        window.__editorRequestToken = requestToken;
        sendRequest({ csrf, action: 'view_content', file: filePath }, key, isEnc)
            .then(response => {
                if (requestToken !== window.__editorRequestToken) { dprogr(); return; }
                let content = '';
                if (typeof response === 'string') {
                    content = response;
                } else if (response && (response.content !== undefined || response.data !== undefined)) {
                    content = response.content ?? response.data;
                }

                if (typeof window.CodeMirror === 'undefined') {
                    // File content is untrusted: insert as text, never HTML.
                    const plain = document.createElement('pre');
                    plain.style.cssText = 'white-space: pre-wrap; padding: 1rem;';
                    plain.textContent = content;
                    editorContainer.replaceChildren(plain);
                    triggerAlert('warning', 'CodeMirror editor not found. Displaying content in plain text mode.');
                    dprogr();
                    return;
                }

                // ── PORTED FROM File 2: prefer server-supplied file_type ──
                const language = (response && response.file_type) || getLanguageFromFileName(filePath);

                const editor = CodeMirror(editorContainer, {
                    value: content,
                    mode: language,
                    theme: document.documentElement.classList.contains('dark') ? 'dracula' : 'eclipse',
                    lineNumbers: true,
                    lineWrapping: true,
                    matchBrackets: true,
                    autoCloseBrackets: true,
                    styleActiveLine: true
                });
                window.editor = editor;
                editor.setSize('100%', '100%');

                // Sync selector to detected language + wire change handler
                const typeSelect = document.getElementById(`file-type-select-${newTabId}`);
                if (typeSelect) {
                    const matching = Array.from(typeSelect.options).find(o => o.value === language);
                    if (matching) typeSelect.value = language;

                    typeSelect.addEventListener('change', () => {
                        const newMode = typeSelect.value || getLanguageFromFileName(filePath);
                        editor.setOption('mode', newMode);
                        sendRequest({
                            csrf,
                            action: 'view_content',
                            file: filePath,
                            file_type: newMode
                        }, key, isEnc);
                        setTimeout(() => editor.refresh(), 50);
                    });
                }

                // Save button
                let saveBtn = tabContent.querySelector('.save-file-btn');
                if (!saveBtn) {
                    saveBtn = document.createElement('button');
                    saveBtn.className = 'save-file-btn fixed bottom-4 right-4 bg-blue-500 hover:bg-blue-600 text-white py-2 px-4 rounded shadow-lg z-50';
                    saveBtn.innerHTML = '<i class="fas fa-save mr-2"></i> Save';
                    saveBtn.addEventListener('click', () => {
                        saveFileContent(filePath, editor.getValue(), csrf, key, isEnc);
                    });
                    tabContent.appendChild(saveBtn);
                }

                setTimeout(() => { editor.refresh(); editor.focus(); }, 100);
                dprogr();

                // If we reused an existing shell tab (page-reload restore), activate it now.
                if (existingShell && window.tabManager) {
                    window.tabManager.activate(newTabId);
                }
            })
            .catch(error => {
                if (requestToken !== window.__editorRequestToken) return;
                console.error('Error loading file content:', error);

                // File 1's better error handling
                let errorMessage = 'Failed to load file content';
                if (error && typeof error === 'object') {
                    if (error.error)        errorMessage = `Failed to load file content: ${error.error}`;
                    else if (error.message) errorMessage = `Failed to load file content: ${error.message}`;
                    else if (error.status)  errorMessage = `Failed to load file content: Error - ${error.status}`;
                } else if (typeof error === 'string') {
                    try {
                        const p = JSON.parse(error);
                        if (p.error) errorMessage = `Failed to load file content: ${p.error}`;
                    } catch (_) {
                        errorMessage = `Failed to load file content: ${error}`;
                    }
                }

                triggerAlert('warning', errorMessage);
                editorContainer.innerHTML = `
                    <div class="p-4 bg-red-50 dark:bg-red-900 text-red-700 dark:text-red-200 rounded-md m-4">
                        <h3 class="font-bold mb-2">Error Loading File</h3>
                        <p class="mb-2">${escapeHtml(errorMessage)}</p>
                        <div class="text-sm mt-4">
                            <p><strong>Possible Solutions:</strong></p>
                            <ul class="list-disc pl-5 mt-2">
                                <li>Check file permissions (should be at least 644 or rw-r--r--)</li>
                                <li>Ensure the web server user has read access to the file</li>
                                <li>Try running: <code>chmod 644 "${escapeHtml(filePath)}"</code> on the server</li>
                            </ul>
                        </div>
                    </div>
                `;
                dprogr();
            });
    } catch (e) {
        console.error('Unexpected error in viewEditFile:', e);
        triggerAlert('warning', 'An unexpected error occurred while opening the file.');
        dprogr();
    }
}

function showFilePreviewModal(filePath, fileName, fileExtension, csrf, key, isEnc) {
    // Remove existing modal if any
    const existingModal = document.getElementById('file-preview-modal');
    if (existingModal) {
        existingModal.remove();
    }
    
    // Create modal container
    const modal = document.createElement('div');
    modal.id = 'file-preview-modal';
    modal.className = 'fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50';
    modal.style.zIndex = '9999';
    
    // Create modal content
    const modalContent = document.createElement('div');
    modalContent.className = 'bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-4xl max-h-[90vh] w-full m-4 flex flex-col';
    
    // Create modal header
    const modalHeader = document.createElement('div');
    modalHeader.className = 'flex items-center justify-between p-4 border-b dark:border-gray-700';
    modalHeader.innerHTML = `
        <h3 class="text-lg font-semibold text-gray-900 dark:text-white truncate">${escapeHtml(fileName)}</h3>
        <div class="flex items-center space-x-2">
            <a href="#" data-download-path="${escapeHtml(filePath)}" class="text-blue-500 hover:text-blue-600 dark:text-blue-400" title="Download">
                <i class="fas fa-download"></i>
            </a>
            
            <button id="close-preview-modal" class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                <i class="fas fa-times text-xl"></i>
            </button>
        </div>
    `;
    
    // Create modal body
    const modalBody = document.createElement('div');
    modalBody.className = 'flex-1 p-4 overflow-auto flex items-center justify-center';
    modalBody.innerHTML = '<div class="flex items-center justify-center"><i class="fas fa-spinner fa-spin text-2xl text-gray-500"></i><span class="ml-2 text-gray-500">Loading...</span></div>';
    
    // Assemble modal
    modalContent.appendChild(modalHeader);
    modalContent.appendChild(modalBody);
    modal.appendChild(modalContent);
    document.body.appendChild(modal);
    
    // A single close path removes the modal AND its document-level Escape
    // handler; closing via the button/outside click previously leaked it.
    let escapeHandler = null;
    let modalClosed = false;
    const previewBlobUrls = [];
    const closeModal = () => {
        if (modalClosed) return;
        modalClosed = true;
        if (escapeHandler) document.removeEventListener('keydown', escapeHandler);
        // Revoking on close covers responses that arrive after the modal is gone.
        previewBlobUrls.forEach(url => URL.revokeObjectURL(url));
        modal.remove();
    };

    // Add event listeners
    document.getElementById('close-preview-modal').addEventListener('click', closeModal);

    // Delegated download: path lives in a data attribute, never inline JS.
    modal.addEventListener('click', (e) => {
        const link = e.target.closest('[data-download-path]');
        if (!link) return;
        e.preventDefault();
        dwn(link.dataset.downloadPath, csrf, key, isEnc);
    });

    // Close modal when clicking outside
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });
    
    // Close modal with Escape key
    escapeHandler = (e) => {
        if (e.key === 'Escape') closeModal();
    };
    document.addEventListener('keydown', escapeHandler);

    // Fetch file content from server
    sendRequest({ csrf, action: 'view_content', file: filePath }, key, isEnc)
        .then(response => {
        if (modalClosed) return;
            let content;
            let mimeType;
            
            if (response.is_binary) {
                content = atob(response.content); // Decode base64
                mimeType = response.mime_type;
            } else {
                content = response.content;
                mimeType = response.mime_type;
            }

            const imageTypes = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'];
            const videoTypes = ['mp4', 'webm', 'ogg', 'avi', 'mov', 'wmv', 'flv', 'mkv'];
            const audioTypes = ['mp3', 'wav', 'ogg', 'aac', 'flac', 'm4a'];
            const officeTypes = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];

            // Convert base64 to binary array
            if (response.is_binary) {
                const binaryLen = content.length;
                const bytes = new Uint8Array(binaryLen);
                for (let i = 0; i < binaryLen; i++) {
                    bytes[i] = content.charCodeAt(i);
                }
                content = bytes;
            }

            if (imageTypes.includes(fileExtension)) {
                // For images, create blob URL
                const blob = new Blob([content], { type: mimeType });
                const blobUrl = URL.createObjectURL(blob); previewBlobUrls.push(blobUrl);
                
                const img = document.createElement('img');
                img.className = 'max-w-full max-h-full object-contain';
                img.style.maxHeight = '70vh';
                img.src = blobUrl;
                img.alt = fileName;
                
                modalBody.innerHTML = '';
                modalBody.appendChild(img);
                
                // Clean up blob URL when image loads or errors
                img.onload = () => URL.revokeObjectURL(blobUrl);
                img.onerror = () => {
                    URL.revokeObjectURL(blobUrl);
                    modalBody.innerHTML = `
                        <div class="text-center text-red-500">
                            <i class="fas fa-exclamation-triangle text-4xl mb-4"></i>
                            <p>Failed to load image</p>
                            <p class="text-sm text-gray-500 mt-2">${escapeHtml(fileName)}</p>
                        </div>
                    `;
                };
            } else if (videoTypes.includes(fileExtension)) {
                // For videos, create blob URL
                const blob = new Blob([content], { type: mimeType });
                const blobUrl = URL.createObjectURL(blob); previewBlobUrls.push(blobUrl);
                
                const video = document.createElement('video');
                video.className = 'max-w-full max-h-full';
                video.style.maxHeight = '70vh';
                video.controls = true;
                video.preload = 'metadata';
                video.src = blobUrl;
                
                modalBody.innerHTML = '';
                modalBody.appendChild(video);
                
                // Clean up blob URL when video is removed
                video.onloadedmetadata = () => URL.revokeObjectURL(blobUrl);
                video.onerror = () => {
                    URL.revokeObjectURL(blobUrl);
                    modalBody.innerHTML = `
                        <div class="text-center text-red-500">
                            <i class="fas fa-exclamation-triangle text-4xl mb-4"></i>
                            <p>Failed to load video</p>
                            <p class="text-sm text-gray-500 mt-2">${escapeHtml(fileName)}</p>
                        </div>
                    `;
                };
            } else if (audioTypes.includes(fileExtension)) {
                // For audio, create blob URL
                const blob = new Blob([content], { type: mimeType });
                const blobUrl = URL.createObjectURL(blob); previewBlobUrls.push(blobUrl);
                
                const audioContainer = document.createElement('div');
                audioContainer.className = 'flex flex-col items-center space-y-4 p-8';
                
                const audio = document.createElement('audio');
                audio.className = 'w-full max-w-md';
                audio.controls = true;
                audio.preload = 'metadata';
                audio.src = blobUrl;
                
                audioContainer.innerHTML = `
                    <i class="fas fa-music text-6xl text-gray-400 mb-4"></i>
                    <p class="text-gray-600 dark:text-gray-400 text-center">${escapeHtml(fileName)}</p>
                `;
                audioContainer.appendChild(audio);
                
                modalBody.innerHTML = '';
                modalBody.appendChild(audioContainer);
                
                // Clean up blob URL when audio is removed
                audio.onloadedmetadata = () => URL.revokeObjectURL(blobUrl);
                audio.onerror = () => {
                    URL.revokeObjectURL(blobUrl);
                    modalBody.innerHTML = `
                        <div class="text-center text-red-500">
                            <i class="fas fa-exclamation-triangle text-4xl mb-4"></i>
                            <p>Failed to load audio</p>
                            <p class="text-sm text-gray-500 mt-2">${escapeHtml(fileName)}</p>
                        </div>
                    `;
                };
            } else if (fileExtension === 'pdf') {
                // For PDFs, create blob URL
                const blob = new Blob([content], { type: 'application/pdf' });
                const blobUrl = URL.createObjectURL(blob); previewBlobUrls.push(blobUrl);
                
                const iframe = document.createElement('iframe');
                iframe.src = blobUrl;
                iframe.className = 'w-full border-0 rounded';
                iframe.style.height = '70vh';
                
                modalBody.innerHTML = '';
                modalBody.appendChild(iframe);
                
                // Clean up blob URL when iframe loads or errors
                iframe.onload = () => URL.revokeObjectURL(blobUrl);
                iframe.onerror = () => {
                    URL.revokeObjectURL(blobUrl);
                    modalBody.innerHTML = `
                        <div class="text-center text-red-500">
                            <i class="fas fa-exclamation-triangle text-4xl mb-4"></i>
                            <p>Failed to load PDF</p>
                            <p class="text-sm text-gray-500 mt-2">
                                <a href="#" data-download-path="${escapeHtml(filePath)}" class="text-blue-500 underline hover:text-blue-600">
                                    Download to view
                                </a>
                            </p>
                        </div>
                    `;
                };
            } else if (officeTypes.includes(fileExtension)) {
                // For Office docs, use Microsoft's viewer
                const blob = new Blob([content], { type: mimeType });
                const blobUrl = URL.createObjectURL(blob); previewBlobUrls.push(blobUrl);
                const encodedUrl = encodeURIComponent(window.location.origin + blobUrl);
                const officeViewerUrl = `https://view.officeapps.live.com/op/embed.aspx?src=${encodedUrl}`;
                
                const iframe = document.createElement('iframe');
                iframe.src = officeViewerUrl;
                iframe.className = 'w-full border-0 rounded';
                iframe.style.height = '70vh';
                
                modalBody.innerHTML = '';
                modalBody.appendChild(iframe);
                
                // Clean up blob URL when iframe loads or errors
                iframe.onload = () => URL.revokeObjectURL(blobUrl);
                iframe.onerror = () => {
                    URL.revokeObjectURL(blobUrl);
                    modalBody.innerHTML = `
                        <div class="text-center text-red-500">
                            <i class="fas fa-exclamation-triangle text-4xl mb-4"></i>
                            <p>Failed to preview document</p>
                            <p class="text-sm text-gray-500 mt-2">
                                <a href="#" data-download-path="${escapeHtml(filePath)}" class="text-blue-500 underline hover:text-blue-600">
                                    Download to view
                                </a>
                            </p>
                        </div>
                    `;
                };
            }
        })
        .catch(error => {
            console.error('Error loading file:', error);
            modalBody.innerHTML = `
                <div class="text-center text-red-500">
                    <i class="fas fa-exclamation-triangle text-4xl mb-4"></i>
                    <p>Failed to load file</p>
                    <p class="text-sm text-gray-500 mt-2">${escapeHtml(error.message || 'Unknown error')}</p>
                </div>
            `;
        });
}

// Helper function to get the proper file URL
function getFileUrl(filePath) {
    // If the filePath is already a complete URL, use it as is
    if (filePath.startsWith('http://') || filePath.startsWith('https://') || filePath.startsWith('/')) {
        return filePath;
    }
    
    // Otherwise, construct the URL based on your server setup
    // Adjust this based on how your server serves static files
    return `/${filePath}`;
}

// Helper function for PDF.js (optional, implement if you have PDF.js)
function loadPDFWithPDFJS(filePath, container) {
    // This is a placeholder for PDF.js implementation
    // You would need to implement this based on your PDF.js setup
    console.log('PDF.js loading not implemented, falling back to iframe');
    
    const iframe = document.createElement('iframe');
    iframe.src = `${filePath}?t=${Date.now()}`;
    iframe.className = 'w-full h-full border-0';
    iframe.style.minHeight = '60vh';
    
    container.innerHTML = '';
    container.appendChild(iframe);
}
 
function saveFileContent(filePath, content, csrf, key, isEnc) {
    if (!filePath) {
        triggerAlert('warning', 'No file path specified.');
        return;
    }
    if (content === undefined || content === null) {
        triggerAlert('warning', 'File content is empty.');
        return;
    }
    progr();

    // Extract file_type from the editor tab's type selector if present
    const tabContent = Array.from(document.querySelectorAll('[data-file-path]'))
        .find(el => el.dataset.filePath === filePath);
    let fileType = '';
    if (tabContent) {
        const tabId = tabContent.id.replace('-content', '');
        const typeSelect = document.getElementById(`file-type-select-${tabId}`);
        if (typeSelect) fileType = typeSelect.value;
    }

    sendRequest({
        csrf,
        action: 'save_content',
        file: filePath,
        content: content,
        file_type: fileType
    }, key, isEnc)
        .then(() => {
            triggerAlert('success', 'File saved successfully');
            dprogr();
        })
        .catch(error => {
            triggerAlert('danger', 'Failed to save file: ' + error);
            dprogr();
        });
}

/**
 * Context Menu for File Manager
 * This module provides a right-click context menu for file and folder operations
 */

// Store the current context menu target for callback operations
let contextMenuTarget = null;
let currentContextMenuType = null; // 'file', 'folder', 'multiple', or 'background'

/**
 * Initialize the context menu functionality
 * @param {Object} options Configuration options and callbacks
 */
function initContextMenu(options = {}) {
    // Listeners are attached to persistent elements; bind them only once.
    if (window.__contextMenuInitialized) return;
    window.__contextMenuInitialized = true;

    // Create the context menu element if it doesn't exist
    if (!document.getElementById('context-menu')) {
        createContextMenuElement();
    }

    const contextMenu = document.getElementById('context-menu');
    
    // Add the context menu event listeners
    // Only apply context menu to the file manager area
    document.getElementById('file').addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('click', hideContextMenu);
    window.addEventListener('blur', hideContextMenu);
    window.addEventListener('resize', hideContextMenu);
    
    // Listen for scroll events on any scrollable container
    document.addEventListener('scroll', hideContextMenu, true);
    // Also specifically target the file manager container
    const fileContainer = document.getElementById('file');
    if (fileContainer) {
        fileContainer.addEventListener('scroll', hideContextMenu, true);
    }

    // Add click handlers for all menu items
    addMenuItemEventListeners();
    
 }

/**
 * Create the context menu DOM element
 */
function createContextMenuElement() {
    const contextMenu = document.createElement('div');
    contextMenu.id = 'context-menu';
    contextMenu.className = 'hidden fixed z-50 min-w-[200px] bg-white dark:bg-gray-800 shadow-lg rounded-md py-2 border border-gray-200 dark:border-gray-700';
    
    // Set the HTML content for the context menu
    contextMenu.innerHTML = `
        <div class="context-menu-group file-operations hidden">
            <button class="context-menu-item" data-action="rename">
                <i class="fas fa-signature mr-2"></i>Rename
            </button>
            <button class="context-menu-item" data-action="download">
                <i class="fas fa-download mr-2"></i>Download
            </button>
            <button class="context-menu-item" data-action="telegram-backup">
                <i class="fab fa-telegram mr-2 text-sky-500"></i>Backup to Telegram
            </button>
        </div>
        <div class="context-menu-group folder-operations hidden">
            <button class="context-menu-item" data-action="open-folder">
                <i class="fas fa-folder-open mr-2"></i>Open
            </button>
            <button class="context-menu-item" data-action="open-folder-new-tab">
                <i class="fas fa-external-link-alt mr-2"></i>Open in New Tab
            </button>
            <button class="context-menu-item" data-action="rename-folder">
                <i class="fas fa-signature mr-2"></i>Rename
            </button>
            <button class="context-menu-item" data-action="telegram-backup">
                <i class="fab fa-telegram mr-2 text-sky-500"></i>Backup to Telegram
            </button>
        </div>
        <div class="context-menu-group clipboard-operations">
            <button class="context-menu-item" data-action="copy">
                <i class="fas fa-copy mr-2"></i>Copy
            </button>
            <button class="context-menu-item" data-action="cut">
                <i class="fas fa-cut mr-2"></i>Cut
            </button>
            <button class="context-menu-item paste-option hidden" data-action="paste">
                <i class="fas fa-paste mr-2"></i>Paste
            </button>
        </div>
        <div class="context-menu-divider border-t border-gray-200 dark:border-gray-700 my-1"></div>
        <div class="context-menu-group danger-operations">
            <button class="context-menu-item text-red-600 dark:text-red-400" data-action="delete">
                <i class="fas fa-trash-alt mr-2"></i>Delete
            </button>
        </div>
        <div class="context-menu-group bg-operations hidden">
            <div class="context-menu-divider border-t border-gray-200 dark:border-gray-700 my-1"></div>
            <button class="context-menu-item" data-action="new-file">
                <i class="fas fa-file-circle-plus mr-2"></i>New File
            </button>
            <button class="context-menu-item" data-action="new-folder">
                <i class="fas fa-folder-plus mr-2"></i>New Folder
            </button>
            <button class="context-menu-item" data-action="refresh">
                <i class="fas fa-sync-alt mr-2"></i>Refresh
            </button>
        </div>
    `;
    
    // Add styles for context menu items
    const style = document.createElement('style');
    style.textContent = `
        .context-menu-item {
            display: flex;
            align-items: center;
            width: 100%;
            text-align: left;
            padding: 0.5rem 1rem;
            font-size: 0.875rem;
            white-space: nowrap;
            color: #374151; /* gray-700 */
            transition: background-color 0.15s ease;
        }
        .dark .context-menu-item {
            color: #e5e7eb; /* gray-200 */
        }
        .context-menu-item:hover {
            background-color: rgba(59, 130, 246, 0.1);
        }
        .dark .context-menu-item:hover {
            background-color: rgba(96, 165, 250, 0.1);
        }
        .context-menu-item:focus {
            outline: none;
            background-color: rgba(59, 130, 246, 0.15);
        }
        .dark .context-menu-item:focus {
            background-color: rgba(96, 165, 250, 0.15);
        }
        .context-menu-item i {
            color: #4b5563; /* gray-600 */
        }
        .dark .context-menu-item i {
            color: #d1d5db; /* gray-300 */
        }
        .context-menu-item.text-red-600 i {
            color: #dc2626; /* red-600 */
        }
        .dark .context-menu-item.text-red-400 i {
            color: #f87171; /* red-400 */
        }
        @keyframes contextMenuFadeIn {
            from { opacity: 0; transform: scale(0.95); }
            to { opacity: 1; transform: scale(1); }
        }
        #context-menu {
            transform-origin: top left;
            animation: contextMenuFadeIn 0.1s ease-out forwards;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
        }
        .dark #context-menu {
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3), 0 2px 4px -1px rgba(0, 0, 0, 0.18);
        }
    `;
    
    document.head.appendChild(style);
    document.body.appendChild(contextMenu);
}

/**
 * Handle right-click events to show the context menu
 * @param {Event} e - The contextmenu event
 */
function handleContextMenu(e) {
    // Prevent the default context menu
    e.preventDefault();
    
    const contextMenu = document.getElementById('context-menu');
    if (!contextMenu) return;
    
    // Reset any existing context menu state
    contextMenu.classList.add('hidden');
    
    // Hide all context menu groups by default
    hideAllMenuGroups();
    
    // Update contextMenuTarget and determine the type of element right-clicked
    setContextMenuTarget(e);
    
    // Show only the relevant menu groups based on the context
    updateMenuVisibility();
    
    // Check if clipboard has items for paste option
    updatePasteOption();
    
    // Position the menu at the cursor - use clientX and clientY since we're using fixed positioning
    positionContextMenu(e.clientX, e.clientY);
    
    // Show the menu with a fade-in effect after a small delay to ensure proper rendering
    setTimeout(() => {
        contextMenu.classList.remove('hidden');
    }, 10);
}

/**
 * Set the context menu target and determine its type
 * @param {Event} e - The contextmenu event
 */
function setContextMenuTarget(e) {
    // Check if we right-clicked on a file/folder item or checkbox
    let target = e.target;
    
    // Handle right-clicks on various elements within a file/folder row
    if (target.closest('tr')) {
        const row = target.closest('tr');
        // Get the file/folder element in this row
        const checkbox = row.querySelector('.file-checkbox');
        
        // If we have a checkbox with data-file attribute
        if (checkbox && checkbox.dataset.file) {
            contextMenuTarget = checkbox.dataset.file;
            
            // Check if this is a directory or file
            const isDir = row.querySelector('.directory-link') !== null;
            currentContextMenuType = isDir ? 'folder' : 'file';
            
            // If there are multiple files selected, change the type to 'multiple'
            if (document.querySelectorAll('.file-checkbox:checked').length > 1 && checkbox.checked) {
                currentContextMenuType = 'multiple';
            }
            
            return;
        }
    }
    
    // Default to background click (empty space in the file area)
    contextMenuTarget = document.getElementById('fileList');
    currentContextMenuType = 'background';
}

/**
 * Show only the menu groups relevant to the current context
 */
function updateMenuVisibility() {
    const contextMenu = document.getElementById('context-menu');
    if (!contextMenu) return;
    
    // Hide all groups first
    hideAllMenuGroups();
    
    // Show relevant groups based on context
    if (currentContextMenuType === 'file') {
        contextMenu.querySelector('.file-operations').classList.remove('hidden');
        contextMenu.querySelector('.clipboard-operations').classList.remove('hidden');
    } 
    else if (currentContextMenuType === 'folder') {
        contextMenu.querySelector('.folder-operations').classList.remove('hidden');
        contextMenu.querySelector('.clipboard-operations').classList.remove('hidden');
    }
    else if (currentContextMenuType === 'multiple') {
        contextMenu.querySelector('.clipboard-operations').classList.remove('hidden');
    }
    else if (currentContextMenuType === 'background') {
        contextMenu.querySelector('.bg-operations').classList.remove('hidden');
        contextMenu.querySelector('.paste-option').classList.remove('hidden');
    }
}

/**
 * Hide all menu groups
 */
function hideAllMenuGroups() {
    const contextMenu = document.getElementById('context-menu');
    if (!contextMenu) return;
    
    const groups = contextMenu.querySelectorAll('.context-menu-group');
    groups.forEach(group => group.classList.add('hidden'));
}

/**
 * Check if clipboard has items and update paste option visibility
 */
function updatePasteOption() {
    const pasteOption = document.querySelector('.paste-option');
    if (!pasteOption) return;
    
    // Check if there are items in clipboard (localStorage)
    const hasClipboardItems = localStorage.getItem('copiedFiles') !== null;
    
    if (hasClipboardItems) {
        pasteOption.classList.remove('hidden');
    } else {
        pasteOption.classList.add('hidden');
    }
}

/**
 * Position the context menu at the cursor
 * @param {number} x - The x coordinate
 * @param {number} y - The y coordinate
 */
function positionContextMenu(x, y) {
    const contextMenu = document.getElementById('context-menu');
    if (!contextMenu) return;
    
    // Get viewport dimensions
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    
    // Get scroll position
    const scrollX = window.pageXOffset || document.documentElement.scrollLeft;
    const scrollY = window.pageYOffset || document.documentElement.scrollTop;
    
    // Get menu dimensions
    contextMenu.style.visibility = 'hidden';
    contextMenu.classList.remove('hidden');
    const menuWidth = contextMenu.offsetWidth;
    const menuHeight = contextMenu.offsetHeight;
    
    // Calculate position to ensure menu stays within viewport
    let menuX = x;
    let menuY = y;
    
    // Adjust if menu would go off right edge
    if (x + menuWidth > viewportWidth) {
        menuX = viewportWidth - menuWidth - 5;
    }
    
    // Adjust if menu would go off bottom edge
    if (y + menuHeight > viewportHeight) {
        menuY = viewportHeight - menuHeight - 5;
    }
    
    // Position the menu - account for scroll position
    contextMenu.style.left = `${menuX}px`;
    contextMenu.style.top = `${menuY}px`;
    contextMenu.style.position = 'fixed'; // Use fixed positioning to work with scroll
    contextMenu.style.visibility = 'visible';
}

/**
 * Hide the context menu
 */
function hideContextMenu() {
    const contextMenu = document.getElementById('context-menu');
    if (contextMenu) {
        contextMenu.classList.add('hidden');
    }
    contextMenuTarget = null;
}

/**
 * Add event listeners to menu items
 */
function addMenuItemEventListeners() {
    const contextMenu = document.getElementById('context-menu');
    if (!contextMenu) return;
    
    const menuItems = contextMenu.querySelectorAll('.context-menu-item');
    
    menuItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.stopPropagation();
            const action = item.dataset.action;
            handleMenuAction(action);
            hideContextMenu();
        });
    });
}

/**
 * Handle menu item actions
 * @param {string} action - The action to perform
 */
function handleMenuAction(action) {
    // Get current directory, CSRF token, and encryption key from global state
    const currentDir = window.fileManagerState?.currentDir || phpVars?.currentDir;
    const csrf = getCsrfToken();
    const key = phpVars?.encryptionKey ? CryptoJS.enc.Utf8.parse(phpVars.encryptionKey) : null;
    const isEnc = phpVars?.isEnc;
    
    // Utility function to join paths without double slashes
    const joinPaths = (base, path) => {
        if (base.endsWith('/')) {
            return base + path;
        } else {
            return base + '/' + path;
        }
    };
    
    // Handle actions based on type
    switch (action) {
        case 'open-folder':
            if (contextMenuTarget) {
                // Navigate to the folder
                const newDir = joinPaths(currentDir, contextMenuTarget);
                // Update the closure-local currentDir via the exposed setter, not window.currentDir
                if (typeof window.setCurrentDir === 'function') {
                    window.setCurrentDir(newDir);
                } else if (typeof window.updateActiveTabPath === 'function') {
                    window.updateActiveTabPath(newDir);
                }
                
                // Get current items per page setting
                let itemLimitElement = document.getElementById('itemLimit');
                let itemsPerPage = itemLimitElement ? itemLimitElement.value : '50';
                
                loadDirectory(newDir, 1, csrf, key, isEnc, itemsPerPage);
                // Use the global function from main.js
                window.updateActiveTabPath(newDir);
            }
            break;
            
        case 'open-folder-new-tab':
            if (contextMenuTarget) {
                // Navigate to folder in new tab
                const newDir = joinPaths(currentDir, contextMenuTarget);
                // Call the addNewTab function from main.js and then load the directory
                if (typeof window.addNewTab === 'function') {
                    const newTabId = window.addNewTab(contextMenuTarget);
                    // Load the directory in the new tab
                    loadDirectory(newDir, 1, csrf, key, isEnc);
                    // Set the path for the new tab
                    window.updateActiveTabPath(newDir);
                } else {
                    // Fallback if addNewTab function is not available
                    console.warn('addNewTab function not found, using current tab');
                    if (typeof window.setCurrentDir === 'function') {
                        // setCurrentDir syncs closure + updir + breadcrumbs — no extra call needed
                        window.setCurrentDir(newDir);
                    } else if (typeof window.updateCurrentPath === 'function') {
                        window.updateCurrentPath();
                    }
                    loadDirectory(newDir, 1, csrf, key, isEnc);
                    window.updateActiveTabPath(newDir);
                }
            }
            break;
            
        case 'rename':
        case 'rename-folder':
            if (contextMenuTarget) {
                renameFile(contextMenuTarget, csrf, currentDir, key, isEnc);
            }
            break;
            
        case 'download':
            if (contextMenuTarget) {
                dwn(joinPaths(currentDir, contextMenuTarget), csrf, key, isEnc);
            }
            break;
            
        case 'copy':
            if (currentContextMenuType === 'multiple') {
                // Get all selected files with full paths
                const selectedFiles = Array.from(document.querySelectorAll('.file-checkbox:checked'))
                    .map(checkbox => {
                        const fileName = checkbox.dataset.file;
                        return joinPaths(currentDir, fileName);
                    });
                saveToLocalStorage(selectedFiles);
            } else if (contextMenuTarget) {
                saveToLocalStorage([joinPaths(currentDir, contextMenuTarget)]);
            }
            triggerAlert('success', 'Item(s) copied to clipboard');
            break;
            
        case 'cut':
            // Similar to copy, but mark for moving instead of copying
            if (currentContextMenuType === 'multiple') {
                const selectedFiles = Array.from(document.querySelectorAll('.file-checkbox:checked'))
                    .map(checkbox => {
                        const fileName = checkbox.dataset.file;
                        return joinPaths(currentDir, fileName);
                    });
                saveToLocalStorage(selectedFiles);
                // Store that this is a cut operation
                localStorage.setItem('clipboard-action', 'cut');
            } else if (contextMenuTarget) {
                saveToLocalStorage([joinPaths(currentDir, contextMenuTarget)]);
                localStorage.setItem('clipboard-action', 'cut');
            }
            triggerAlert('info', 'Item(s) ready to move');
            break;
            
        case 'paste':
            // Get files from clipboard
            const files = getFromLocalStorage();
            if (files && files.length > 0) {
                console.log('Attempting to paste files:', files);
                console.log('Current directory:', currentDir);
                
                // Show a loading indicator
                triggerAlert('info', `Pasting ${files.length} item(s)...`);
                
                performBulkAction('paste', files, currentDir, csrf, key, isEnc);
                
                // Clear clipboard after paste
                freeclipbroad();
                localStorage.removeItem('clipboard-action');
            } else {
                triggerAlert('warning', 'No items in clipboard');
            }
            break;
            
        case 'delete':
            if (currentContextMenuType === 'multiple') {
                // Delete all selected files
                const selectedFiles = Array.from(document.querySelectorAll('.file-checkbox:checked'))
                    .map(checkbox => checkbox.dataset.file);
                    
                showConfirmation(
                    'Delete Files',
                    `Are you sure you want to delete ${selectedFiles.length} file(s)?`,
                    'Delete',
                    () => {
                        performBulkAction('delete', selectedFiles, currentDir, csrf, key, isEnc);
                    }
                );
            } else if (contextMenuTarget) {
                deleteFile(contextMenuTarget, csrf, currentDir, key, isEnc);
            }
            break;
            
       
        case 'telegram-backup':
            if (contextMenuTarget && typeof window.performBulkAction === 'function') {
                const targetPath = typeof contextMenuTarget === 'string'
                    ? joinPaths(currentDir, contextMenuTarget)
                    : contextMenuTarget;
                window.performBulkAction('telegram_backup', [targetPath], currentDir, csrf, key, isEnc);
            }
            break;

        case 'refresh':
            loadDirectory(currentDir, 1, csrf, key, isEnc);
            break;
    }
}

// Export the initialization function
window.initContextMenu = initContextMenu;

/**
 * Get the language for code editor based on file extension
 * @param {string} fileName - The name of the file
 * @returns {string} - The language mode for the editor
 */
function getLanguageFromFileName(fileName) {
    if (!fileName) return 'plaintext';
    const extension = fileName.split('.').pop().toLowerCase();
    const modeMap = {
        // Web
        'js':  'javascript', 'mjs': 'javascript', 'cjs': 'javascript',
        'jsx': 'javascript',
        'ts':  'text/typescript', 'tsx': 'text/typescript',
        'html': 'htmlmixed', 'htm': 'htmlmixed',
        'css': 'css', 'scss': 'css', 'less': 'css',
        'json': 'application/json',
        'xml': 'xml', 'svg': 'xml',
        // Server
        'php':  'php',
        'py':   'python',
        'rb':   'ruby',
        'java': 'text/x-java',
        'c':    'text/x-csrc',
        'cpp':  'text/x-c++src', 'cc': 'text/x-c++src',
        'h':    'text/x-c++src', 'hpp': 'text/x-c++src',
        'cs':   'text/x-csharp',
        'go':   'text/x-go',
        'rs':   'text/x-rustsrc',
        // Shell and config
        'sh': 'shell', 'bash': 'shell', 'zsh': 'shell', 'fish': 'shell',
        'conf': 'shell', 'ini': 'shell',
        'yaml': 'yaml', 'yml': 'yaml',
        // Data and docs
        'md': 'markdown', 'markdown': 'markdown',
        'sql': 'sql',
        'txt': 'plaintext', 'log': 'plaintext'
    };
    return modeMap[extension] || 'plaintext';
}

/**
 * Format file permissions with colored characters
 * @param {string} permsString - The permissions string in rwx format
 * @returns {string} - HTML with colored permission characters
 */
function formatPermissions(permsString, isWritable = null, isReadable = true) {
    if (!permsString || typeof permsString !== 'string' || permsString.length !== 9) {
        return '<span class="text-blue-600 dark:text-blue-400">invalid</span>';
    }

    // Determine the overall permission color based on actual file access
    let permColor;
    if (isWritable !== null) {
        // If writability is explicitly provided
        if (isWritable) {
            // Has write permission - green
            permColor = 'text-green-600 dark:text-green-400';
        } else if (isReadable) {
            // Read-only - yellow
            permColor = 'text-yellow-600 dark:text-yellow-400';
        } else {
            // No access - blue
            permColor = 'text-blue-600 dark:text-blue-400';
        }
    } else {
        // Fall back to string-based detection if no explicit writability provided
        if (permsString.includes('w')) {
            permColor = 'text-green-600 dark:text-green-400';
        } else if (permsString.includes('r')) {
            permColor = 'text-yellow-600 dark:text-yellow-400';
        } else {
            permColor = 'text-blue-600 dark:text-blue-400';
        }
    }
    
    // Format the permission string with spaces between groups
    let formatted = '';
    for (let i = 0; i < permsString.length; i++) {
        formatted += permsString[i];
        // Add space between groups (user/group/world)
        if (i === 2 || i === 5) {
            formatted += ' ';
        }
    }
    
    // Return the entire string in a single color
    return `<span class="${permColor} font-mono">${formatted}</span>`;
}

// Make renderFiles available globally
window.renderFiles = renderFiles;

// Diagnostic function to check if all required functions are available
function diagnoseFileSorting() {
    console.log("--- File Sorting Diagnostics ---");
    console.log("window.fileManagerState exists:", window.fileManagerState ? "Yes" : "No");
    if (window.fileManagerState) {
        console.log("fileManagerState contents:", window.fileManagerState);
    }
    
    console.log("sortFiles function exists:", typeof window.sortFiles === 'function' ? "Yes" : "No");
    console.log("renderFiles function exists:", typeof window.renderFiles === 'function' ? "Yes" : "No");
    console.log("createFileRow function exists:", typeof window.createFileRow === 'function' ? "Yes" : "No");
    
    // Check if the table headers have the correct data-sort attributes
    const headers = document.querySelectorAll('th[data-sort]');
    console.log("Table headers with data-sort attributes:", headers.length);
    headers.forEach(header => {
        console.log(`Header: ${header.textContent.trim()}, data-sort: ${header.dataset.sort}`);
    });
    
    return {
        fileManagerState: window.fileManagerState ? "Available" : "Missing",
        sortFiles: typeof window.sortFiles === 'function' ? "Available" : "Missing",
        renderFiles: typeof window.renderFiles === 'function' ? "Available" : "Missing",
        createFileRow: typeof window.createFileRow === 'function' ? "Available" : "Missing",
        headers: Array.from(headers).map(h => ({ text: h.textContent.trim(), sort: h.dataset.sort }))
    };
}

/**
 * Debounce function to limit how often a function is called
 * @param {Function} func - The function to debounce
 * @param {number} wait - The time to wait in milliseconds
 * @returns {Function} - The debounced function
 */
function debounce(func, wait = 300) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

/**
 * Diagnostic function for search functionality
 * @returns {Object} - Diagnostic information about search functionality
 */
function diagnoseSearch() {
    console.log("--- Search Functionality Diagnostics ---");
    
    // Check search bar
    const searchBar = document.getElementById('searchBar') || document.querySelector('#searchBar');
    console.log("Search bar found:", searchBar ? "Yes" : "No");
    if (searchBar) {
        console.log("Search value:", searchBar.value);
    }
    
    // Check clear button
    const clearButton = document.getElementById('clearSearch');
    console.log("Clear button found:", clearButton ? "Yes" : "No");
    if (clearButton) {
        console.log("Clear button visible:", clearButton.style.display !== 'none');
    }
    
    // Check fileManagerState
    console.log("fileManagerState exists:", window.fileManagerState ? "Yes" : "No");
    if (window.fileManagerState) {
        console.log("Number of files in state:", window.fileManagerState.files ? window.fileManagerState.files.length : 0);
    }
    
    // Check search function
    console.log("searchFiles function exists:", typeof window.searchFiles === 'function' ? "Yes" : "No");
    
    // Test search if possible
    if (typeof window.searchFiles === 'function' && window.fileManagerState && window.fileManagerState.files) {
        const testQuery = "test";
        const results = window.searchFiles(window.fileManagerState.files, testQuery);
        console.log(`Test search for "${testQuery}" returned ${results.length} results`);
    }
    
    return {
        searchBarFound: searchBar ? true : false,
        searchValue: searchBar ? searchBar.value : null,
        clearButtonFound: clearButton ? true : false,
        clearButtonVisible: clearButton ? clearButton.style.display !== 'none' : false,
        fileManagerStateExists: window.fileManagerState ? true : false,
        fileCount: window.fileManagerState && window.fileManagerState.files ? window.fileManagerState.files.length : 0,
        searchFunctionExists: typeof window.searchFiles === 'function'
    };
}

/**
 * Update the file table footer with item count information
 */
function updateFileTableFooter() {
    // Get the table element
    const table = document.querySelector('.overflow-x-auto table');
    if (!table) return;
    
    // Calculate values
    const state = window.fileManagerState || {};
    const totalItems = state.totalItems || 0;
    const currentPage = state.currentPage || 1;
    const itemsPerPage = state.itemsPerPage || 50;
    const filesCount = state.files ? state.files.length : 0;
    
    // Calculate the start and end item numbers
    let startItem, endItem;
    
    if (itemsPerPage === 'all') {
        startItem = totalItems > 0 ? 1 : 0;
        endItem = totalItems;
    } else {
        startItem = totalItems === 0 ? 0 : (currentPage - 1) * parseInt(itemsPerPage, 10) + 1;
        endItem = Math.min(startItem + filesCount - 1, totalItems);
    }
    
    // Remove existing tfoot if it exists
    let tfoot = table.querySelector('tfoot');
    if (tfoot) {
        tfoot.remove();
    }
    
    // Create new tfoot element
    tfoot = document.createElement('tfoot');
    tfoot.className = 'bg-gray-50 dark:bg-gray-700 text-xs text-gray-500 dark:text-gray-400 border-t border-gray-200 dark:border-gray-700';
    
    // Create footer content
    tfoot.innerHTML = `
        <tr> 
            <td colspan="7" class="py-3 px-6">
                <div class="flex justify-between items-center">
                    <div>
                        <span class="font-medium">Showing:</span> 
                        <span class="text-blue-600 dark:text-blue-400 font-medium">${endItem}</span> 
                        of 
                        <span class="text-blue-600 dark:text-blue-400 font-medium">${totalItems}</span> items
                    </div>
                </div>
            </td>
        </tr>
    `;
    
    // Append the footer to the table
    table.appendChild(tfoot);
    
    // Remove old separate footer if it exists
    const oldFooter = document.getElementById('fileTableFooter');
    if (oldFooter) {
        oldFooter.remove();
    }
}

// Expose all necessary utility functions globally
function exposeGlobalFunctions() {
    // Expose functions to the global scope
    window.initializeFileManager = initializeFileManager;
    window.showDialog = showDialog;
    window.showConfirmation = showConfirmation;
    window.progr = progr;
    window.dprogr = dprogr;
    window.loadDirectory = loadDirectory;
    window.handleDirectoryResponse = handleDirectoryResponse;
    window.createFileRow = createFileRow;
    window.triggerAlert = triggerAlert;
    window.encrypt = encrypt;
    window.decrypt = decrypt;
    window.searchFiles = searchFiles;
    window.renderFiles = renderFiles;
    window.appendFiles = appendFiles;
    window.viewEditFile = viewEditFile;
    // window.dwn = dwn;
    window.saveFileContent = saveFileContent;
    window.updateSelectedFiles = updateSelectedFiles;
    window.getLanguageFromFileName = getLanguageFromFileName;
    window.formatPermissions = formatPermissions;
}

// Call this function to expose all utility functions
exposeGlobalFunctions();

// Function to automatically track and save opened files state
function saveOpenedFilesState(filePath, action = 'add') {
    try {
        // Read from localStorage (our sync mirror; IDB is updated via saveTabsToSessionStorage)
        let openFiles = JSON.parse(
            localStorage.getItem('fileManager_openFiles') || '[]'
        );

        if (action === 'add') {
            if (!openFiles.includes(filePath)) {
                openFiles.push(filePath);
                console.log(`Added ${filePath} to tracked open files`);
            }
        } else if (action === 'remove') {
            openFiles = openFiles.filter(file => file !== filePath);
            console.log(`Removed ${filePath} from tracked open files`);
        }

        localStorage.setItem('fileManager_openFiles', JSON.stringify(openFiles));

        // Also trigger a full tab state save so IDB stays in sync
        if (typeof window.saveTabsToSessionStorage === 'function') {
            window.saveTabsToSessionStorage();
        }

        return true;
    } catch (error) {
        console.error('Error saving opened files state:', error);
        return false;
    }
}

// Expose the function globally
window.saveOpenedFilesState = saveOpenedFilesState;

// Expose preview modal globally so main.js or inline onclick can reuse it
window.showFilePreviewModal = showFilePreviewModal;
 


function dwn(filePath, csrf, key, isEnc) {
    const data = {
        csrf: csrf,
        action: 'download',
        file: filePath
    };

    const jsonData = JSON.stringify(data);
    const encryptedData = encOn(isEnc) ? encrypt(jsonData, key) : jsonData;

    // Send the request to the server
    fetch('', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: encryptedData
    })
    .then(response => {
        if (!response.ok) throw new Error('Failed to download file');
        // A JSON/HTML error body must not be saved as a "download".
        const contentType = response.headers.get('content-type') || '';
        if (/json|html/i.test(contentType)) throw new Error('Server returned an error instead of a file');
        return response.blob();
    })
    .then(blob => {
        // Create a temporary URL for the Blob
        const url = window.URL.createObjectURL(blob);

        // Create a link element and trigger the download
        const a = document.createElement('a');
        a.href = url;
        a.download = filePath.split('/').pop(); // Set the file name
        document.body.appendChild(a);
        a.click();

        // Clean up
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
    })
    .catch(error => {
        console.error('Error downloading file:', error);
        triggerAlert('warning', 'Failed to download file. Please try again.');
    });
}

document.addEventListener('DOMContentLoaded', function () {
    // Make phpVars available globally BEFORE tabManager.init() so that
    // handleTabContent can access it when it fires loadDirectory on the
    // initial tab (and on every new tab created before the last DOMContentLoaded block runs).
    if (typeof phpVars !== 'undefined') {
        window.phpVars = phpVars;
    }

    // Initialize the tab manager
    const initialDir = (typeof phpVars !== 'undefined' && phpVars.currentDir) || '/';
    window.tabManager.init({ currentDir: initialDir });
    
    // Try to restore open editor files
    const tabsLoaded = window.tabManager.tabs.length > 0;
    if (tabsLoaded) {
        // Restore editor tabs content if needed
        const editorTabs = window.tabManager.getTabsByType('editor');
        if (editorTabs.length > 0 && typeof window.restoreOpenEditorFiles === 'function') {
            window.restoreOpenEditorFiles();
        }
    }
 
    // Initialize SQL Explorer when the SQL tab is selected
    document.getElementById('sql-tab')?.addEventListener('click', function() {
        if (typeof window.initSQLExplorer === 'function') {
            window.initSQLExplorer();
        }
    });
    
    // Initialize context menu for file/folder operations
    if (typeof window.initContextMenu === 'function') {
        window.initContextMenu();
    }
    
    // Initialize global keyboard shortcuts
    initGlobalKeyboardShortcuts();

    // Helper function to clear file selection
    window.clearFileSelection = function() {
        // Clear selected files array
        if (window.fileManagerState) {
            window.fileManagerState.selectedFiles = [];
        }
        
        // Uncheck all checkboxes
        document.querySelectorAll('.file-checkbox:checked').forEach(checkbox => {
            checkbox.checked = false;
        });
        
        // Uncheck "Select All" checkbox if it exists
        let selectAllCheckbox = document.getElementById('selectAll');
        if (selectAllCheckbox) {
            selectAllCheckbox.checked = false;
            selectAllCheckbox.indeterminate = false;
        }
        
        // Remove highlight from all rows
        document.querySelectorAll('#fileList tr.bg-blue-50, #fileList tr.dark\\:bg-blue-900\\/20').forEach(row => {
            row.classList.remove('bg-blue-50', 'dark:bg-blue-900/20');
        });
    };

    // Initialize Monaco Editor
    let editor;
    // Store theme preference globally
    window.editorThemePreference = localStorage.getItem('editor-theme');
    if (window.editorThemePreference === 'system') {
        // Use system preference
        window.editorThemePreference = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'vs-dark' : 'vs';
    }

    // console.log('CSRF Token:', csrf);
    // console.log('Current Directory:', currentDir);
    // console.log('Is Encrypted:', isEnc);

    // Initialize variables
    let currentPage = 1;
    let totalPages = 1;
    let currentSort = { column: 'name', direction: 'asc' };
    let files = []; // Define files as a global variable

    // Clipboard state
    let clipboard = { action: "", path: [] };

    // Wait for Flowbite to load since it's included with defer
    function checkFlowbiteLoaded() {
        if (typeof window.flowbite !== 'undefined') {
            console.log('Flowbite detected, initializing components');
            
            // Initialize Flowbite tabs
            if (window.flowbite.initTabs) {
                window.flowbite.initTabs();
            }
            
            // Initialize our enhanced tabs
            setTimeout(() => {
                initEnhancedTabs();
            }, 100);
        } else {
            // If Flowbite is not loaded yet, check again after a short delay
            setTimeout(checkFlowbiteLoaded, 50);
        }
    }
    
    // Start checking if Flowbite is loaded
    // checkFlowbiteLoaded();

    // Utility functions
    function showDialog(title, message, confirmButtonText, defaultValue = '', callback) {
        // Check if dark mode is enabled
        const isDarkMode = document.documentElement.classList.contains('dark');
        
        Swal.fire({
            title: title,
            html: `
                <div class="flex flex-col w-full">
                    <label for="dialog-input" class="text-left mb-2 text-gray-700 dark:text-gray-300 text-sm font-medium">${escapeHtml(message)}</label>
                    <input id="dialog-input" type="text" value="${escapeHtml(defaultValue)}" class="w-full p-3 text-gray-800 dark:text-gray-200 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:border-blue-500 focus:ring focus:ring-blue-500 focus:ring-opacity-50">
                </div>
            `,
            showCancelButton: true,
            confirmButtonText: confirmButtonText,
            cancelButtonText: 'Cancel',
            customClass: {
                popup: 'dark:bg-gray-800 dark:text-gray-200',
                title: 'text-gray-800 dark:text-gray-200',
                confirmButton: 'bg-blue-600 hover:bg-blue-700 text-white',
                cancelButton: 'bg-gray-500 hover:bg-gray-600 text-white'
            },
            background: isDarkMode ? '#1F2937' : '#FFFFFF',
            focusConfirm: false,
            preConfirm: () => {
                const value = document.getElementById('dialog-input').value;
                if (!value || value.trim() === '') {
                    Swal.showValidationMessage('You need to enter a value!');
                    return false;
                }
                return value;
            }
        }).then((result) => {
            if (result.isConfirmed && result.value) {
                callback(result.value);
            }
        });
    }

    function showRenameDialog(title, message, confirmButtonText, defaultValue = '', callback) {
        // Check if dark mode is enabled
        const isDarkMode = document.documentElement.classList.contains('dark');
        
        Swal.fire({
            title: title,
            html: `
                <div class="flex flex-col w-full">
                    <label for="rename-input" class="text-left mb-2 text-gray-700 dark:text-gray-300 text-sm font-medium">${escapeHtml(message)}</label>
                    <input id="rename-input" type="text" value="${escapeHtml(defaultValue)}" class="w-full p-3 text-gray-800 dark:text-gray-200 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:border-blue-500 focus:ring focus:ring-blue-500 focus:ring-opacity-50">
                </div>
            `,
            showCancelButton: true,
            confirmButtonText: confirmButtonText,
            cancelButtonText: 'Cancel',
            customClass: {
                popup: 'dark:bg-gray-800 dark:text-gray-200',
                title: 'text-gray-800 dark:text-gray-200',
                confirmButton: 'bg-blue-600 hover:bg-blue-700 text-white',
                cancelButton: 'bg-gray-500 hover:bg-gray-600 text-white'
            },
            background: isDarkMode ? '#1F2937' : '#FFFFFF',
            focusConfirm: false,
            preConfirm: () => {
                const value = document.getElementById('rename-input').value;
                if (!value || value.trim() === '') {
                    Swal.showValidationMessage('You need to enter a value!');
                    return false;
                }
                return value;
            }
        }).then((result) => {
            if (result.isConfirmed && result.value) {
                callback(result.value);
            }
        });
    }

    // Enhanced dialog for creating zip files with compression options
    function showZipCreationDialog(title, message, confirmButtonText, defaultValue = '', callback) {
        const isDarkMode = document.documentElement.classList.contains('dark');
        const darkModeClasses = isDarkMode ? 
            'bg-gray-800 text-white border-gray-700' : 
            'bg-white text-gray-900 border-gray-300';
            
        Swal.fire({
            title: title,
            html: `
                <div class="flex flex-col space-y-4">
                    <div class="w-full">
                        <label for="zipFileName" class="text-sm font-medium block mb-1">
                            ${escapeHtml(message)}
                        </label>
                        <input id="zipFileName" type="text" value="${escapeHtml(defaultValue)}" 
                               class="w-full p-2 border rounded ${darkModeClasses}">
                    </div>
                    <div class="w-full">
                        <label for="compressionLevel" class="text-sm font-medium block mb-1">
                            Compression Level:
                        </label>
                        <select id="compressionLevel" class="w-full p-2 border rounded ${darkModeClasses}">
                            <option value="0">Store only (no compression)</option>
                            <option value="1">Fastest (lowest compression)</option>
                            <option value="5" selected>Normal (balanced)</option>
                            <option value="9">Maximum (slowest)</option>
                        </select>
                    </div>
                    <div class="w-full">
                        <label for="archiveFormat" class="text-sm font-medium block mb-1">
                            Archive Format:
                        </label>
                        <select id="archiveFormat" class="w-full p-2 border rounded ${darkModeClasses}">
                            <option value="zip" selected>ZIP (.zip)</option>
                            <option value="tar">TAR (.tar)</option>
                            <option value="tar.gz">TAR GZ (.tar.gz)</option>
                            <option value="tar.bz2">TAR BZ2 (.tar.bz2)</option>
                            <option value="tar.xz">TAR XZ (.tar.xz)</option>
                            <option value="gz">GZIP (.gz)</option>
                        </select>
                    </div>
                </div>
            `,
            focusConfirm: false,
            showCancelButton: true,
            confirmButtonText: confirmButtonText,
            cancelButtonText: 'Cancel',
            customClass: {
                popup: isDarkMode ? 'bg-gray-800 text-white' : 'bg-white text-gray-900',
                confirmButton: 'bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded',
                cancelButton: 'bg-gray-500 hover:bg-gray-600 text-white font-bold py-2 px-4 rounded mr-2'
            },
            preConfirm: () => {
                const zipFileName = document.getElementById('zipFileName').value;
                const compressionLevel = document.getElementById('compressionLevel').value;
                const archiveFormat = document.getElementById('archiveFormat').value;
                
                if (!zipFileName) {
                    Swal.showValidationMessage('Please enter a filename');
                    return false;
                }
                
                return {
                    zipFileName: zipFileName,
                    compressionLevel: compressionLevel,
                    archiveFormat: archiveFormat
                };
            }
        }).then((result) => {
            if (result.isConfirmed && result.value) {
                callback(result.value);
            }
        });
    }

   // In utils.js — replace the top-level showConfirmation with:
 
    // Initialize items per page from localStorage
    const defaultItemsPerPage = localStorage.getItem('default-items-per-page');
    if (defaultItemsPerPage) {
        const itemLimitElement = document.getElementById('itemLimit');
        if (itemLimitElement) {
            itemLimitElement.value = defaultItemsPerPage;
        }
    }

    // Try to load saved tabs from localStorage
    const hasRestoredTabs = window.tabManager.tabs.length > 0;
    
    // If tabs were loaded successfully, update currentDir to match the active tab
    if (hasRestoredTabs) {
        const activeTab = window.tabManager.getActiveTab();
        if (activeTab && activeTab.type === 'filemanager') {
            currentDir = activeTab.path;
         }
    }

    // Initialize the file manager
    initializeFileManager(csrf, currentDir, isEnc, key);
    
    // Initialize tabs
    if (typeof renderTabs === 'function') renderTabs();
    if (typeof initTabEvents === 'function') initTabEvents();
    

    // Initialize settings
    initSettings();

    // Event listener for "Select All" checkbox
    const selectAllCheckbox = document.getElementById('selectAll');
    if (selectAllCheckbox) {
        // Remove existing event listeners and add a fresh one
        selectAllCheckbox.removeEventListener('change', selectAllChangeHandler);
        selectAllCheckbox.addEventListener('change', selectAllChangeHandler);
    }
    
    // Separate handler function for the Select All checkbox
    function selectAllChangeHandler(event) {
        console.log('Select All checkbox changed:', event.target.checked);
        const isChecked = event.target.checked;
        const fileCheckboxes = document.querySelectorAll('.file-checkbox');
        console.log('Found file checkboxes:', fileCheckboxes.length);
        
        // Ensure fileManagerState exists
        if (!window.fileManagerState) {
            window.fileManagerState = { selectedFiles: [] };
        }
        
        // Clear the selected files array first
        window.fileManagerState.selectedFiles = [];
        
        fileCheckboxes.forEach(checkbox => {
            checkbox.checked = isChecked;
            
            if (isChecked) {
                // Add to selected files array
                const fullPath = checkbox.dataset.fullPath || checkbox.dataset.file;
                updateSelectedFiles(fullPath, true, true);
                
                // Update row styling
                const row = checkbox.closest('tr');
                row.classList.add('bg-blue-50', 'dark:bg-blue-900/20');
            } else {
                // Update row styling
                const row = checkbox.closest('tr');
                row.classList.remove('bg-blue-50', 'dark:bg-blue-900/20');
            }
        });
        
        console.log('Updated selected files:', window.fileManagerState.selectedFiles);
        console.log('Selected file count:', window.fileManagerState.selectedFiles.length);
    }

    // Event listener for individual file checkboxes
    const fileList = document.getElementById('fileList');
    if (fileList) {
        fileList.addEventListener('change', function (event) {
            if (event.target.classList.contains('file-checkbox')) {
                const isChecked = event.target.checked;
                updateSelectedFiles(event.target.dataset.file, isChecked);

                // Update the state of the "Select All" checkbox
                const fileCheckboxes = document.querySelectorAll('.file-checkbox');
                const allChecked = Array.from(fileCheckboxes).every(checkbox => checkbox.checked);
                const anyChecked = Array.from(fileCheckboxes).some(checkbox => checkbox.checked);

                if (selectAllCheckbox) {
                    selectAllCheckbox.checked = allChecked;
                    selectAllCheckbox.indeterminate = !allChecked && anyChecked;
                }
            }
        });
    }


    // Function to save currently checked checkboxes to localStorage
    function saveSelectedCheckboxes() {
        const selectedFiles = Array.from(document.querySelectorAll('.file-checkbox:checked'))
            .map(checkbox => checkbox.dataset.file)
            .filter(file => file !== '.' && file !== '..'); // Exclude . and ..

        // Save the selected files to localStorage
        localStorage.setItem('selectedFiles', JSON.stringify(selectedFiles));

        // Return the array of selected files
        return selectedFiles;
    }

    // Add click event for "Create Folder" icon
    $('.fa-folder-plus').click(function () {
        showDialog(
            'Create Folder',
            'Enter the name of new folder: ',
            'mkdir',
            'NewFolder',
            (dirName) => {
                if (dirName) {
                    const data = {
                        csrf: csrf,
                        action: 'mkdir',
                        dir: currentDir,
                        dirName: dirName
                    };
                    handleCreate(data, 'folder', key, isEnc, currentDir, csrf);
                }
            }
        );
    });

    // Add click event for "Create File" icon
    $('.fa-file-circle-plus').click(function () {
        showDialog(
            'Create File',
            'Enter the name of new File: ',
            'touch',
            'File',
            (dirName) => {
                if (dirName) {
                    const data = {
                        csrf: csrf,
                        action: 'touch',
                        dir: currentDir,
                        dirName: dirName
                    };
                    handleCreate(data, 'file', key, isEnc, currentDir, csrf);
                }
            }
        );
    });

    // The "Execute PHP" icon is handled by the delegated listener below
    // (excute()); registering a second jQuery handler here opened stacked
    // dialogs and could execute the submitted code twice.

    // Add search functionality
    $('#searchBar').on('keyup', function() {
        const searchQuery = $(this).val().toLowerCase();
        console.log('Search query:', searchQuery);
        
        // Show/hide clear button based on search content
        if (searchQuery.length > 0) {
            $('#clearSearch').show();
        } else {
            $('#clearSearch').hide();
        }
        
        // Ensure fileManagerState exists
        if (!window.fileManagerState) {
            console.error('fileManagerState is not initialized');
            return;
        }
        
        // Check if renderFiles function is available
        if (typeof window.renderFiles === 'function') {
            window.renderFiles(window.fileManagerState.files, currentDir, csrf, key, isEnc);
        } else {
            console.error('renderFiles function not found');
        }
    });
    
    // Add clear search functionality
    $('#clearSearch').on('click', function() {
        $('#searchBar').val('').focus();
        $(this).hide();
        
        // Re-render files without search filter
        if (typeof window.renderFiles === 'function' && window.fileManagerState) {
            window.renderFiles(window.fileManagerState.files, currentDir, csrf, key, isEnc);
        }
    });
    
    document.addEventListener('click', function (event) {
        const downloadIcon = event.target.closest?.('.fa-download');
        if (downloadIcon) {
            const filePath = downloadIcon.dataset.file;
            console.log("filePath "+window.tabManager.getLastPathSegment(filePath));
            dwn(filePath, csrf, key, isEnc);
        }
    });

    // Infinite scroll
    $(window).on('scroll', function () {
        if ($(window).scrollTop() + $(window).height() >= $(document).height() - 100) {
            let itemLimitElement = document.getElementById('itemLimit').value;
            // Use the live window state; the lexical object from the inline
            // template is stale and never advances/isLoading never set.
            const state = window.fileManagerState || fileManagerState;
            if (state && state.currentPage < state.totalPages && !state.isLoading) {
                state.currentPage++;
                loadDirectory(currentDir, state.currentPage, csrf, key, isEnc, itemLimitElement);
            }
        }
    });

    // Add sorting functionality
    $('th[data-sort]').click(function () {
        const column = $(this).data('sort'); // Get the column to sort by
        console.log('Sorting by column:', column);

        // Ensure fileManagerState exists
        if (!window.fileManagerState) {
            console.error('fileManagerState is not initialized');
            return;
        }

        // Update sorting state
        if (window.fileManagerState.currentSort.column === column) {
            // Toggle direction if the same column is clicked
            window.fileManagerState.currentSort.direction = 
                window.fileManagerState.currentSort.direction === 'asc' ? 'desc' : 'asc';
        } else {
            // Set new column and default to ascending order
            window.fileManagerState.currentSort.column = column;
            window.fileManagerState.currentSort.direction = 'asc';
        }
        
        console.log('Sort state:', window.fileManagerState.currentSort);

        // Sort and re-render files
        if (typeof window.sortFiles === 'function') {
            window.sortFiles();
        } else {
            console.error('sortFiles function not found');
        }
        
        if (typeof window.renderFiles === 'function') {
            window.renderFiles(window.fileManagerState.files, currentDir, csrf, key, isEnc);
        } else {
            console.error('renderFiles function not found');
        }
        
        // Add visual feedback for the sort direction
        $('th[data-sort]').find('i.fas').removeClass('fa-sort-up fa-sort-down').addClass('fa-sort');
        const icon = $(this).find('i.fas');
        icon.removeClass('fa-sort');
        if (window.fileManagerState.currentSort.direction === 'asc') {
            icon.addClass('fa-sort-up');
        } else {
            icon.addClass('fa-sort-down');
        }
    });

    // Event listener for directory links
    $(document).on('click', '.directory-link', function (e) {
        e.preventDefault();
        let itemLimitElement = document.getElementById('itemLimit').value;

        const newDir = $(this).data('path');
        if (newDir && newDir !== currentDir) {
            currentDir = newDir;  
            updir = currentDir;
            console.log(updir);
            updateCurrentPath(); 
            loadDirectory(currentDir, 1, csrf, key, isEnc,itemLimitElement);  
            
            // Update the active tab's path
            updateActiveTabPath(currentDir);
        }
    });

    // Function to update the current path in the UI - make globally available
    window.updateCurrentPath = function() {
        updateBreadcrumbs(currentDir); // Update breadcrumbs
    }

    window.setCurrentDir = function(dir) {
        currentDir = dir;
        updir = dir;
        window.currentDir = dir;
        if (window.fileManagerState) window.fileManagerState.currentDir = dir;
        updateBreadcrumbs(dir);
    };

    // Function to generate simple breadcrumbs
    function updateBreadcrumbs(path) {
        const breadcrumbsContainer = $('#breadcrumbs ol');
        const parts = path.split('/').filter(part => part !== ''); // Split path into parts

        // Build breadcrumbs with DOM APIs: path segments come from filesystem
        // names and must never be parsed as markup.
        breadcrumbsContainer.empty();

        // Add Home link
        const homeLink = $('<a>', { href: '#', class: 'breadcrumb-link' })
            .attr('data-path', homeDir || '/')
            .text('/');
        breadcrumbsContainer.append($('<li>', { class: 'inline-flex items-center' }).append(homeLink));

        // Add other parts of the path
        parts.forEach((part, index) => {
            const partialPath = '/' + parts.slice(0, index + 1).join('/'); // Build partial path
            const link = $('<a>', { href: '#', class: 'breadcrumb-link' })
                .attr('data-path', partialPath)
                .text(part);
            breadcrumbsContainer.append(
                $('<li>', { class: 'inline-flex items-center' })
                    .append($('<i>', { class: 'fas fa-chevron-right mx-2 text-gray-500' }))
                    .append(link)
            );
        });
    }

    // Export the real implementation for TabManager and utils.js callers.
    window.updateBreadcrumbs = updateBreadcrumbs;

    // Add double-click event listener to the #breadcrumbs element
    $('#breadcrumbs').on('dblclick', function (e) {
        console.log('Double-click detected');
        e.preventDefault(); // Prevent default behavior

        const $container = $('#breadcrumbs ol');
        const originalPath = currentDir; // Get the current path (or use a custom variable)
        const $input = $('<input>', {
            type: 'text',
            value: originalPath,
            class: 'w-96 px-2 py-1 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white'
        });
        console.log('originalPath' + originalPath);

        // Replace the entire breadcrumb with the input field
        $container.html(`<li class="inline-flex items-center">${$input.prop('outerHTML')}</li>`);

        // Focus the input field
        $container.find('input').focus();

        // Handle input field blur (when focus is lost)
        $container.find('input').on('blur', function () {
            const newPath = $(this).val().trim();
            
            // Restore the breadcrumbs
                updateBreadcrumbs(originalPath);
        });

        // Handle Enter key press
        $container.find('input').on('keydown', function (e) {
            if (e.keyCode === 13) { // Enter key
                e.preventDefault();
                const newPath = $(this).val().trim();
                
                // Navigate to the new path
                if (newPath) {
                    currentDir = newPath;
                    updateCurrentPath();
                    loadDirectory(currentDir, 1, csrf, key, isEnc);
                    updateActiveTabPath(currentDir);
                }
            }
        });
    });

    // Event listener for breadcrumb links
    $(document).on('click', '.breadcrumb-link', function (e) {
        e.preventDefault();
        const newDir = $(this).data('path');
        if (newDir) {
            currentDir = newDir; // Update current directory
            updateCurrentPath(); // Update the UI
            updir = currentDir;
            console.log(updir);
            
            // Get current items per page setting
            let itemLimitElement = document.getElementById('itemLimit');
            let itemsPerPage = itemLimitElement ? itemLimitElement.value : '50';
            
            loadDirectory(currentDir, 1, csrf, key, isEnc, itemsPerPage); // Load the new directory
            
            // Update the active tab's path
            updateActiveTabPath(currentDir);
        }
    });
    
    // Event listener for home button
    $(document).on('click', '#goHome', function(e) {
        e.preventDefault();
        // Navigate to home directory
        currentDir = homeDir;
        updateCurrentPath();
        updir = currentDir;
        
        // Get current items per page setting
        let itemLimitElement = document.getElementById('itemLimit');
        let itemsPerPage = itemLimitElement ? itemLimitElement.value : '50';
        
        loadDirectory(currentDir, 1, csrf, key, isEnc, itemsPerPage);
        
        // Update the active tab's path
        updateActiveTabPath(currentDir);
        
        // Add visual feedback for the action
        $(this).addClass('animate-pulse');
        setTimeout(() => {
            $(this).removeClass('animate-pulse');
        }, 300);
    });
    
    // Tabs functionality is now handled by TabManager class at the top of this file
    // The following functions are available globally:
    // - window.tabManager.createTab(options) - Create new tab
    // - window.tabManager.activate(tabId) - Switch to tab
    // - window.tabManager.close(tabId) - Close tab
    // - window.tabManager.updatePath(path, tabId) - Update tab path
    // Backward compatible wrappers:
    // - window.addNewTab(name, type, path) - Create tab (backward compatible)
    // - window.switchToTab(tabId) - Switch to tab
    // - window.closeTab(tabId) - Close tab
    // - window.updateActiveTabPath(path) - Update active tab path

    // New Bulk Actions Implementation
    $('#bulkActions').change(function () {
        const action = $(this).val(); // Get selected action
        
        // Reset dropdown immediately to prevent accidental resubmission
        setTimeout(() => {
            $(this).val('');
        }, 100);
        
        // Get the current selected files directly from checkboxes
        const getSelectedFiles = () => {
        const checkedBoxes = document.querySelectorAll('.file-checkbox:checked');
            const selectedFiles = [];
            
                checkedBoxes.forEach(checkbox => {
                // Prefer full path if available
                const filePath = checkbox.dataset.fullPath || checkbox.dataset.file;
                if (filePath) {
                    selectedFiles.push(filePath);
                    }
                });
            
            return selectedFiles;
        };
        
        // Get selected files
        const selectedFiles = getSelectedFiles();
        
        // Log selection information
        console.log('Bulk action triggered:', action);
        console.log('Selected files:', selectedFiles);
        console.log('Selected files count:', selectedFiles.length);

        // Check if we have files selected (except for paste action)
        if (selectedFiles.length === 0 && action !== 'paste') {
            triggerAlert('info', 'No files selected! Please select files to perform bulk actions.');
            return;
        }

        // Handle different actions
        switch (action) {
            case 'delete':
                // Show confirmation dialog for bulk delete
                showConfirmation(
                    'Delete Files',
                    `Are you sure you want to delete ${selectedFiles.length} file(s)?`,
                    'Delete',
                    () => {
                        // Get fresh selection in case it changed
                        const filesToDelete = getSelectedFiles();
                        
                        if (filesToDelete.length > 0) {
                            console.log('Sending files for deletion:', filesToDelete);
                            
                            // Send the delete request
                            sendBulkActionRequest({
                                action: 'delete',
                                files: filesToDelete,
                                onSuccess: () => {
                                    // Clear selection after successful operation
                                    clearFileSelection();
                                    triggerAlert('success', 'Files deleted successfully');
                                    loadDirectory(currentDir, 1, csrf, key, isEnc);
                                }
                            });
                        } else {
                            triggerAlert('warning', 'No files selected for deletion.');
                        }
                    }
                );
                break;

            case 'zip':
                // Show enhanced dialog for zip file creation with compression options
                showZipCreationDialog(
                    'Create Zip Archive',
                    'Enter the name for the zip file:',
                    'Create',
                    'archive.zip',
                    (zipOptions) => {
                        if (zipOptions) {
                            // Get fresh selection
                            const filesToZip = getSelectedFiles();
                            
                            if (filesToZip.length === 0) {
                                triggerAlert('warning', 'No files selected for archiving.');
                                return;
                            }
                            
                            // Format the filename with correct extension
                            const format = zipOptions.archiveFormat;
                            let filename = zipOptions.zipFileName;
                            
                            // Ensure filename has correct extension
                            if (!filename.toLowerCase().endsWith('.' + format)) {
                                // Remove any existing extension
                                if (filename.includes('.')) {
                                    filename = filename.substring(0, filename.lastIndexOf('.'));
                                }
                                // Add the correct extension
                                filename += '.' + format;
                            }
                            
                            zipOptions.zipFileName = filename;
                            
                            // Send the zip request
                            sendBulkActionRequest({
                                action: 'zip',
                                files: filesToZip,
                                options: zipOptions,
                                onSuccess: () => {
                                    // Clear selection after successful operation
                                    clearFileSelection();
                                    triggerAlert('success', 'Archive created successfully');
                                    loadDirectory(currentDir, 1, csrf, key, isEnc);
                                }
                            });
                        }
                    }
                );
                break;

            case 'unzip':
                // Check if multiple files are selected and they have different extensions
                if (selectedFiles.length > 1) {
                    const extensions = selectedFiles.map(file => {
                        const ext = file.split('.').pop().toLowerCase();
                        // Handle compound extensions
                        if (['gz', 'bz2', 'xz'].includes(ext)) {
                            const baseName = file.substring(0, file.lastIndexOf('.'));
                            if (baseName.toLowerCase().endsWith('.tar')) {
                                return `tar.${ext}`;
                            }
                        }
                        return ext;
                    });
                    
                    // Check if all extensions are the same
                    const allSameType = extensions.every(ext => ext === extensions[0]);
                    
                    if (!allSameType) {
                        // Show warning for mixed archive types
                showConfirmation(
                            'Warning: Different Archive Types',
                            'You\'ve selected different types of archives. This may cause extraction issues. Continue anyway?',
                            'Continue',
                            () => {
                                // Get fresh selection
                                const filesToExtract = getSelectedFiles();
                                
                                if (filesToExtract.length > 0) {
                                    // Send the unzip request
                                    sendBulkActionRequest({
                                        action: 'unzip',
                                        files: filesToExtract,
                                        onSuccess: () => {
                                            // Clear selection after successful operation
                                            clearFileSelection();
                                            triggerAlert('success', 'Archives extracted successfully');
                                            loadDirectory(currentDir, 1, csrf, key, isEnc);
                                        }
                                    });
                                }
                            }
                        );
                        return;
                    }
                }
                
                // Show extract confirmation
                showConfirmation(
                    'Extract Archive',
                    selectedFiles.length > 1 
                        ? `Extract ${selectedFiles.length} archives to the current directory?` 
                        : `Extract "${selectedFiles[0]}" to the current directory?`,
                    'Extract',
                    () => {
                        // Get fresh selection
                        const filesToExtract = getSelectedFiles();
                        
                        if (filesToExtract.length > 0) {
                                                    // Send the unzip request
                        sendBulkActionRequest({
                            action: 'unzip',
                            files: filesToExtract,
                            onSuccess: () => {
                                // Clear selection after successful operation
                                clearFileSelection();
                                triggerAlert('success', 'Archives extracted successfully');
                                loadDirectory(currentDir, 1, csrf, key, isEnc);
                            }
                        });
                        }
                    }
                );
                break;

            case 'copy':
                // Save selected files to clipboard
                if (selectedFiles.length > 0) {
                    // Ensure all paths are absolute
                    const filesWithPaths = selectedFiles.map(file => {
                    if (!file.includes('/')) {
                        return `${currentDir}/${file}`;
                    }
                    return file;
                });
                    
                    // Save to localStorage
                    localStorage.setItem('copiedFiles', JSON.stringify(filesWithPaths));
                    triggerAlert('success', `${selectedFiles.length} file(s) copied to clipboard`);
                }
                break;

            case 'paste':
                // Get files from clipboard
                try {
                    const clipboardFiles = JSON.parse(localStorage.getItem('copiedFiles') || '[]');
                    
                    if (clipboardFiles.length > 0) {
                        // Send the paste request
                        sendBulkActionRequest({
                            action: 'paste',
                            files: clipboardFiles,
                            onSuccess: () => {
                                // Clear selection after successful operation
                                clearFileSelection();
                                triggerAlert('success', 'Files pasted successfully');
                                loadDirectory(currentDir, 1, csrf, key, isEnc);
                                // Clear clipboard after successful paste
                                localStorage.removeItem('copiedFiles');
                            }
                        });
                } else {
                        triggerAlert('warning', 'No files in clipboard to paste');
                }
                } catch (error) {
                    console.error('Error reading clipboard:', error);
                    triggerAlert('error', 'Failed to read clipboard data');
                }
                break;
                
            case 'telegram_backup':
                // Show confirmation dialog for Telegram backup
                showConfirmation(
                    'Secure Backup to Telegram',
                    `Are you sure you want to backup ${selectedFiles.length} file(s) to Telegram? All files and folders will be compressed with maximum compression (level 9) and protected with strong AES-256 encryption using a random password.`,
                    'Secure Backup',
                    () => {
                        // Get fresh selection in case it changed
                        const filesToBackup = getSelectedFiles();
                        
                        if (filesToBackup.length > 0) {
                            console.log('Sending files for Telegram backup:', filesToBackup);
                            
                            // Show loading message
                            triggerAlert('info', 'Sending files to Telegram with maximum compression and password protection. This may take a while for large files...');
                            
                            // Send the backup request
                            sendBulkActionRequest({
                                action: 'telegram_backup',
                                files: filesToBackup,
                                onSuccess: (result) => {
                                    // Clear selection after successful operation
                                    clearFileSelection();
                                    
                                    // Check for different response types
                                    if (result.status === 'Backup started in background') {
                                        triggerAlert('info', 'Backup started in background. You can continue using the app.');
                                    } else if (result.success) {
                                        triggerAlert('success', result.success);
                                    } else if (result.warning) {
                                        triggerAlert('warning', result.warning);
                                    } else {
                                        triggerAlert('success', 'Files are being backed up.');
                                    }
                                },
                                onError: (error) => {
                                    triggerAlert('error', 'Failed to backup files: ' + error);
                                }
                            });
                        } else {
                            triggerAlert('warning', 'No files selected for backup.');
                        }
                    }
                );
                break;

            default:
                console.log('Unknown action:', action);
                break;
        }
    });
    
    // Helper function to send bulk action requests
    function sendBulkActionRequest({ action, files, options = null, onSuccess = null, onError = null }) {
        // Show progress indicator
        progr();
        
        // Prepare request data
        const requestData = {
            action: action,
            file: files,
            dir: currentDir,
            csrf: csrf
        };
        
        if (options) {
            Object.assign(requestData, options);
        }

        // Use the Telegram credentials saved in settings (localStorage, no expiry).
        if (action === 'telegram_backup') {
            const tgEnabled = localStorage.getItem('telegram-enabled') === 'true';
            requestData.telegram_bot_token = tgEnabled ? (localStorage.getItem('telegram-bot-token') || '') : '';
            requestData.telegram_chat_id = tgEnabled ? (localStorage.getItem('telegram-chat-id') || '') : '';
        }

        // Convert to JSON
        const jsonData = JSON.stringify(requestData);
        
        // Encrypt if needed
        const data = (encOn(isEnc)) ? encrypt(jsonData, key) : jsonData;
        
        // For background processes like telegram_backup, use fetch with timeout
        if (action === 'telegram_backup') {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 1000); // 1 second timeout
            
            fetch('', {
                method: 'POST',
                body: data,
                signal: controller.signal
            })
            .then(response => {
                // Immediately cancel the timeout when we get headers
                clearTimeout(timeoutId);
                
                // Check if response is ok (status 200-299)
                if (!response.ok) {
                    throw new Error('Network response was not ok');
        }
        
                // Read the response as text
                return response.text();
            })
            .then(response => {
                try {
                    const decryptedResponse = (encOn(isEnc)) ? decrypt(response, key) : response;
                    const result = parseJsonResponse(decryptedResponse);
                    
                    if (result.error) {
                        triggerAlert('warning', result.error);
                        if (onError) onError(result.error);
                    } else {
                        if (onSuccess) onSuccess(result);
                    }
                } catch (error) {
                    console.error('Error processing response:', error);
                    triggerAlert('error', 'Failed to process server response');
                    if (onError) onError(error);
                }
                dprogr();
            })
            .catch(error => {
                if (error.name === 'AbortError') {
                    // Expected for background processes
                    console.log('Background process started');
                    if (onSuccess) {
                        onSuccess({ status: 'Backup started in background' });
                    }
                } else {
                    console.error('Request failed:', error);
                    triggerAlert('error', 'Request failed: ' + error.message);
                    if (onError) onError(error);
                }
                dprogr();
            });
        } else {
            // For regular requests, use existing jQuery ajax
            $.post('', data, function(response) {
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
            dprogr();
        }).fail(function(xhr, status, error) {
            console.error('Request failed:', status, error);
            triggerAlert('error', 'Request failed: ' + (error || 'Unknown error'));
            if (onError) onError(error);
            dprogr();
        });
        }
    }

    document.addEventListener('click', function (event) {
     
        const fileLink = event.target.closest?.('.file-link');
        if (fileLink) {
            event.preventDefault(); // Prevent the default link behavior
            const filePath = fileLink.dataset.file; // Get the file path
             window.viewEditFile(filePath, csrf, key, isEnc);   // ← add "window."       
              }
     
        
    });
 

    

    // Function to initialize editor-related event listeners
    function initEditorEventListeners() {
        const cancelEdit = document.getElementById('cancelEdit');
        const cancelEditBtn = document.getElementById('cancelEditBtn');
        const editorLanguage = document.getElementById('editorLanguage');
        const saveFile = document.getElementById('saveFile');
        
        if (cancelEdit) {
            cancelEdit.addEventListener('click', function () {
                const editorModal = document.getElementById('editorModal');
                if (editorModal) {
                    editorModal.classList.add('hidden');
                }
        // No need to dispose CodeMirror, it can be reused
    });
        }

        if (cancelEditBtn) {
            cancelEditBtn.addEventListener('click', function () {
                const editorModal = document.getElementById('editorModal');
                if (editorModal) {
                    editorModal.classList.add('hidden');
                }
        // No need to dispose CodeMirror, it can be reused
    });
        }

        if (editorLanguage) {
            editorLanguage.addEventListener('change', function () {
        if (window.editor) {
            const newLanguage = this.value;
            // Map to CodeMirror mode
            const modeMap = {
                'javascript': 'javascript',
                'php': 'php',
                'html': 'htmlmixed',
                'css': 'css',
                'json': 'javascript',
                'plaintext': 'null'
            };
            const mode = modeMap[newLanguage] || 'null';
            
            // Update the editor mode
            window.editor.setOption('mode', mode);
                    
                    const editorStatus = document.getElementById('editorStatus');
                    if (editorStatus) {
                        editorStatus.textContent = `Language changed to ${newLanguage}`;
                    }
        }
    });
        }

        if (saveFile) {
            saveFile.addEventListener('click', function () {
        // Get content from CodeMirror editor
        const newContent = window.editor ? window.editor.getValue() : '';
                const editorModal = document.getElementById('editorModal');
                const filePath = editorModal && editorModal.dataset.filePath ? editorModal.dataset.filePath : '';
        
                const editorStatus = document.getElementById('editorStatus');
                if (editorStatus) {
                    editorStatus.textContent = 'Saving...';
                }

        saveFileContent(filePath, newContent, csrf, key, isEnc);
    });
        }
    }
    
    // Call the function after DOM has loaded
    initEditorEventListeners();


      // Event delegation for rename button
  document.addEventListener('click', function (event) {
    if (event.target.closest?.('.codeme')) {
        // const oldName = event.target.dataset.file;
        excute("oldName", csrf, currentDir, key, isEnc);
    }
});

});

