import { EditorStateStore } from './state.js';
import { LineNumbersManager } from './lineNumbers.js';
import { StatusBarManager } from './statusBar.js';
import { TabsView } from './tabs.js';
import { EditorController } from './editor.js';
import { getDecodeCandidates } from './decoding.js';
import { formatJsonContent, extractJsonChunks } from './jsonFormatting.js';
import { execute as executeJpl } from './jpl.js';
import { highlightTokens } from './syntaxHighlighter.js';
import { CanvasTextView } from './textView.js';
import { DiffModeController } from './diffMode.js';
import { TableModeController } from './tableMode.js';
import { findTabMatches } from './fuzzySearch.js';
import { escapeHtml, isMod, keyLabel, IS_MAC } from './utils.js';
import { ContextMenu } from './contextMenu.js';
import {
    buildSearchRegex,
    getMatches,
    findCurrentMatchIndex,
    nextMatchIndex,
    replaceAtMatch,
    replaceAllMatches
} from './findReplace.js';

const q = (selector) => document.querySelector(selector);
const byId = (id) => document.getElementById(id);

const appLoader = byId('app-loader');

const tabHeaders = q('.tab-headers');
const addTabButton = byId('add-tab');
const editor = byId('tab-editor');
const tabContent = q('.tab-content');
const lineNumbers = byId('line-numbers');
const editorShell = q('.editor-shell');
const diffModeShell = byId('diff-mode-shell');
const tableModeShell = byId('table-mode-shell');
const diffContentLeft = byId('diff-content-left');
const diffContentRight = byId('diff-content-right');
const diffLeftLineNumbers = byId('diff-left-line-numbers');
const diffRightLineNumbers = byId('diff-right-line-numbers');
const diffOutput = byId('diff-output');
const tableGrid = byId('table-grid');
const filesMenuButton = byId('files-menu-btn');
const decodeMenuButton = byId('decode-menu-btn');
const searchMenuButton = byId('search-menu-btn');
const formatJsonButton = byId('format-json-btn');
const queryButton = byId('query-btn');
const filesSubmenu = byId('files-submenu');
const openFileButton = byId('open-file-btn');
const openFileInput = byId('open-file-input');
const savedTabsList = byId('saved-tabs-list');
const closeTabDialog = byId('close-tab-dialog');
const closeTabMessage = byId('close-tab-message');
const decodeSubmenu = byId('decode-submenu');
const searchSubmenu = byId('search-submenu');
const searchOpenButton = byId('search-open-btn');
const findReplaceOpenButton = byId('find-replace-open-btn');
const decodeEscapedButton = byId('decode-escaped-btn');
const transformLowercaseButton = byId('transform-lowercase-btn');
const transformUppercaseButton = byId('transform-uppercase-btn');
const transformTitlecaseButton = byId('transform-titlecase-btn');
const formatJsonSubmenu = byId('format-json-submenu');
const decodeUrlButton = byId('decode-url-btn');
const decodeUnicodeButton = byId('decode-unicode-btn');
const decodeJwtPayloadButton = byId('decode-jwt-payload-btn');
const decodeJwtHeaderButton = byId('decode-jwt-header-btn');
const formatJsonPrettyButton = byId('format-json-pretty-btn');
const formatJsonMinifiedButton = byId('format-json-minified-btn');
const exportLocalStorageButton = byId('export-localstorage-btn');
const importLocalStorageButton = byId('import-localstorage-btn');
const importLocalStorageInput = byId('import-localstorage-input');
const downloadTabButton = byId('download-tab-btn');
const downloadSelectionButton = byId('download-selection-btn');
const queryPanel = byId('query-panel');
const searchPanel = byId('search-panel');
const searchPanelClose = byId('search-panel-close');
const searchInput = byId('search-input');
const searchResultMeta = byId('search-result-meta');
const searchResults = byId('search-results');
const searchCurrentTab = byId('search-current-tab');
const queryPanelClose = byId('query-panel-close');
const queryInput = byId('query-input');
const queryRunButton = byId('query-run');
const queryGuideOpenButton = byId('query-guide-open');
const queryGuideBackButton = byId('query-guide-back');
const queryMainView = byId('query-main-view');
const queryGuideView = byId('query-guide-view');
const queryResultMeta = byId('query-result-meta');
const queryResult = byId('query-result');
const statusPosition = byId('status-position');
const statusLines = byId('status-lines');
const statusChars = byId('status-chars');
const statusWrapToggle = byId('status-wrap-toggle');
const statusMode = byId('status-mode');
const MODE_LABELS = { text: 'Text', json: 'JSON', diff: 'Diff', table: 'Table' };
const statusTextLanguage = byId('status-text-language');
const LANGUAGE_LABELS = { markdown: 'Markdown', python: 'Python', java: 'Java', yaml: 'YAML', c: 'C/C++' };
const findWidget = byId('find-widget');
const findToggleReplace = byId('find-toggle-replace');
const findInput = byId('find-input');
const replaceInput = byId('replace-input');
const findPrevButton = byId('find-prev');
const findNextButton = byId('find-next');
const findCount = byId('find-count');
const findMatchCase = byId('find-match-case');
const findWholeWord = byId('find-whole-word');
const findUseRegex = byId('find-use-regex');
const findClose = byId('find-close');
const replaceRow = byId('replace-row');
const replaceOne = byId('replace-one');
const replaceAll = byId('replace-all');
const findError = byId('find-error');

const stateStore = new EditorStateStore();

const downloadBlobText = (text, fileName) => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
};

