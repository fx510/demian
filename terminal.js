var __tvars = (typeof phpVars !== 'undefined') ? phpVars : (window.phpVars || {});
var path = __tvars.terPWD || '';
var command='', command_history=[], history_index=0, suggest=false;
var blink_position=0, autocomplete_position=0, autocomplete_search_for='';
var autocomplete_temp_results=[], autocomplete_current_result='';
var commands_list = __tvars.cmList || [];
var terminalEnabled = __tvars.hasTerminal !== false;

    function reset() {
        command = '';
        history_index = 0;
        blink_position = 0;
        autocomplete_position = 0;
        autocomplete_current_result = '';
        suggest = false;
    }
    function endLine() {
        $('line.current bl').remove();
        $('line.current').removeClass('current');
    }
    function newLine() {
        $('terminal content').append('<line class="current"><path>' + escapeHtml(path) + '</path> <sp></sp> <t><bl></bl></t></line>');
    }
    function addToHistory(command) {
        if (command.length >= 2 && (command_history.length === 0 || command_history[command_history.length - 1] !== command))
            command_history[command_history.length] = command;
    }
    function normalizeHtml() {
        let res = $('line.current t').html();
        let nres = res.split(' ').length == 1 ? '<cm>' + res + '</cm>' : '<cm>' + res.split(' ')[0] + '</cm> <code>' + res.split(' ').slice(1).join(' ').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</code>';

        $('line.current t').html(nres.replace('&lt;bl&gt;&lt;/bl&gt;', '<bl></bl>'));
    }
    function printCommand(cmd = '') {
        if (cmd === '')
            cmd = command;
        else
            blink_position = 0;

        let part1 = cmd.substr(0, cmd.length + blink_position);
        let part2 = cmd.substr(cmd.length + blink_position);

        // Escape typed command text before inserting it as HTML (<bl> is our cursor marker).
        $('line.current t').html(escapeHtml(part1) + '<bl></bl>' + escapeHtml(part2));
    }
    function type(t) {
        // No debounce: dropping fast keystrokes corrupts the typed command.
        history_index = 0;
        suggest = false;

        if (autocomplete_position !== 0) {
            autocomplete_position = 0;
            command = autocomplete_current_result;
        }
        if (command[command.length - 1] === '/' && t === '/')
            return;

        let part1 = command.substr(0, command.length + blink_position);
        let part2 = command.substr(command.length + blink_position);
        command = part1 + t + part2;

        printCommand();
        normalizeHtml();
    }
    function backSpace() {
        if (autocomplete_position !== 0) {
            autocomplete_position = 0;
            command = autocomplete_current_result;
        }

        let part1 = command.substr(0, command.length + blink_position);
        let part2 = command.substr(command.length + blink_position);
        command = part1.substr(0, part1.length - 1) + part2;

        printCommand();
        normalizeHtml();
    }
    function reverseBackSpace() {
        let part1 = command.substr(0, command.length + blink_position);
        let part2 = command.substr(command.length + blink_position);
        command = part1 + part2.substr(1);

        if (blink_position !== 0)
            blink_position++;

        printCommand();
        normalizeHtml();
    }
    function autoComplete() {
        if (autocomplete_search_for !== command) {
            autocomplete_search_for = command;
            autocomplete_temp_results = [];

            if (command.split(' ').length === 1) {
                let cmdlist = commands_list.concat(Object.keys(commands));
                autocomplete_temp_results = cmdlist
                    .filter(function (cm) { return (cm.length > command.length && cm.substr(0, command.length).toLowerCase() == command.toLowerCase()) ? true : false; })
                    .reverse().sort(function (a, b) { return b.length - a.length; });
            }

            else if (command.split(' ').length === 2) {
                let cmd = command.split(' ')[0];
                let cmd_parameter = command.split(' ')[1];
                var temp_cmd = '';

                if (cmd === 'cd' || cmd === 'cp' || cmd === 'mv' || cmd === 'cat') {
                    switch (cmd) {
                        case "cd": temp_cmd = 'ls -d ' + cmd_parameter + '*/'; break;
                        case "cp": case "mv": temp_cmd = 'ls -d ' + cmd_parameter + '*/'; break;
                        case "cat": temp_cmd = 'ls -p | grep -v /'; break;
                        default: temp_cmd = '';
                    }

                    const cmdAtRequest = command;
                    $.ajax({
                        type: 'POST',
                        data: { command: temp_cmd, path: path, csrf: getCsrfToken() || '' },
                        cache: false,
                        success: function (response) {
                            response = $.parseJSON(response);
                            autocomplete_temp_results = response.result.split('<br>')
                                .filter(function (cm) { return (cm.length !== 0) ? true : false; });
                            if (autocomplete_temp_results.length && autocomplete_temp_results.length > Math.abs(autocomplete_position)) {
                                autocomplete_position--;
                                autocomplete_current_result = ((cmdAtRequest.split(' ').length === 2) ? cmdAtRequest.split(' ')[0] + ' ' : '') + autocomplete_temp_results[autocomplete_temp_results.length + autocomplete_position];
                                printCommand(autocomplete_current_result);
                                normalizeHtml();
                            } else {
                                autocomplete_position = 0;
                                autocomplete_current_result = '';
                                printCommand();
                                normalizeHtml();
                            }
                        }
                    });
                    return;
                }
            }
        }
    }

    var commands = {
        'clear': clear,
        'history': history
    };

    function clear() {
        $('terminal content').html('');
    }

    function history(arg) {
        var res = [];
        let start_from = arg.length ? Number.isInteger(Number(arg[0])) ? Number(arg[0]) : 0 : 0;

        if (start_from != 0 && start_from <= command_history.length)
            for (var i = command_history.length - start_from; i < command_history.length; i++) { res[res.length] = (i + 1) + ' &nbsp;' + command_history[i]; }
        else
            command_history.forEach(function (item, index) { res[res.length] = (index + 1) + ' &nbsp;' + item; });

        $('terminal content').append('<line>' + res.join('<br>') + '</line>');
    }

    if (typeof window.updateCurrentPath === 'function') window.updateCurrentPath();





    document.getElementById("itemLimit").addEventListener("change", (e) => {
        const limit = e.target.value;
        console.log('Items per page changed to:', limit);

        // Save the setting to localStorage for persistence
        localStorage.setItem('default-items-per-page', limit);

        // Reset to page 1 when changing items per page
        window.fileManagerState.currentPage = 1;
        
        // Call loadDirectory with the correct itemsPerPage parameter
        loadDirectory(currentDir, 1, csrf, key, isEnc, limit);
    });


    function excute(code, csrf, currentDir, key, isEnc) {
        // Check if dark mode is enabled
        const isDarkMode = document.documentElement.classList.contains('dark');
        
        // Call the SweetAlert2 dialog with enhanced dark mode support
        Swal.fire({
            title: 'Execute PHP Code',
            html: `
                <div class="flex flex-col w-full">
                    <label for="php-code-input" class="text-left mb-2 text-gray-700 dark:text-gray-300 text-sm font-medium">Enter the PHP code to execute:</label>
                    <textarea id="php-code-input" rows="8" class="w-full p-3 text-gray-800 dark:text-gray-200 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:border-blue-500 focus:ring focus:ring-blue-500 focus:ring-opacity-50 font-mono text-sm"></textarea>
                </div>
            `,
            showCancelButton: true,
            confirmButtonText: 'Execute',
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
                const phpCode = document.getElementById('php-code-input').value;
                if (!phpCode || phpCode.trim() === '') {
                    Swal.showValidationMessage('Please enter PHP code to execute');
                    return false;
                }
                return phpCode;
            }
        }).then((result) => {
            if (result.isConfirmed && result.value) {
                const phpCode = result.value;
                // Send the PHP code to the backend for execution
                sendRequest({ 
                    csrf, 
                    action: 'execute', 
                    code: phpCode.trim(), 
                    dir: currentDir 
                }, key, isEnc)
                    .then(response => {
                        // Don't pop a result dialog after the user left the file manager.
                        const fm = document.getElementById('fileManagerUI');
                        if (fm && fm.classList.contains('hidden')) return;
                        // Display the result of the PHP execution in a new dialog with improved dark mode
                        Swal.fire({
                            title: 'PHP Execution Result',
                            html: `<div class="bg-white dark:bg-gray-800 rounded-lg p-4 shadow-md">
                                    <pre class="text-left overflow-auto max-h-96 text-gray-800 dark:text-gray-200 font-mono text-sm bg-gray-100 dark:bg-gray-700 p-4 rounded">${escapeHtml(String(response.output ?? ''))}</pre>
                                  </div>`,
                            icon: 'info',
                            confirmButtonText: 'Close',
                            customClass: {
                                popup: 'dark:bg-gray-800 dark:text-gray-200',
                                title: 'text-gray-800 dark:text-gray-200',
                                confirmButton: 'bg-blue-600 hover:bg-blue-700 text-white',
                                htmlContainer: 'p-0'
                            },
                            background: isDarkMode ? '#1F2937' : '#FFFFFF',
                            iconColor: isDarkMode ? '#3B82F6' : '#3B82F6'
                        });
                    })
                    .catch(error => {
                        triggerAlert('warning', error); // Show error message
                        console.error('Error executing PHP code:', error); // Log error for debugging
                    });
            }
        });
    }

