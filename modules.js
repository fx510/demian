// Runtime module loader UI.
var __mv = (typeof phpVars !== 'undefined') ? phpVars : (window.phpVars || {});

function fmModuleRequest(extra) {
    const data = Object.assign({
        csrf: getCsrfToken(),
        action: 'module_loader'
    }, extra || {});
    const isEnc = encOn(__mv.isEnc);
    const key = __mv.encryptionKey ? CryptoJS.enc.Utf8.parse(__mv.encryptionKey) : null;
    return sendRequest(data, key, isEnc);
}

function fmInjectModuleJs(name, js) {
    if (!js) return;
    if (document.querySelector('script[data-module-js="' + name + '"]')) return;
    const script = document.createElement('script');
    script.dataset.moduleJs = name;
    script.textContent = js;
    document.head.appendChild(script);
}

function fmEnsureModuleJs(name, done) {
    const map = { sql: 'js/sql.js', network: 'js/network.js', terminal: 'js/terminal.js' };
    const src = map[name];
    if (!src) { done(); return; }
    // Packed builds already embed every selected module's JS.
    if (window.FM_PACKED) { done(); return; }
    if (document.querySelector('script[src$="' + src + '"]')) { done(); return; }
    const script = document.createElement('script');
    script.src = src;
    script.defer = true;
    script.onload = done;
    script.onerror = done;
    document.head.appendChild(script);
}

function fmModuleName(m) {
    return m.name || (m.url || '').split('/').pop().replace(/\.bin$/i, '') || 'module';
}

function fmRenderModuleList(modules) {
    const box = document.getElementById('module-list');
    if (!box) return;
    if (!modules || !modules.length) {
        box.textContent = 'No runtime modules loaded.';
        return;
    }
    box.innerHTML = modules.map(function (m) {
        const name = fmModuleName(m);
        const path = m.path || m.url || '';
        return '<div class="fm-module-row" data-hash="' + escapeHtml(m.hash) +
            '" data-name="' + escapeHtml(name) + '" style="padding:.4rem 0;border-bottom:1px solid #ddd">' +
            '<strong>' + escapeHtml(name) + '</strong> &mdash; <code>' + escapeHtml(path) + '</code>' +
            '<button type="button" class="fm-unload" style="margin-left:.6rem">Unload</button>' +
            '<br><small>' + escapeHtml((m.hash || '').slice(0, 12)) + ' &middot; ' +
            new Date(m.loaded_at * 1000).toLocaleString() + '</small></div>';
    }).join('');
}

function fmSetModuleEnabled(name, enabled) {
    if (name === 'sql' && typeof sqlEnabled !== 'undefined') sqlEnabled = enabled;
    if (name === 'terminal' && typeof terminalEnabled !== 'undefined') terminalEnabled = enabled;
    if (name === 'network' && typeof networkEnabled !== 'undefined') networkEnabled = enabled;
}

function fmUnloadModule(name, hash) {
    const status = document.getElementById('module-status');
    if (status) status.textContent = 'Unloading ' + name + '…';
    fmModuleRequest({ module_action: 'unload', module_hash: hash }).then(function (result) {
        if (status) status.textContent = result.error ? ('Error: ' + result.error) : result.success;
        if (result.error) return;
        const safeName = name.replace(/["\\]/g, '');
        const tab = document.getElementById(name + '-tab');
        const panel = document.getElementById(name);
        if (tab) tab.classList.add('hidden');
        if (panel) panel.classList.add('hidden');
        const injected = document.querySelector('script[data-module-js="' + safeName + '"]');
        if (injected) injected.remove();
        fmSetModuleEnabled(name, false);
        fmLoadModuleList();
    }).catch(function (error) {
        if (status) status.textContent = 'Error: ' + error.message;
    });
}

function fmLoadModuleList() {
    fmModuleRequest({ module_action: 'list' })
        .then(function (result) {
            // Re-inject JS for modules restored from the cache after a reload.
            (result.modules || []).forEach(function (m) {
                const name = (m.url || '').split('/').pop().replace(/\.bin$/i, '');
                if (name && m.js) fmInjectModuleJs(name, m.js);
            });
            fmRenderModuleList(result.modules);
        })
        .catch(function (error) {
            const status = document.getElementById('module-status');
            if (status) status.textContent = 'Could not load module list: ' + error.message;
        });
}

document.addEventListener('DOMContentLoaded', function () {
    fmLoadModuleList();
    const list = document.getElementById('module-list');
    if (list) list.addEventListener('click', function (event) {
        const button = event.target.closest('.fm-unload');
        if (!button) return;
        const row = button.closest('.fm-module-row');
        if (row) fmUnloadModule(row.dataset.name, row.dataset.hash);
    });
    const button = document.getElementById('module-load-btn');
    if (!button) return;
    button.addEventListener('click', function () {
        const url = (document.getElementById('module-url')?.value || '').trim();
        const password = document.getElementById('module-password')?.value || '';
        const status = document.getElementById('module-status');
        if (!url) { status.textContent = 'Enter a module URL.'; return; }
        status.textContent = 'Loading module…';
        fmModuleRequest({
            module_action: 'load',
            module_url: url,
            module_password: password
        }).then(function (result) {
            status.textContent = result.error ? ('Error: ' + result.error) :
                (result.success + (result.opcache ? ' (OPcache)' : ' (eval fallback)'));
            if (!result.error) {
                // Reveal the tab for a dynamically loaded module (e.g. sql.bin).
                const name = url.split('/').pop().replace(/\.bin$/i, '');
                const tab = document.getElementById(name + '-tab');
                const panel = document.getElementById(name);
                // JS bundled in the blob is injected directly; otherwise load it on demand.
                fmInjectModuleJs(name, result.js);
                if (tab) tab.classList.remove('hidden');
                if (panel) panel.classList.remove('hidden');
                fmEnsureModuleJs(name, function () {
                    if (tab) tab.classList.remove('hidden');
                    if (panel) panel.classList.remove('hidden');
                    if (name === 'sql') {
                        if (typeof sqlEnabled !== 'undefined') sqlEnabled = true;
                        if (typeof window.initSQLExplorer === 'function') window.initSQLExplorer();
                    } else if (name === 'terminal') {
                        if (typeof terminalEnabled !== 'undefined') terminalEnabled = true;
                        if (typeof window.updateKeydownListener === 'function') window.updateKeydownListener();
                    } else if (name === 'network') {
                        if (typeof networkEnabled !== 'undefined') networkEnabled = true;
                        if (typeof window.initNetworkTools === 'function') window.initNetworkTools();
                    }
                    fmLoadModuleList();
                });
            }
        }).catch(function (error) {
            status.textContent = 'Error: ' + error.message;
        });
    });
});