const sanitizeFileName = (value) => {
    const safe = (value || 'tab-content').replace(/[\\/:*?"<>|]+/g, '-').trim();
    return safe || 'tab-content';
};

const languageToExt = {
    text: 'txt',
    json: 'json',
    diff: 'diff.txt',
    table: 'csv'
};

// Text tabs save with their language's extension; Markdown keeps .txt as before.
const TEXT_LANGUAGE_EXT = { python: 'py', java: 'java', yaml: 'yaml', c: 'c' };
const getDownloadExt = (tab) => {
    const mode = getNormalizedMode(tab);
    return (mode === 'text' && TEXT_LANGUAGE_EXT[tab?.language]) || languageToExt[mode] || 'txt';
};

const TEXT_MODES = new Set(['text', 'json']);
const SUPPORTED_MODES = new Set(['text', 'json', 'diff', 'table']);

const getNormalizedMode = (tab) => {
    const rawMode = `${tab?.mode || 'text'}`.toLowerCase();
    if (rawMode === 'markdown' || rawMode === 'python' || rawMode === 'java' || rawMode === 'yaml') {
        return 'text';
    }
    if (SUPPORTED_MODES.has(rawMode)) return rawMode;
    return 'text';
};

const isWrapEnabledForTab = (tab) => tab?.wrap !== false;

const QUERY_PANEL_TRANSITION_MS = 180;
const SEARCH_PANEL_TRANSITION_MS = 180;
const JPL_LIMITS = {
    maxSteps: 3000,
    maxOutputItems: 50000
};

let activeDecodeCandidates = {
    escaped: null,
    url: null,
    unicode: null,
    jwtHeader: null,
    jwtPayload: null,
    hasAny: false
};
let currentSearchMatches = [];
const findState = {
    isOpen: false,
    showReplace: true,
    useRegex: false,
    matchCase: false,
    wholeWord: false,
    matches: [],
    activeIndex: -1,
    lastRegexError: null
};

const setDecodeAction = (button, enabled) => {
    button.hidden = !enabled;
};

const toTitleCase = (text) => `${text || ''}`.replace(/\S+/g, (word) => (
    word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
));

const updateDecodeButtonState = () => {
    const mode = getNormalizedMode(stateStore.getActiveTab());
    if (!TEXT_MODES.has(mode)) {
        decodeMenuButton.hidden = true;
        decodeMenuButton.disabled = true;
        setDecodeAction(decodeEscapedButton, false);
        setDecodeAction(decodeUrlButton, false);
        setDecodeAction(decodeUnicodeButton, false);
        setDecodeAction(decodeJwtPayloadButton, false);
        setDecodeAction(decodeJwtHeaderButton, false);
        setDecodeMenuOpen(false);
        return;
    }

    const selected = editorController?.getSelectedText() || '';
    if (!selected) {
        decodeMenuButton.hidden = true;
        decodeMenuButton.disabled = true;
        activeDecodeCandidates = {
            escaped: null,
            url: null,
            unicode: null,
            jwtHeader: null,
            jwtPayload: null,
            hasAny: false
        };
        setDecodeAction(decodeEscapedButton, false);
        setDecodeAction(decodeUrlButton, false);
        setDecodeAction(decodeUnicodeButton, false);
        setDecodeAction(decodeJwtPayloadButton, false);
        setDecodeAction(decodeJwtHeaderButton, false);
        setDecodeMenuOpen(false);
        return;
    }

    activeDecodeCandidates = getDecodeCandidates(selected);

    setDecodeAction(decodeEscapedButton, Boolean(activeDecodeCandidates.escaped));
    setDecodeAction(decodeUrlButton, Boolean(activeDecodeCandidates.url));
    setDecodeAction(decodeUnicodeButton, Boolean(activeDecodeCandidates.unicode));
    setDecodeAction(decodeJwtPayloadButton, Boolean(activeDecodeCandidates.jwtPayload));
    setDecodeAction(decodeJwtHeaderButton, Boolean(activeDecodeCandidates.jwtHeader));

    // Transform menu is available whenever there is a selection.
    decodeMenuButton.hidden = false;
    decodeMenuButton.disabled = false;
};

const updateFormatJsonButtonState = () => {
    const mode = getNormalizedMode(stateStore.getActiveTab());
    if (mode !== 'json') {
        formatJsonButton.hidden = true;
        formatJsonButton.disabled = true;
        setFormatJsonMenuOpen(false);
        return;
    }

    const content = (editorController?.getContent() || '').trim();
    const hasContent = content.length > 0;
    formatJsonButton.hidden = !hasContent;
    formatJsonButton.disabled = !hasContent;
    if (!hasContent) {
        setFormatJsonMenuOpen(false);
    }
};

const setQueryPanelOpen = (open) => {
    if (!queryPanel) return;
    const isOpen = queryPanel.classList.contains('open') && !queryPanel.hidden;
    if (open === isOpen) return;

    if (open) {
        queryPanel.hidden = false;
        window.requestAnimationFrame(() => {
            queryPanel.classList.add('open');
        });
        queryButton.setAttribute('aria-expanded', 'true');
        return;
    }

    queryPanel.classList.remove('open');
    queryButton.setAttribute('aria-expanded', 'false');
    window.setTimeout(() => {
        if (queryButton.getAttribute('aria-expanded') === 'false') {
            queryPanel.hidden = true;
        }
    }, QUERY_PANEL_TRANSITION_MS);
};

const setQueryGuideMode = (openGuide) => {
    queryMainView.hidden = openGuide;
    queryGuideView.hidden = !openGuide;
};

const setSearchPanelOpen = (open) => {
    if (!searchPanel) return;
    const isOpen = searchPanel.classList.contains('open') && !searchPanel.hidden;
    if (open === isOpen) return;

    if (open) {
        searchPanel.hidden = false;
        window.requestAnimationFrame(() => {
            searchPanel.classList.add('open');
            try {
                searchInput.focus({ preventScroll: true });
            } catch {
                searchInput.focus();
            }
            if (searchInput.value.length > 0) {
                searchInput.select();
            }
        });
        searchMenuButton.setAttribute('aria-expanded', 'true');
        return;
    }

    searchPanel.classList.remove('open');
    searchMenuButton.setAttribute('aria-expanded', 'false');
    window.setTimeout(() => {
        if (searchMenuButton.getAttribute('aria-expanded') === 'false') {
            searchPanel.hidden = true;
        }
    }, SEARCH_PANEL_TRANSITION_MS);
};

const getActiveCodeTab = () => {
    const tab = stateStore.getActiveTab();
    if (!tab) return null;
    const mode = getNormalizedMode(tab);
    if (mode === 'diff' || mode === 'table') return null;
    return tab;
};

const setFindWidgetOpen = (open, { withReplace = false } = {}) => {
    findState.isOpen = Boolean(open);
    if (!findState.isOpen) {
        findWidget.hidden = true;
        return;
    }

    const tab = getActiveCodeTab();
    if (!tab) {
        findWidget.hidden = true;
        findState.isOpen = false;
        return;
    }

    if (editorController.isFoldedViewActive()) {
        editorController.unfoldAll();
    }

    if (withReplace) {
        findState.showReplace = true;
    }

    replaceRow.hidden = !findState.showReplace;
    findToggleReplace.setAttribute('aria-expanded', String(findState.showReplace));
    findWidget.hidden = false;

    try {
        findInput.focus({ preventScroll: true });
    } catch {
        findInput.focus();
    }

    const selected = editorController.getSelectedText();
    if (selected && !findInput.value) {
        findInput.value = selected;
    }
};

const updateFindToggleButtons = () => {
    findMatchCase.setAttribute('aria-pressed', String(findState.matchCase));
    findWholeWord.setAttribute('aria-pressed', String(findState.wholeWord));
    findUseRegex.setAttribute('aria-pressed', String(findState.useRegex));
};

const updateFindMatchState = ({ keepSelection = true } = {}) => {
    if (!findState.isOpen) return;
    const tab = getActiveCodeTab();
    if (!tab) {
        findState.matches = [];
        findState.activeIndex = -1;
        findCount.textContent = '0 / 0';
        return;
    }

    if (editorController.isFoldedViewActive()) {
        editorController.unfoldAll();
    }

    const query = findInput.value || '';
    const { regex, error } = buildSearchRegex(query, {
        useRegex: findState.useRegex,
        matchCase: findState.matchCase,
        wholeWord: findState.wholeWord
    });

    findState.lastRegexError = error;
    findError.hidden = !error;
    if (error) {
        findState.matches = [];
        findState.activeIndex = -1;
        findCount.textContent = '0 / 0';
        return;
    }

    const text = editorController.getContent();
    findState.matches = getMatches(text, regex);

    if (findState.matches.length === 0) {
        findState.activeIndex = -1;
        findCount.textContent = '0 / 0';
        return;
    }

    if (keepSelection) {
        const { start, end } = editorController.getSelectionOffsets();
        findState.activeIndex = findCurrentMatchIndex(findState.matches, start, end);
    } else if (findState.activeIndex >= findState.matches.length || findState.activeIndex < 0) {
        findState.activeIndex = 0;
    }

    const activeNumber = findState.activeIndex >= 0 ? (findState.activeIndex + 1) : 0;
    findCount.textContent = `${activeNumber} / ${findState.matches.length}`;
};

const selectFindMatch = (index) => {
    if (index < 0 || index >= findState.matches.length) return;

    const match = findState.matches[index];
    findState.activeIndex = index;
    editorController.setSelectionOffsets(match.start, match.end);
    editorView.revealOffset(match.start, true);
    statusBarManager.scheduleUpdate();
    findCount.textContent = `${index + 1} / ${findState.matches.length}`;
};

const moveFindMatch = (direction) => {
    updateFindMatchState({ keepSelection: true });
    if (findState.matches.length === 0) return;

    const nextIndex = nextMatchIndex(findState.matches, findState.activeIndex, direction);
    selectFindMatch(nextIndex);
};

const applyReplaceOne = () => {
    updateFindMatchState({ keepSelection: true });
    if (findState.matches.length === 0 || findState.activeIndex < 0) return;

    const text = editorController.getContent();
    const match = findState.matches[findState.activeIndex];
    const replaced = replaceAtMatch(text, match, replaceInput.value || '', {
        useRegex: findState.useRegex,
        matchCase: findState.matchCase,
        wholeWord: findState.wholeWord,
        query: findInput.value || ''
    });

    if (!replaced.changed) return;

    editorController.applyTextChange(replaced.text, replaced.nextSelectionStart, replaced.nextSelectionEnd);
    updateFindMatchState({ keepSelection: true });
};

const applyReplaceAll = () => {
    if (editorController.isFoldedViewActive()) {
        editorController.unfoldAll();
    }

    const query = findInput.value || '';
    const { regex, error } = buildSearchRegex(query, {
        useRegex: findState.useRegex,
        matchCase: findState.matchCase,
        wholeWord: findState.wholeWord
    });

    findState.lastRegexError = error;
    findError.hidden = !error;
    if (error || !regex) return;

    const text = editorController.getContent();
    const replaced = replaceAllMatches(text, regex, replaceInput.value || '');
    if (!replaced.changed) {
        updateFindMatchState({ keepSelection: true });
        return;
    }

    editorController.applyTextChange(replaced.text, 0, 0);
    updateFindMatchState({ keepSelection: false });
};

const updateQueryButtonState = () => {
    const mode = getNormalizedMode(stateStore.getActiveTab());
    const content = (editorController?.getContent() || '').trim();
    const canQuery = mode === 'json' && content.length > 0;

    if (!canQuery) {
        queryButton.hidden = true;
        queryButton.disabled = true;
        setQueryPanelOpen(false);
        return;
    }

    queryButton.hidden = false;
    queryButton.disabled = false;
};

const refreshEditorDependentUiState = ({
    refreshFind = true,
    refreshSearch = false
} = {}) => {
    updateDecodeButtonState();
    updateFormatJsonButtonState();
    updateQueryButtonState();

    if (refreshFind && findState.isOpen) {
        updateFindMatchState({ keepSelection: true });
    }

    if (refreshSearch && !searchPanel.hidden) {
        runSearch();
    }
};

const prettyPrint = (value) => JSON.stringify(value, null, 2);

const setQueryResultText = (text) => {
    const resultText = `${text || ''}`;
    queryResult.value = resultText;
    queryResultView.invalidate();
    queryResultView.setTokens(highlightTokens(resultText, 'json'));
};

const runQueryOnWholeJson = (queryText, rawText) => {
    try {
        const parsed = JSON.parse(rawText);
        const result = executeJpl(queryText, parsed, JPL_LIMITS);
        if (!result.ok) {
            return {
                ok: false,
                mode: 'whole',
                error: result.error,
                warnings: result.warnings || []
            };
        }

        return {
            ok: true,
            mode: 'whole',
            value: result.value,
            warnings: result.warnings || []
        };
    } catch {
        return null;
    }
};

const runQueryOnJsonChunks = (queryText, rawText) => {
    const chunks = extractJsonChunks(rawText);
    if (chunks.length === 0) {
        return {
            ok: false,
            mode: 'chunks',
            error: { message: 'No valid JSON chunks found in current content.' },
            warnings: []
        };
    }

    const chunkResults = [];
    let okCount = 0;

    for (let i = 0; i < chunks.length; i += 1) {
        const chunk = chunks[i];
        const parsed = JSON.parse(chunk.json);
        const result = executeJpl(queryText, parsed, JPL_LIMITS);
        if (result.ok) {
            okCount += 1;
            chunkResults.push({
                chunk: i + 1,
                start: chunk.start,
                ok: true,
                value: result.value,
                warnings: result.warnings || []
            });
        } else {
            chunkResults.push({
                chunk: i + 1,
                start: chunk.start,
                ok: false,
                error: result.error,
                warnings: result.warnings || []
            });
        }
    }

    return {
        ok: okCount > 0,
        mode: 'chunks',
        value: {
            chunksProcessed: chunks.length,
            chunksSucceeded: okCount,
            chunksFailed: chunks.length - okCount,
            results: chunkResults
        },
        warnings: []
    };
};

const runQuery = () => {
    const queryText = (queryInput.value || '').trim();
    if (!queryText) {
        queryResultMeta.textContent = 'Query is empty';
        setQueryResultText('Type a JPL query and run it.');
        return;
    }

    const rawText = editorController.getContent();
    if (!rawText.trim()) {
        queryResultMeta.textContent = 'No JSON content';
        setQueryResultText('Current tab is empty.');
        return;
    }

    const whole = runQueryOnWholeJson(queryText, rawText);
    const output = whole || runQueryOnJsonChunks(queryText, rawText);

    if (!output.ok) {
        queryResultMeta.textContent = `Query failed (${output.mode})`;
        setQueryResultText(`${prettyPrint({
            error: output.error,
            warnings: output.warnings || []
        })}\n`);
        return;
    }

    const warningsCount = (output.warnings || []).length;
    queryResultMeta.textContent = output.mode === 'whole'
        ? `Query success (whole JSON)${warningsCount ? `, warnings: ${warningsCount}` : ''}`
        : `Query success (chunked JSON)`;

    setQueryResultText(`${prettyPrint(output.value)}\n`);
};

let resolveCloseChoice = null;

const finishCloseChoice = (choice) => {
    const resolve = resolveCloseChoice;
    resolveCloseChoice = null;
    if (closeTabDialog.open) closeTabDialog.close();
    resolve?.(choice);
};

closeTabDialog.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('button[value]') : null;
    if (button) finishCloseChoice(button.value);
});