document.addEventListener('DOMContentLoaded', function () {
    // ===== Terminal keyboard input (restored: was removed together with the old $(document).ready block) =====
        // Function to handle keydown events
        function handleKeydown(e) {
            // Defense in depth: the listener can briefly outlive a tab switch.
            // Never intercept keys while the terminal panel is hidden.
            if ($('#terminal').is(':hidden')) return;

            var keyCode = typeof e.which === "number" ? e.which : e.keyCode;

            /* Tab, Backspace and Delete key */
            if (keyCode === 8 || keyCode === 9 || keyCode === 46) {
                e.preventDefault();
                if (command !== '') {
                    if (keyCode === 8)
                        backSpace();
                    else if (keyCode === 46)
                        reverseBackSpace();
                    else if (keyCode === 9)
                        autoComplete();
                }
            }

            /* Ctrl + C */
            else if (e.ctrlKey && keyCode === 67) {
                autocomplete_position = 0;
                endLine();
                newLine();
                reset();
            }

            /* Enter */
            else if (keyCode === 13) {
                if (autocomplete_position !== 0) {
                    autocomplete_position = 0;
                    command = autocomplete_current_result;
                }

                const finishCommand = () => {
                    endLine();
                    newLine();
                    reset();
                    $('terminal content').scrollTop($('terminal content').prop('scrollHeight'));
                };
                if (command.toLowerCase().split(' ')[0] in commands) {
                    commands[command.toLowerCase().split(' ')[0]](command.split(' ').slice(1));
                    addToHistory(command);
                    finishCommand();
                } else if (command.length !== 0) {
                    const submittedCommand = command;
                    $.ajax({
                        type: 'POST',
                        data: { command: submittedCommand, path: path, csrf: getCsrfToken() || '' },
                        cache: false,
                        success: function (response) {
                            response = $.parseJSON(response);
                            path = response.path;
                            // Server output is HTML-formatted (<br>, &nbsp;).
                            // Convert it to plain text before inserting safely.
                            const text = String(response.result)
                                .replace(/<br\s*\/?>/gi, '\n')
                                .replace(/&nbsp;/gi, ' ')
                                .replace(/&lt;/g, '<')
                                .replace(/&gt;/g, '>')
                                .replace(/&amp;/g, '&');
                            const outLine = $('<line>');
                            outLine.append(document.createTextNode('\n'));
                            text.split('\n').forEach(function (part, index) {
                                if (index) outLine.append($('<br>'));
                                outLine.append(document.createTextNode(part));
                            });
                            $('terminal content').append(outLine);
                            addToHistory(submittedCommand);
                            finishCommand();
                        },
                        error: finishCommand
                    });
                }
            }

            /* Home, End, Left and Right (change blink position) */
            else if ((keyCode === 35 || keyCode === 36 || keyCode === 37 || keyCode === 39) && command !== '') {
                e.preventDefault();
                $('line.current bl').remove();

                if (autocomplete_position !== 0) {
                    autocomplete_position = 0;
                    command = autocomplete_current_result;
                }

                if (keyCode === 35)
                    blink_position = 0;

                if (keyCode === 36)
                    blink_position = command.length * -1;

                if (keyCode === 37 && command.length !== Math.abs(blink_position))
                    blink_position--;

                if (keyCode === 39 && blink_position !== 0)
                    blink_position++;

                printCommand();
                normalizeHtml();
            }

            /* Up and Down (suggest command from history)*/
            else if ((keyCode === 38 || keyCode === 40) && (command === '' || suggest)) {
                e.preventDefault();
                if (keyCode === 38
                    && command_history.length
                    && command_history.length >= history_index * -1 + 1) {

                    history_index--;
                    command = command_history[command_history.length + history_index];
                    printCommand();
                    normalizeHtml();
                    suggest = true;
                }
                else if (keyCode === 40
                    && command_history.length
                    && command_history.length >= history_index * -1
                    && history_index !== 0) {

                    history_index++;
                    command = (history_index === 0) ? '' : command_history[command_history.length + history_index];
                    printCommand();
                    normalizeHtml();
                    suggest = (history_index === 0) ? false : true;
                }
            }

            /* type characters */
            else if (keyCode === 32
                || keyCode === 222
                || keyCode === 220
                || (
                    (keyCode >= 45 && keyCode <= 195)
                    && !(keyCode >= 112 && keyCode <= 123)
                    && keyCode != 46
                    && keyCode != 91
                    && keyCode != 93
                    && keyCode != 144
                    && keyCode != 145
                    && keyCode != 45
                )
            ) {
                type(e.key);
                $('terminal content').scrollTop($('terminal content').prop("scrollHeight"));
            }
        }

        // Function to attach/detach keydown event listener based on terminal visibility
        function localUpdateKeydownListener() {
            // Always detach first to prevent duplicate handlers
            $(document).off('keydown', handleKeydown);

            if ($('#terminal').is(':visible')) {
                $(document).on('keydown', handleKeydown);
            }
        }

        // If the PHP terminal class is unavailable, hide the tab and do nothing.
        if (!terminalEnabled) {
            document.getElementById('terminal-tab')?.classList.add('hidden');
            document.getElementById('terminal')?.classList.add('hidden');
            return;
        }
        // Bootstrap: attach when the terminal becomes visible.
        localUpdateKeydownListener();
        window.updateKeydownListener = localUpdateKeydownListener;
        $('[data-tabs-target]').off('click.terminal').on('click.terminal', function () {
            localUpdateKeydownListener();
            setTimeout(function () { localUpdateKeydownListener(); }, 100);
        });

});
