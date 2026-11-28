var __npv = (typeof phpVars !== 'undefined') ? phpVars : (window.phpVars || {});
var networkEnabled = __npv.hasNetwork !== false;

document.addEventListener('DOMContentLoaded', function () {
    // Hide the whole module when its PHP class is unavailable.
    if (!networkEnabled) {
        document.getElementById('network-tab')?.classList.add('hidden');
        document.getElementById('network')?.classList.add('hidden');
        return;
    }
    // Network Tools Functions
    // Initialize the Network Tools tab when clicked
    // Deferred scripts run after the DOM is parsed; register directly.
    const networkTab = document.getElementById('network-tab');
    if (networkTab) {
        networkTab.addEventListener('click', function() {
            initNetworkTools();
        });
    }

    // Initialize all network tools
    function initNetworkTools() {
        // Re-selecting the Network tab must not stack submit/click handlers.
        if (window.__networkToolsInitialized) return;
        window.__networkToolsInitialized = true;

        // Initialize Port Scanner
        const portScannerForm = document.getElementById('portScannerForm');
        if (portScannerForm) {
            portScannerForm.addEventListener('submit', function(e) {
                e.preventDefault();
                performPortScan();
            });
        }
        
        // Initialize Network Info button
        const getNetworkInfoBtn = document.getElementById('getNetworkInfo');
        if (getNetworkInfoBtn) {
            getNetworkInfoBtn.addEventListener('click', function() {
                getNetworkInfo();
            });
        }
        
        // Initialize ARP Table button
        const getArpTableBtn = document.getElementById('getArpTable');
        if (getArpTableBtn) {
            getArpTableBtn.addEventListener('click', function() {
                getArpTable();
            });
        }
        
        // Initialize Ping Tool
        const pingForm = document.getElementById('pingForm');
        if (pingForm) {
            pingForm.addEventListener('submit', function(e) {
                e.preventDefault();
                performPing();
            });
        }
        
        // Initialize DNS Lookup Tool
        const dnsLookupForm = document.getElementById('dnsLookupForm');
        if (dnsLookupForm) {
            dnsLookupForm.addEventListener('submit', function(e) {
                e.preventDefault();
                performDnsLookup();
            });
        }
        
        // Initialize Traceroute Tool
        const tracerouteForm = document.getElementById('tracerouteForm');
        if (tracerouteForm) {
            tracerouteForm.addEventListener('submit', function(e) {
                e.preventDefault();
                performTraceroute();
            });
        }
        
        // Initialize Whois Lookup Tool
        const whoisForm = document.getElementById('whoisForm');
        if (whoisForm) {
            whoisForm.addEventListener('submit', function(e) {
                e.preventDefault();
                performWhoisLookup();
            });
        }
    }

    // Port Scanner
    function performPortScan() {
        const host = document.getElementById('hostInput').value;
        const startPort = parseInt(document.getElementById('startPortInput').value);
        const endPort = parseInt(document.getElementById('endPortInput').value);
        const timeout = parseInt(document.getElementById('timeoutInput').value);
        const commonPortsOnly = document.getElementById('commonPortsOnly').checked;
        
        if (!host) {
            triggerAlert('warning', 'Please enter a host/IP address');
            return;
        }
        
        // Show results container and set status
        const resultsContainer = document.getElementById('portScanResults');
        const scanStatus = document.getElementById('scanStatus');
        const resultsBody = document.getElementById('portScanResultsBody');
        
        resultsContainer.classList.remove('hidden');
        scanStatus.textContent = `Scanning ${host}...`;
        resultsBody.innerHTML = '<tr><td colspan="3" class="text-center py-2">Scanning...</td></tr>';
        
        // Send request to server
        const params = {
            host: host,
            start_port: startPort,
            end_port: endPort,
            timeout: timeout,
            common_ports_only: commonPortsOnly
        };
        
        sendNetworkRequest('port_scan', params)
            .then(response => {
                if (response.error) {
                    triggerAlert('warning', response.error);
                    scanStatus.textContent = `Scan failed: ${escapeHtml(response.error)}`;
                    resultsBody.innerHTML = '<tr><td colspan="3" class="text-center py-2 text-red-500">Scan failed</td></tr>';
                    return;
                }
                
                // Update status
                scanStatus.textContent = `Scan completed for ${response.host}`;
                
                // Clear results table
                resultsBody.innerHTML = '';
                
                // Filter to show only open ports first
                const openPorts = response.results.filter(result => result.status === 'open');
                const closedPorts = response.results.filter(result => result.status === 'closed');
                
                // Add open ports to table
                if (openPorts.length === 0) {
                    resultsBody.innerHTML = '<tr><td colspan="3" class="text-center py-2">No open ports found</td></tr>';
                } else {
                    openPorts.forEach(result => {
                        const row = document.createElement('tr');
                        row.innerHTML = `
                            <td class="px-4 py-2">${escapeHtml(result.port)}</td>
                            <td class="px-4 py-2"><span class="px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">open</span></td>
                            <td class="px-4 py-2">${escapeHtml(result.service || 'unknown')}</td>
                        `;
                        resultsBody.appendChild(row);
                    });
                    
                    // Add summary row for closed ports
                    if (closedPorts.length > 0) {
                        const row = document.createElement('tr');
                        row.innerHTML = `
                            <td colspan="3" class="px-4 py-2 text-gray-500 italic">${closedPorts.length} port(s) closed or filtered</td>
                        `;
                        resultsBody.appendChild(row);
                    }
                }
            })
            .catch(error => {
                triggerAlert('warning', 'Error performing port scan');
                scanStatus.textContent = 'Scan failed';
                resultsBody.innerHTML = '<tr><td colspan="3" class="text-center py-2 text-red-500">Error connecting to server</td></tr>';
            });
    }

    // Network Information
    function getNetworkInfo() {
        const resultsContainer = document.getElementById('networkInfoResults');
        resultsContainer.classList.remove('hidden');
        resultsContainer.innerHTML = '<div class="text-center py-2">Loading network information...</div>';
        
        sendNetworkRequest('network_info', {})
            .then(response => {
                if (response.error) {
                    triggerAlert('warning', response.error);
                    resultsContainer.innerHTML = `<div class="text-center py-2 text-red-500">${escapeHtml(response.error)}</div>`;
                    return;
                }
                
                // Display network interfaces
                let html = '<div class="space-y-4">';
                
                if (response.interfaces.length === 0) {
                    html += '<div class="text-center py-2">No network interfaces found</div>';
                } else {
                    response.interfaces.forEach(iface => {
                        html += `
                            <div class="border-b pb-3 dark:border-gray-600">
                                <h4 class="font-medium text-gray-800 dark:text-gray-200">${escapeHtml(iface.name)}</h4>
                                <div class="mt-2">
                        `;
                        
                        if (iface.addresses.length === 0) {
                            html += '<p class="text-sm text-gray-600 dark:text-gray-400">No addresses</p>';
                        } else {
                            iface.addresses.forEach(addr => {
                                html += `
                                    <div class="flex flex-col text-sm">
                                        <span class="text-gray-700 dark:text-gray-300">
                                            <span class="font-medium">${escapeHtml(addr.family)}:</span> ${escapeHtml(addr.address)}
                                        </span>
                                        <span class="text-gray-600 dark:text-gray-400">
                                            Netmask: ${escapeHtml(addr.netmask || 'N/A')}
                                        </span>
                                    </div>
                                `;
                            });
                        }
                        
                        html += '</div></div>';
                    });
                }
                
                html += '</div>';
                resultsContainer.innerHTML = html;
            })
            .catch(error => {
                triggerAlert('warning', 'Error getting network information');
                resultsContainer.innerHTML = '<div class="text-center py-2 text-red-500">Error connecting to server</div>';
            });
    }

    // ARP Table
    function getArpTable() {
        const resultsContainer = document.getElementById('arpTableResults');
        resultsContainer.classList.remove('hidden');
        resultsContainer.innerHTML = '<div class="text-center py-2">Loading ARP table...</div>';
        
        sendNetworkRequest('arp_table', {})
            .then(response => {
                if (response.error) {
                    triggerAlert('warning', response.error);
                    resultsContainer.innerHTML = `<div class="text-center py-2 text-red-500">${escapeHtml(response.error)}</div>`;
                    return;
                }
                
                // Display ARP table
                if (response.arp_table.length === 0) {
                    resultsContainer.innerHTML = '<div class="text-center py-2">No ARP entries found</div>';
                    return;
                }
                
                let html = `
                    <table class="w-full text-sm text-left text-gray-500 dark:text-gray-400">
                        <thead class="text-xs text-gray-700 uppercase bg-gray-100 dark:bg-gray-800 dark:text-gray-400">
                            <tr>
                                <th scope="col" class="px-4 py-2">IP Address</th>
                                <th scope="col" class="px-4 py-2">MAC Address</th>
                                <th scope="col" class="px-4 py-2">Interface</th>
                            </tr>
                        </thead>
                        <tbody>
                `;
                
                response.arp_table.forEach(entry => {
                    html += `
                        <tr>
                            <td class="px-4 py-2">${escapeHtml(entry.ip)}</td>
                            <td class="px-4 py-2">${escapeHtml(entry.mac)}</td>
                            <td class="px-4 py-2">${escapeHtml(entry.interface)}</td>
                        </tr>
                    `;
                });
                
                html += '</tbody></table>';
                resultsContainer.innerHTML = html;
            })
            .catch(error => {
                triggerAlert('warning', 'Error getting ARP table');
                resultsContainer.innerHTML = '<div class="text-center py-2 text-red-500">Error connecting to server</div>';
            });
    }

    // Ping Tool
    function performPing() {
        const host = document.getElementById('pingHost').value;
        const count = parseInt(document.getElementById('pingCount').value);
        const timeout = parseInt(document.getElementById('pingTimeout').value);
        
        if (!host) {
            triggerAlert('warning', 'Please enter a host/IP address');
            return;
        }
        
        // Show results container
        const resultsContainer = document.getElementById('pingResults');
        const resultsDiv = resultsContainer.querySelector('div');
        
        resultsContainer.classList.remove('hidden');
        resultsDiv.innerHTML = '<div class="text-center py-2">Pinging ' + escapeHtml(host) + '...</div>';
        
        // Send request to server
        const params = {
            host: host,
            count: count,
            timeout: timeout
        };
        
        sendNetworkRequest('ping', params)
            .then(response => {
                if (response.error) {
                    triggerAlert('warning', response.error);
                    resultsDiv.innerHTML = `<div class="text-center py-2 text-red-500">${escapeHtml(response.error)}</div>`;
                    return;
                }
                
                // Display ping results
                let html = '';
                response.results.forEach(line => {
                    html += escapeHtml(line) + '<br>';
                });
                
                resultsDiv.innerHTML = html;
            })
            .catch(error => {
                triggerAlert('warning', 'Error performing ping');
                resultsDiv.innerHTML = '<div class="text-center py-2 text-red-500">Error connecting to server</div>';
            });
    }

    // DNS Lookup
    function performDnsLookup() {
        const host = document.getElementById('dnsHost').value;
        const type = document.getElementById('dnsType').value;
        
        if (!host) {
            triggerAlert('warning', 'Please enter a domain name');
            return;
        }
        
        // Show results container
        const resultsContainer = document.getElementById('dnsResults');
        const resultsDiv = resultsContainer.querySelector('div');
        
        resultsContainer.classList.remove('hidden');
        resultsDiv.innerHTML = '<div class="text-center py-2">Looking up ' + escapeHtml(host) + '...</div>';
        
        // Send request to server
        const params = {
            host: host,
            type: type
        };
        
        sendNetworkRequest('dns_lookup', params)
            .then(response => {
                if (response.error) {
                    triggerAlert('warning', response.error);
                    resultsDiv.innerHTML = `<div class="text-center py-2 text-red-500">${escapeHtml(response.error)}</div>`;
                    return;
                }
                
                // Display DNS results
                if (response.results.length === 0) {
                    resultsDiv.innerHTML = `<div class="text-center py-2">No ${escapeHtml(type)} records found for ${escapeHtml(host)}</div>`;
                    return;
                }
                
                let html = `<div class="space-y-4">`;
                
                response.results.forEach(record => {
                    html += `
                        <div class="border-b pb-3 dark:border-gray-600">
                            <h4 class="font-medium text-gray-800 dark:text-gray-200">${escapeHtml(record.type)} Record</h4>
                            <div class="mt-2 space-y-1">
                    `;
                    
                    // Format record data based on type
                    const data = record.data;
                    for (const [key, value] of Object.entries(data)) {
                        if (key !== 'type' && key !== 'class') {
                            html += `
                                <div class="text-sm">
                                    <span class="font-medium text-gray-700 dark:text-gray-300">${escapeHtml(key)}:</span>
                                    <span class="text-gray-600 dark:text-gray-400">${escapeHtml(value)}</span>
                                </div>
                            `;
                        }
                    }
                    
                    html += '</div></div>';
                });
                
                html += '</div>';
                resultsDiv.innerHTML = html;
            })
            .catch(error => {
                triggerAlert('warning', 'Error performing DNS lookup');
                resultsDiv.innerHTML = '<div class="text-center py-2 text-red-500">Error connecting to server</div>';
            });
    }

    // Traceroute Tool
    function performTraceroute() {
        const host = document.getElementById('tracerouteHost').value;
        const maxHops = parseInt(document.getElementById('tracerouteMaxHops').value);
        const timeout = parseInt(document.getElementById('tracerouteTimeout').value);
        
        if (!host) {
            triggerAlert('warning', 'Please enter a host/IP address');
            return;
        }
        
        // Show results container
        const resultsContainer = document.getElementById('tracerouteResults');
        const resultsDiv = resultsContainer.querySelector('div');
        
        resultsContainer.classList.remove('hidden');
        resultsDiv.innerHTML = '<div class="text-center py-2">Tracing route to ' + escapeHtml(host) + '...</div>';
        
        // Send request to server
        const params = {
            host: host,
            max_hops: maxHops,
            timeout: timeout
        };
        
        sendNetworkRequest('traceroute', params)
            .then(response => {
                if (response.error) {
                    triggerAlert('warning', response.error);
                    resultsDiv.innerHTML = `<div class="text-center py-2 text-red-500">${escapeHtml(response.error)}</div>`;
                    return;
                }
                
                // Display traceroute results
                let html = '<div class="font-mono">';
                html += `<div class="mb-2">Traceroute to ${escapeHtml(response.host)}, ${Number(maxHops) || 0} hops max:</div>`;
                
                response.results.forEach((line, index) => {
                    html += `<div>${escapeHtml(line)}</div>`;
                });
                
                html += '</div>';
                resultsDiv.innerHTML = html;
            })
            .catch(error => {
                triggerAlert('warning', 'Error performing traceroute');
                resultsDiv.innerHTML = '<div class="text-center py-2 text-red-500">Error connecting to server</div>';
            });
    }
    
    // Whois Lookup Tool
    function performWhoisLookup() {
        const domain = document.getElementById('whoisDomain').value;
        
        if (!domain) {
            triggerAlert('warning', 'Please enter a domain or IP address');
            return;
        }
        
        // Show results container
        const resultsContainer = document.getElementById('whoisResults');
        const resultsDiv = resultsContainer.querySelector('div');
        
        resultsContainer.classList.remove('hidden');
        resultsDiv.innerHTML = '<div class="text-center py-2">Looking up WHOIS information for ' + escapeHtml(domain) + '...</div>';
        
        // Send request to server
        const params = {
            domain: domain
        };
        
        sendNetworkRequest('whois', params)
            .then(response => {
                if (response.error) {
                    triggerAlert('warning', response.error);
                    resultsDiv.innerHTML = `<div class="text-center py-2 text-red-500">${escapeHtml(response.error)}</div>`;
                    return;
                }
                
                // Display whois results
                if (!response.results) {
                    resultsDiv.innerHTML = `<div class="text-center py-2">No WHOIS information found for ${escapeHtml(domain)}</div>`;
                    return;
                }
                
                resultsDiv.textContent = response.results;
            })
            .catch(error => {
                triggerAlert('warning', 'Error performing WHOIS lookup');
                resultsDiv.innerHTML = '<div class="text-center py-2 text-red-500">Error connecting to server</div>';
            });
    }

    // Helper function for network requests
    function sendNetworkRequest(tool, params) {
        return new Promise((resolve, reject) => {
            // Show progress indicator
            progr();
            
            const data = {
                action: 'network_tool',
                tool: tool,
                params: params,
                csrf: getCsrfToken()
            };
            
            const jsonData = JSON.stringify(data);
            const isEnc = encOn(__npv.isEnc);
            // Use the correct encryption key format from phpVars
            const key = __npv.encryptionKey ? CryptoJS.enc.Utf8.parse(__npv.encryptionKey) : null;
            const encryptedData = isEnc ? encrypt(jsonData, key) : jsonData;
            
            fetch('', {
                method: 'POST',
                body: encryptedData
            })
            .then(response => response.text())
            .then(data => {
                try {
                    // Hide progress indicator
                    dprogr();
                    
                    let responseJson;
                    if (isEnc) {
                        // When encryption is enabled, decrypt the response first
                        try {
                            console.log("Attempting to decrypt response");
                            const decryptedData = decrypt(data, key);
                            console.log("Decrypted data:", decryptedData.substring(0, 100) + "...");
                            responseJson = JSON.parse(decryptedData);
                        } catch (decryptError) {
                            console.error("Decryption error:", decryptError);
                            console.log("Attempting direct JSON parse as fallback");
                            // Try direct JSON parse as fallback
                            responseJson = JSON.parse(data);
                        }
                    } else {
                        // When encryption is disabled, parse the response directly
                        responseJson = JSON.parse(data);
                    }
                    
                    resolve(responseJson);
                } catch (error) {
                    console.error("Error processing response:", error);
                    console.error("Raw response:", data);
                    dprogr();
                    reject(error);
                }
            })
            .catch(error => {
                console.error("Network error:", error);
                dprogr();
                reject(error);
            });
        });
    }
});