// Esc closes the dialog natively; a late close event from an earlier prompt must not answer a newer one.
closeTabDialog.addEventListener('close', () => {
    if (!closeTabDialog.open) finishCloseChoice('');
});

// Resolves to 'save', 'discard', 'cancel' or '' (Esc).
const askCloseTab = (tab) => new Promise((resolve) => {
    closeTabMessage.textContent = `Save "${tab.title}" before closing? Saved tabs can be reopened from Files.`;
    resolveCloseChoice = resolve;
    closeTabDialog.showModal();
});

const requestCloseTab = async (tabId) => {
    if (closeTabDialog.open) return;
    const tab = stateStore.getTabs().find((item) => item.id === tabId);
    if (!tab) return;

    // Empty tabs have nothing worth saving, so they close without asking.
    if (stateStore.isTabEmpty(tabId)) {
        stateStore.closeTab(tabId);
    } else {
        const choice = await askCloseTab(tab);
        if (choice !== 'save' && choice !== 'discard') return;
        stateStore.closeTab(tabId, { save: choice === 'save' });
    }
    render();
};

const renderSavedTabs = () => {
    const saved = stateStore.getSavedTabs();
    if (!saved.length) {
        savedTabsList.innerHTML = '<div class="saved-tabs-empty">No saved tabs yet</div>';
        return;
    }

    savedTabsList.innerHTML = saved.map((tab) => {
        const when = new Date(tab.savedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const title = escapeHtml(tab.title);
        return `<div class="saved-tab-row">`
            + `<button class="submenu-item saved-tab-open" type="button" role="menuitem" data-saved-id="${tab.id}" title="Reopen ${title}">`
            + `<span class="saved-tab-title">${title}</span><span class="saved-tab-meta">${tab.mode} · ${when}</span></button>`
            + `<button class="saved-tab-delete" type="button" data-saved-delete="${tab.id}" aria-label="Delete saved tab ${title}" title="Delete">×</button>`
            + '</div>';
    }).join('');
};

// Only the Text/JSON editor has a text selection to save; diff and table modes have their own exports.
const getEditorSelectionText = () => (
    TEXT_MODES.has(getNormalizedMode(stateStore.getActiveTab())) ? editorController.getSelectedText() : ''
);

const setFilesMenuOpen = (open) => {
    if (open) {
        renderSavedTabs();
        downloadSelectionButton.disabled = !getEditorSelectionText();
    }
    filesSubmenu.hidden = !open;
    filesMenuButton.setAttribute('aria-expanded', String(open));
};

const setDecodeMenuOpen = (open) => {
    decodeSubmenu.hidden = !open;
    decodeMenuButton.setAttribute('aria-expanded', String(open));
};

const setSearchMenuOpen = (open) => {
    searchSubmenu.hidden = !open;
    searchMenuButton.setAttribute('aria-expanded', String(open));
};

const setFormatJsonMenuOpen = (open) => {
    formatJsonSubmenu.hidden = !open;
    formatJsonButton.setAttribute('aria-expanded', String(open));
};

const closeTransientUi = ({
    keepFilesMenu = false,
    keepDecodeMenu = false,
    keepSearchMenu = false,
    keepFormatMenu = false,
    keepQueryPanel = false,
    keepSearchPanel = false,
    keepFindWidget = false
} = {}) => {
    if (!keepFilesMenu) setFilesMenuOpen(false);
    if (!keepDecodeMenu) setDecodeMenuOpen(false);
    if (!keepSearchMenu) setSearchMenuOpen(false);
    if (!keepFormatMenu) setFormatJsonMenuOpen(false);
    if (!keepQueryPanel) setQueryPanelOpen(false);
    if (!keepSearchPanel) setSearchPanelOpen(false);
    if (!keepFindWidget) setFindWidgetOpen(false);
};

const openFindWidget = (withReplace) => {
    closeTransientUi();
    setFindWidgetOpen(true, { withReplace });
    updateFindMatchState({ keepSelection: true });
};

setFilesMenuOpen(false);
setDecodeMenuOpen(false);
setSearchMenuOpen(false);
setFormatJsonMenuOpen(false);
setQueryPanelOpen(false);
setSearchPanelOpen(false);
setQueryGuideMode(false);
updateFindToggleButtons();

const editorView = new CanvasTextView(editor.parentElement);
const queryResultView = new CanvasTextView(queryResult.parentElement, { wrap: false });
const lineNumbersManager = new LineNumbersManager(editorView, lineNumbers, 24);
editorView.onLayoutChange = () => lineNumbersManager.scheduleRenderViewport();

let editorController = null;
let statusBarManager = null;
let tabsView = null;
let diffModeController = null;
let tableModeController = null;
let lastSelectionRange = null;

const captureEditorSelection = () => {
    if (!editorController) return;

    const { start, end } = editorController.getSelectionOffsets();
    if (start === end) return;

    const selectedText = editorController.getSelectedText();
    if (!selectedText) return;

    lastSelectionRange = { start, end };
};

const preserveSelectionForChangeMenu = (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const onChangeButton = Boolean(target.closest('#decode-menu-btn'));
    const onChangeMenu = Boolean(target.closest('#decode-submenu'));
    if (!onChangeButton && !onChangeMenu) return;

    captureEditorSelection();
    event.preventDefault();

    try {
        editor.focus({ preventScroll: true });
    } catch {
        editor.focus();
    }
};

const runSearch = () => {
    const query = (searchInput.value || '').trim();
    if (!query) {
        currentSearchMatches = [];
        searchResultMeta.textContent = 'Type to search';
        searchResults.innerHTML = '';
        return;
    }

    const searchTabs = searchCurrentTab.checked ? [stateStore.getActiveTab()].filter(Boolean) : stateStore.getTabs();
    currentSearchMatches = findTabMatches(searchTabs, query, 150);

    if (currentSearchMatches.length === 0) {
        searchResultMeta.textContent = 'No matches';
        searchResults.innerHTML = '';
        return;
    }

    searchResultMeta.textContent = `${currentSearchMatches.length} matches`;
    searchResults.innerHTML = currentSearchMatches.map((match, index) => (
        `<button class="search-result-item" type="button" data-match-index="${index}">`
        + `<span class="search-result-meta">${escapeHtml(match.tabTitle)} - Ln ${match.lineNumber} (${match.mode})</span>`
        + `<span class="search-result-snippet">${escapeHtml(match.snippet)}</span>`
        + '</button>'
    )).join('');
};

const jumpToSearchMatch = (match) => {
    if (!match) return;

    stateStore.setActiveTab(match.tabId);
    render();

    const activeMode = getNormalizedMode(stateStore.getActiveTab());
    if (activeMode === 'diff' || activeMode === 'table') return;

    if (editorController.isFoldedViewActive()) {
        editorController.unfoldAll();
    }

    const nextStart = Math.max(0, match.offset || 0);
    const nextEnd = Math.max(nextStart + 1, nextStart + (match.length || 1));
    editorController.setSelectionOffsets(nextStart, nextEnd);
    editorView.revealOffset(nextStart, true);
    statusBarManager.scheduleUpdate();
};

const render = () => {
    const activeTab = stateStore.getActiveTab();
    const mode = getNormalizedMode(activeTab);
    const isDiffMode = mode === 'diff';
    const isTableMode = mode === 'table';
    const isEditorMode = !isDiffMode && !isTableMode;
    const wrapEnabled = isWrapEnabledForTab(activeTab);

    tabsView.render(stateStore.getTabs(), stateStore.getActiveTabId());
    editorShell.hidden = false;
    diffModeShell.hidden = false;
    tableModeShell.hidden = false;
    tabContent.dataset.mode = mode;
    tabContent.dataset.wrap = wrapEnabled ? 'on' : 'off';
    editorShell.setAttribute('aria-hidden', String(isDiffMode || isTableMode));
    diffModeShell.setAttribute('aria-hidden', String(!isDiffMode));
    tableModeShell.setAttribute('aria-hidden', String(!isTableMode));

    editorView.setWrap(isEditorMode ? wrapEnabled : true);

    if (isDiffMode) {
        diffModeController.renderTab(activeTab);
    } else if (isTableMode) {
        tableModeController.renderTab(activeTab);
    } else {
        editorController.renderActiveTab();
    }

    statusMode.textContent = MODE_LABELS[mode];
    statusTextLanguage.hidden = mode !== 'text';
    statusTextLanguage.textContent = LANGUAGE_LABELS[activeTab?.language] || LANGUAGE_LABELS.markdown;

    if (statusWrapToggle) {
        statusWrapToggle.textContent = `Wrap: ${wrapEnabled ? 'On' : 'Off'}`;
        statusWrapToggle.setAttribute('aria-pressed', String(wrapEnabled));
        statusWrapToggle.disabled = !isEditorMode;
    }

    if (isDiffMode) {
        statusPosition.textContent = 'Diff mode';
    } else if (isTableMode) {
        tableModeController.emitStatus();
    } else {
        statusBarManager.scheduleUpdate();
    }

    refreshEditorDependentUiState({
        refreshFind: !isDiffMode && !isTableMode,
        refreshSearch: true
    });

    if (isDiffMode || isTableMode) {
        setFindWidgetOpen(false);
    } else if (findState.isOpen) {
        setFindWidgetOpen(true);
    }
};

statusBarManager = new StatusBarManager({
    statusPosition,
    statusLines,
    statusChars,
    getText: () => editorController.getContent(),
    getSelectionOffsets: () => editorController.getSelectionOffsets(),
    getTotalLines: () => lineNumbersManager.getTotalLineCount()
});

tabsView = new TabsView({
    tabHeaders,
    addTabButton,
    onAdd: () => {
        stateStore.addTab();
        render();
    },
    onSelect: (tabId) => {
        stateStore.setActiveTab(tabId);
        render();
    },
    onClose: (tabId) => {
        requestCloseTab(tabId);
    },
    onRename: (tabId, name) => {
        stateStore.renameTab(tabId, name);
        render();
    }
});

editorController = new EditorController({
    editor,
    view: editorView,
    stateStore,
    lineNumbers: lineNumbersManager,
    statusBar: statusBarManager,
    onActiveTitleChange: (title) => tabsView.updateActiveTabTitle(title)
});

lineNumbersManager.setLineNumberClickHandler((line) => {
    editorController.toggleFoldAtDisplayLine(line);
});

lineNumbersManager.setFoldIndicatorResolver((line) => editorController.getFoldIndicatorForDisplayLine(line));
lineNumbersManager.setLineLabelResolver((line) => editorController.getLineLabelForDisplayLine(line));

diffModeController = new DiffModeController({
    leftEditor: diffContentLeft,
    rightEditor: diffContentRight,
    leftLineNumbers: diffLeftLineNumbers,
    rightLineNumbers: diffRightLineNumbers,
    outputElement: diffOutput,
    onLeftInput: (value) => stateStore.updateActiveTabDiffContent('left', value),
    onRightInput: (value) => stateStore.updateActiveTabDiffContent('right', value),
    onSummaryChange: (summary) => {
        const mode = getNormalizedMode(stateStore.getActiveTab());
        if (mode !== 'diff') return;

        statusPosition.textContent = 'Diff mode';
        statusLines.textContent = `+${summary.added} -${summary.removed}`;
        statusChars.textContent = 'Ready';
    }
});

tableModeController = new TableModeController({
    shell: tableModeShell,
    grid: tableGrid,
    onTableChange: ({ tableData, content }) => {
        stateStore.updateActiveTabTable(tableData, content);
        refreshEditorDependentUiState({ refreshFind: true, refreshSearch: true });
    },
    onExportCsv: (text, rangeLabel) => {
        const title = sanitizeFileName(stateStore.getActiveTab()?.title);
        downloadBlobText(text, `${title}-${rangeLabel}.csv`);
    },
    onStatusChange: ({ position, summary, rows, cols }) => {
        const mode = getNormalizedMode(stateStore.getActiveTab());
        if (mode !== 'table') return;
        statusPosition.textContent = position;
        statusLines.textContent = summary || `Rows ${rows}`;
        statusChars.textContent = `Cols ${cols}`;
    }
});

refreshEditorDependentUiState();

const setActiveTabMode = (mode) => {
    stateStore.updateActiveTabMode(mode);
    editorController.setMode(mode);
    render();
};

const setActiveTabLanguage = (language) => {
    stateStore.updateActiveTabLanguage(language);
    editorController.renderHighlight();
    render();
};

const statusMenu = new ContextMenu();

// A pick-one menu over the status bar, from leftEdgeOf's left edge to button's right edge.
// It opens upward because the status bar is at the bottom of the window.
const openStatusMenu = (button, leftEdgeOf, labels, current, pick) => {
    const items = Object.entries(labels).map(([value, label]) => ({
        label,
        kbd: value === current ? '✓' : '',
        run: () => pick(value)
    }));
    const box = button.getBoundingClientRect();
    const left = leftEdgeOf.getBoundingClientRect().left;
    statusMenu.open(left, box.top, items, {
        onClose: ({ restoreFocus }) => restoreFocus && button.focus()
    });
    const menu = statusMenu.root;
    menu.style.minWidth = '0';
    menu.style.width = `${box.right - left}px`;
    menu.style.left = `${left}px`;
    menu.style.top = `${Math.max(4, box.top - menu.offsetHeight - 6)}px`;
};

statusMode.addEventListener('click', () => {
    openStatusMenu(statusMode, statusWrapToggle, MODE_LABELS,
        getNormalizedMode(stateStore.getActiveTab()), setActiveTabMode);
});

statusTextLanguage.addEventListener('click', () => {
    openStatusMenu(statusTextLanguage, statusWrapToggle, LANGUAGE_LABELS,
        stateStore.getActiveTab()?.language || 'markdown', setActiveTabLanguage);
});

statusWrapToggle.addEventListener('click', () => {
    const activeTab = stateStore.getActiveTab();
    if (!activeTab) return;

    const mode = getNormalizedMode(activeTab);
    if (mode === 'diff' || mode === 'table') return;

    const nextWrap = !isWrapEnabledForTab(activeTab);
    stateStore.updateActiveTabWrap(nextWrap);
    render();
});

filesMenuButton.addEventListener('click', () => {
    captureEditorSelection();
    const isOpen = filesMenuButton.getAttribute('aria-expanded') === 'true';
    if (!isOpen) {
        closeTransientUi({ keepFilesMenu: true });
    }
    setFilesMenuOpen(!isOpen);
});

decodeMenuButton.addEventListener('click', () => {
    if (decodeMenuButton.hidden) return;

    captureEditorSelection();
    const isOpen = decodeMenuButton.getAttribute('aria-expanded') === 'true';
    if (!isOpen) {
        closeTransientUi({ keepDecodeMenu: true });
    }
    setDecodeMenuOpen(!isOpen);
});

savedTabsList.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const deleteButton = target?.closest('[data-saved-delete]');
    if (deleteButton) {
        // The list re-renders, so keep the outside-click handler from seeing a detached target.
        event.stopPropagation();
        const tab = stateStore.getSavedTabs().find((item) => item.id === deleteButton.dataset.savedDelete);
        if (!tab || !window.confirm(`Delete saved tab "${tab.title}"? This cannot be undone.`)) return;
        stateStore.deleteSavedTab(tab.id);
        renderSavedTabs();
        return;
    }

    const openButton = target?.closest('[data-saved-id]');
    if (!openButton) return;
    stateStore.reopenSavedTab(openButton.dataset.savedId);
    setFilesMenuOpen(false);
    render();
});

