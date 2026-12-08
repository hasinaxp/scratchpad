export const TAB_INDENT = '    ';

export const countLines = (text) => {
    if (!text || text.length === 0) return 1;

    let count = 1;
    for (let i = 0; i < text.length; i += 1) {
        if (text[i] === '\n') count += 1;
    }
    return count;
};

export const deriveTabTitle = (content, fallbackNumber = 1) => {
    const line = (content || '').split('\n').find((part) => part.trim().length > 0) || '';
    const compact = line.replace(/\s+/g, ' ').trim();
    if (!compact) return `Tab ${fallbackNumber}`;

    const maxLength = 26;
    return compact.length > maxLength ? `${compact.slice(0, maxLength - 1)}...` : compact;
};

export const createTabId = () => `tab-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

export const escapeHtml = (text) => `${text || ''}`
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

export const escapeRegExp = (text) => `${text || ''}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const IS_MAC = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform || globalThis.navigator?.userAgent || '');

// The primary shortcut modifier: ⌘ on Mac, Ctrl elsewhere. Strict on purpose: on macOS,
// Ctrl+A/E/D/K are built-in text-editing keys, so Ctrl must not also fire app shortcuts.
export const isMod = (event) => (IS_MAC ? event.metaKey : event.ctrlKey);

// 'Ctrl+Shift+K' -> '⇧⌘K' on Mac (Apple's ⌥⇧⌘ order); unchanged elsewhere. Works inside longer text too.
export const keyLabel = (text, mac = IS_MAC) => (mac
    ? `${text}`.replace(/(?:(?:Ctrl|Alt|Shift)\+)+/g, (mods) => (
        (mods.includes('Alt') ? '⌥' : '') + (mods.includes('Shift') ? '⇧' : '') + (mods.includes('Ctrl') ? '⌘' : '')
    ))
    : `${text}`);