searchMenuButton.addEventListener('click', () => {
    const isOpen = searchMenuButton.getAttribute('aria-expanded') === 'true';
    if (!isOpen) {
        closeTransientUi({ keepSearchMenu: true, keepSearchPanel: true });
    }
    setSearchMenuOpen(!isOpen);
});

const openSearchPanel = () => {
    setSearchMenuOpen(false);
    closeTransientUi({ keepSearchPanel: true });
    setSearchPanelOpen(true);
    runSearch();
};

searchOpenButton.addEventListener('click', openSearchPanel);

findReplaceOpenButton.addEventListener('click', () => {
    setSearchMenuOpen(false);
    openFindWidget(true);
});

searchPanelClose.addEventListener('click', () => {
    setSearchPanelOpen(false);
});

searchInput.addEventListener('input', () => {
    runSearch();
});

searchCurrentTab.addEventListener('change', () => {
    runSearch();
});

searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && currentSearchMatches.length > 0) {
        event.preventDefault();
        jumpToSearchMatch(currentSearchMatches[0]);
    }
});

searchResults.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest('.search-result-item');
    if (!button) return;

    const indexRaw = button.getAttribute('data-match-index');
    const index = Number(indexRaw);
    if (!Number.isInteger(index) || index < 0 || index >= currentSearchMatches.length) return;
    jumpToSearchMatch(currentSearchMatches[index]);
});

findToggleReplace.addEventListener('click', () => {
    findState.showReplace = !findState.showReplace;
    replaceRow.hidden = !findState.showReplace;
    findToggleReplace.setAttribute('aria-expanded', String(findState.showReplace));
});

findClose.addEventListener('click', () => {
    setFindWidgetOpen(false);
});

findInput.addEventListener('input', () => {
    updateFindMatchState({ keepSelection: false });
});

findInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
        event.preventDefault();
        moveFindMatch(event.shiftKey ? -1 : 1);
    }
});

replaceInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
        event.preventDefault();
        applyReplaceOne();
    }
});

findPrevButton.addEventListener('click', () => {
    moveFindMatch(-1);
});

findNextButton.addEventListener('click', () => {
    moveFindMatch(1);
});

findMatchCase.addEventListener('click', () => {
    findState.matchCase = !findState.matchCase;
    updateFindToggleButtons();
    updateFindMatchState({ keepSelection: false });
});

findWholeWord.addEventListener('click', () => {
    findState.wholeWord = !findState.wholeWord;
    updateFindToggleButtons();
    updateFindMatchState({ keepSelection: false });
});

findUseRegex.addEventListener('click', () => {
    findState.useRegex = !findState.useRegex;
    updateFindToggleButtons();
    updateFindMatchState({ keepSelection: false });
});

replaceOne.addEventListener('click', () => {
    applyReplaceOne();
});

replaceAll.addEventListener('click', () => {
    applyReplaceAll();
});

editor.addEventListener('input', () => {
    if (!findState.isOpen) return;
    updateFindMatchState({ keepSelection: true });
});

formatJsonButton.addEventListener('click', () => {
    if (formatJsonButton.hidden || formatJsonButton.disabled) return;

    const isOpen = formatJsonButton.getAttribute('aria-expanded') === 'true';
    if (!isOpen) {
        closeTransientUi({ keepFormatMenu: true });
    }
    setFormatJsonMenuOpen(!isOpen);
});

queryButton.addEventListener('click', () => {
    if (queryButton.hidden || queryButton.disabled) return;

    const isOpen = queryButton.getAttribute('aria-expanded') === 'true';
    if (!isOpen) {
        closeTransientUi({ keepQueryPanel: true });
    }
    if (!isOpen) {
        setQueryGuideMode(false);
    }
    setQueryPanelOpen(!isOpen);
});

queryPanelClose.addEventListener('click', () => {
    setQueryPanelOpen(false);
    setQueryGuideMode(false);
});

queryGuideOpenButton.addEventListener('click', () => {
    setQueryGuideMode(true);
});

queryGuideBackButton.addEventListener('click', () => {
    setQueryGuideMode(false);
});

queryRunButton.addEventListener('click', () => {
    runQuery();
});

queryInput.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        runQuery();
    }
});

// Opens a local file in a new tab: .json in JSON mode, .csv in table mode, anything else as text,
// highlighted by extension (Markdown when the extension isn't one we highlight).
const OPEN_MODE_BY_EXT = { json: 'json', csv: 'table' };
const OPEN_LANGUAGE_BY_EXT = {
    py: 'python', java: 'java', yml: 'yaml', yaml: 'yaml',
    c: 'c', h: 'c', cpp: 'c', cc: 'c', hpp: 'c'
};

openFileButton.addEventListener('click', () => {
    openFileInput.value = '';
    openFileInput.click();
});

openFileInput.addEventListener('change', async () => {
    const file = openFileInput.files?.[0];
    if (!file) return;

    try {
        const text = await file.text();
        const ext = file.name.split('.').pop().toLowerCase();
        stateStore.addTab(text);
        stateStore.updateActiveTabLanguage(OPEN_LANGUAGE_BY_EXT[ext] || 'markdown');
        setActiveTabMode(OPEN_MODE_BY_EXT[ext] || 'text');
        setFilesMenuOpen(false);
    } catch {
        window.alert(`Could not open ${file.name}.`);
    }
});

exportLocalStorageButton.addEventListener('click', () => {
    const snapshot = stateStore.exportStateSnapshot();
    downloadBlobText(JSON.stringify(snapshot, null, 2), 'scratchpad-data.json');
    setFilesMenuOpen(false);
});

importLocalStorageButton.addEventListener('click', () => {
    importLocalStorageInput.value = '';
    importLocalStorageInput.click();
});

importLocalStorageInput.addEventListener('change', async () => {
    const file = importLocalStorageInput.files?.[0];
    if (!file) return;

    try {
        const raw = await file.text();
        const parsed = JSON.parse(raw);
        const imported = stateStore.importStateSnapshot(parsed);
        if (!imported) {
            throw new Error('Invalid data format');
        }

        render();
        setFilesMenuOpen(false);
    } catch {
        window.alert('Could not import data JSON file.');
    }
});

downloadTabButton.addEventListener('click', () => {
    const activeTab = stateStore.getActiveTab();
    if (!activeTab) return;

    const mode = getNormalizedMode(activeTab);

    const ext = getDownloadExt(activeTab);
    const title = sanitizeFileName(activeTab.title);
    const isDiffMode = mode === 'diff';
    const isTableMode = mode === 'table';
    const text = isDiffMode
        ? diffModeController.getExportText()
        : (isTableMode ? tableModeController.getExportText() : (activeTab.content || ''));
    const fileName = isDiffMode ? `${title}.${ext}` : `${title}.${ext}`;
    downloadBlobText(text, fileName);
    setFilesMenuOpen(false);
});

downloadSelectionButton.addEventListener('click', () => {
    const text = getEditorSelectionText();
    if (!text) return;

    const activeTab = stateStore.getActiveTab();
    const ext = getDownloadExt(activeTab);
    downloadBlobText(text, `${sanitizeFileName(activeTab?.title)}-selection.${ext}`);
    setFilesMenuOpen(false);
});

const applyDecodedSelection = (decoded) => {
    if (!decoded) return;

    const selection = editorController.getSelectionOffsets();
    if (selection.start === selection.end && lastSelectionRange) {
        editorController.setSelectionOffsets(lastSelectionRange.start, lastSelectionRange.end);
    }

    editorController.replaceSelectionText(decoded);
    lastSelectionRange = null;
    refreshEditorDependentUiState();
    setDecodeMenuOpen(false);
};

const applyTextTransform = (transform) => {
    if (typeof transform !== 'function') return;

    const selection = editorController.getSelectionOffsets();
    if (selection.start === selection.end && lastSelectionRange) {
        editorController.setSelectionOffsets(lastSelectionRange.start, lastSelectionRange.end);
    }

    const selected = editorController.getSelectedText();
    if (!selected) return;

    const transformed = transform(selected);
    if (typeof transformed !== 'string' || transformed === selected) {
        setDecodeMenuOpen(false);
        return;
    }

    editorController.replaceSelectionText(transformed);
    lastSelectionRange = null;
    refreshEditorDependentUiState();
    setDecodeMenuOpen(false);
};

const registerDecodeAction = (button, candidateKey) => {
    button.addEventListener('click', () => {
        applyDecodedSelection(activeDecodeCandidates[candidateKey] || '');
    });
};

registerDecodeAction(decodeUrlButton, 'url');
registerDecodeAction(decodeEscapedButton, 'escaped');
registerDecodeAction(decodeUnicodeButton, 'unicode');
registerDecodeAction(decodeJwtPayloadButton, 'jwtPayload');
registerDecodeAction(decodeJwtHeaderButton, 'jwtHeader');

transformLowercaseButton.addEventListener('click', () => {
    applyTextTransform((text) => text.toLowerCase());
});

transformUppercaseButton.addEventListener('click', () => {
    applyTextTransform((text) => text.toUpperCase());
});

transformTitlecaseButton.addEventListener('click', () => {
    applyTextTransform((text) => toTitleCase(text));
});

const applyJsonFormattingMode = (mode) => {
    const rawText = editorController.getContent();
    const result = formatJsonContent(rawText, mode);
    if (!result.changed) {
        window.alert('No valid JSON chunks found to format.');
        setFormatJsonMenuOpen(false);
        return;
    }

    const { start, end } = editorController.getSelectionOffsets();
    const nextStart = Math.min(start, result.output.length);
    const nextEnd = Math.min(end, result.output.length);
    editorController.applyTextChange(result.output, nextStart, nextEnd);
    refreshEditorDependentUiState();
    setFormatJsonMenuOpen(false);
};

formatJsonPrettyButton.addEventListener('click', () => {
    applyJsonFormattingMode('pretty');
});

formatJsonMinifiedButton.addEventListener('click', () => {
    applyJsonFormattingMode('minified');
});

const refreshDecodeState = () => {
    const mode = getNormalizedMode(stateStore.getActiveTab());
    if (mode === 'diff' || mode === 'table') {
        refreshEditorDependentUiState({ refreshFind: false });
        return;
    }

    captureEditorSelection();
    refreshEditorDependentUiState();
};

editor.addEventListener('select', refreshDecodeState);
editor.addEventListener('keyup', refreshDecodeState);
editor.addEventListener('mouseup', refreshDecodeState);

document.addEventListener('mousedown', preserveSelectionForChangeMenu);

/* ---------- editor context menu ---------- */

const editorMenu = new ContextMenu();

// Mirrors a sidebar submenu by clicking its (hidden) buttons, so show/hide rules live in one place.
const mirrorSubmenu = (submenu) => [...submenu.querySelectorAll('button')]
    .filter((button) => !button.hidden)
    .map((button) => ({ label: button.textContent.trim(), run: () => button.click() }));

// execCommand goes through the textarea's own beforeinput/input path, so the image-mention
// guard and undo history behave exactly like the keyboard shortcuts.
const runEditorCommand = (command, value) => {
    editor.focus({ preventScroll: true });
    document.execCommand(command, false, value);
};

const buildEditorMenuItems = () => {
    const { start, end } = editorController.getSelectionOffsets();
    const hasSelection = start !== end;
    const readOnly = editor.readOnly;
    const items = [
        // No selection: copy/cut the whole line, same as Ctrl+C / Ctrl+X.
        {
            label: 'Cut', kbd: keyLabel('Ctrl+X'), disabled: readOnly,
            run: () => (hasSelection ? runEditorCommand('cut') : editorController.handleCopyOrCutLine(true))
        },
        {
            label: 'Copy', kbd: keyLabel('Ctrl+C'),
            run: () => (hasSelection ? runEditorCommand('copy') : editorController.handleCopyOrCutLine(false))
        },
        {
            label: 'Paste', kbd: keyLabel('Ctrl+V'), disabled: readOnly || !navigator.clipboard?.readText,
            run: () => navigator.clipboard.readText()
                .then((text) => text && runEditorCommand('insertText', text))
                .catch(() => {})
        },
        { label: 'Select all', kbd: keyLabel('Ctrl+A'), run: () => editor.select() },
        null,
        { label: 'Find', kbd: keyLabel('Ctrl+F'), run: () => openFindWidget(false) },
        { label: 'Find and Replace', kbd: IS_MAC ? '⌥⌘F' : 'Ctrl+H', run: () => openFindWidget(true) }
    ];

    const extras = [];
    if (!decodeMenuButton.hidden) extras.push({ label: 'Change', children: mirrorSubmenu(decodeSubmenu) });
    if (!formatJsonButton.hidden) extras.push({ label: 'Format JSON', children: mirrorSubmenu(formatJsonSubmenu) });
    if (hasSelection) extras.push({ label: 'Download selection', run: () => downloadSelectionButton.click() });
    return extras.length ? [...items, null, ...extras] : items;
};

editor.parentElement.addEventListener('contextmenu', (event) => {
    if (!TEXT_MODES.has(getNormalizedMode(stateStore.getActiveTab()))) return;
    event.preventDefault();
    closeTransientUi({ keepQueryPanel: true, keepSearchPanel: true, keepFindWidget: true });

    let { clientX: x, clientY: y } = event;
    const { start, end } = editorController.getSelectionOffsets();
    if (event.target === editor) {
        // Menu key / Shift+F10: the textarea is focused, so open at the caret.
        ({ x, y } = editorView.clientPointOf(end));
    } else {
        // Like most editors: right-clicking outside the selection moves the caret there.
        const offset = editorView.hitTest(x, y);
        if (offset < start || offset > end) editorController.setSelectionOffsets(offset);
    }
    refreshDecodeState();

    editorMenu.open(x, y, buildEditorMenuItems(), {
        onClose: ({ restoreFocus }) => restoreFocus && editor.focus({ preventScroll: true })
    });
});

document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    if (target.closest('.left-panel')) return;
    closeTransientUi({ keepQueryPanel: true, keepSearchPanel: true, keepFindWidget: true });
});

window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        closeTransientUi();
    }
});

window.addEventListener('keydown', (event) => {
    const activeElement = document.activeElement;
    const isMainEditorFocused = activeElement === editor;

    // macOS reserves ⌘H (hide app), so Replace is ⌥⌘F there, like VS Code. Uses code: ⌥ changes event.key.
    if (IS_MAC && event.metaKey && event.altKey && event.code === 'KeyF') {
        event.preventDefault();
        openFindWidget(true);
        return;
    }

    if (isMod(event) && !event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        openFindWidget(false);
        return;
    }

    if (isMod(event) && !event.shiftKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        openSearchPanel();
        return;
    }

    if (isMod(event) && !event.shiftKey && event.key.toLowerCase() === 'h') {
        event.preventDefault();
        openFindWidget(true);
        return;
    }

    if (isMod(event) && !event.shiftKey && event.key.toLowerCase() === 'z') {
        if (!isMainEditorFocused) return;
        event.preventDefault();
        editorController.undo();
        refreshEditorDependentUiState({ refreshFind: true, refreshSearch: true });
        return;
    }

    // Ctrl+Y, plus ⌘⇧Z / Ctrl+Shift+Z (the Mac convention; ⌘Y is History in Mac browsers).
    const key = event.key.toLowerCase();
    if (isMod(event) && ((key === 'y' && !event.shiftKey) || (key === 'z' && event.shiftKey))) {
        if (!isMainEditorFocused) return;
        event.preventDefault();
        editorController.redo();
        refreshEditorDependentUiState({ refreshFind: true, refreshSearch: true });
        return;
    }

    if (isMod(event) && event.key.toLowerCase() === 't') {
        event.preventDefault();
        stateStore.addTab();
        render();
    }

    if (isMod(event) && event.key.toLowerCase() === 'w') {
        event.preventDefault();
        const activeTab = stateStore.getActiveTab();
        if (!activeTab) return;

        requestCloseTab(activeTab.id);
    }
});

stateStore.onExternalUpdate(() => {
    render();
});

window.addEventListener('resize', () => {
    lineNumbersManager.scheduleRenderViewport();
    statusBarManager.scheduleUpdate();
});

window.addEventListener('beforeunload', () => {
    stateStore.flushSave();
});

const initializeApp = async () => {
    await stateStore.ready;
    refreshEditorDependentUiState();
    stateStore.saveImmediate();
    render();
};

initializeApp();

const hideAppLoader = () => {
    if (!appLoader) return;
    appLoader.classList.add('is-hidden');
};

if (document.readyState === 'complete') {
    hideAppLoader();
} else {
    window.addEventListener('load', hideAppLoader, { once: true });
}


