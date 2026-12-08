// A right-click menu built from a plain item list each time it opens.
// Item: { label, kbd?, disabled?, run?, children? } or null for a divider.
// Items with `children` open a flyout to the right (hover, click, or ArrowRight).
export class ContextMenu {
    constructor() {
        this.root = null;
        this.onClose = null;

        // Capture phase so we see the press before anything else can stop it.
        window.addEventListener('mousedown', (event) => {
            if (this.root && !this.root.contains(event.target)) this.close();
        }, true);
        window.addEventListener('blur', () => this.close());
        window.addEventListener('resize', () => this.close());
    }

    open(x, y, items, { onClose = null } = {}) {
        this.close();
        this.onClose = onClose;
        this.root = this.build(items);
        document.body.append(this.root);
        this.place(this.root, x, y);
        this.root.querySelector('button:not(:disabled)')?.focus();
    }

    close({ restoreFocus = false } = {}) {
        if (!this.root) return;
        this.root.remove();
        this.root = null;
        const onClose = this.onClose;
        this.onClose = null;
        onClose?.({ restoreFocus });
    }

    build(items) {
        const menu = document.createElement('div');
        menu.className = 'table-menu context-menu';
        menu.setAttribute('role', 'menu');
        // Keep focus (and the text selection) in the editor while clicking items.
        menu.addEventListener('mousedown', (event) => event.preventDefault());
        menu.addEventListener('keydown', (event) => this.onKey(event));

        items.forEach((item) => {
            if (!item) {
                menu.append(document.createElement('hr'));
                return;
            }
            const button = document.createElement('button');
            button.type = 'button';
            button.setAttribute('role', 'menuitem');
            button.disabled = Boolean(item.disabled);
            const label = document.createElement('span');
            label.textContent = item.label;
            const kbd = document.createElement('kbd');
            kbd.textContent = item.children ? '▸' : (item.kbd || '');
            button.append(label, kbd);

            if (item.children) {
                const wrap = document.createElement('div');
                wrap.className = 'context-menu-parent';
                const sub = this.build(item.children);
                sub.hidden = true;
                button.setAttribute('aria-haspopup', 'menu');
                const show = () => this.openSub(wrap, button, sub);
                button.addEventListener('mouseenter', show);
                button.addEventListener('click', show);
                wrap.append(button, sub);
                menu.append(wrap);
            } else {
                button.addEventListener('mouseenter', () => this.closeSubs(menu));
                button.addEventListener('click', () => {
                    this.close({ restoreFocus: true });
                    item.run?.();
                });
                menu.append(button);
            }
        });
        return menu;
    }

    openSub(wrap, button, sub) {
        const parent = wrap.parentElement;
        this.closeSubs(parent, sub);
        if (!sub.hidden) return;
        sub.hidden = false;
        const box = button.getBoundingClientRect();
        this.place(sub, box.right - 2, box.top - 5, box.left);
    }

    closeSubs(menu, except = null) {
        menu.querySelectorAll(':scope > .context-menu-parent > .context-menu').forEach((sub) => {
            if (sub !== except) sub.hidden = true;
        });
    }

    // Keeps the menu on screen; flyouts flip to the left of their parent when there's no room.
    place(el, x, y, flipX = null) {
        const { width, height } = el.getBoundingClientRect();
        const left = x + width > window.innerWidth - 4 && flipX !== null ? flipX - width + 2 : x;
        el.style.left = `${Math.max(4, Math.min(left, window.innerWidth - width - 4))}px`;
        el.style.top = `${Math.max(4, Math.min(y, window.innerHeight - height - 4))}px`;
    }

    onKey(event) {
        const menu = event.currentTarget;
        const items = [...menu.querySelectorAll(':scope > button, :scope > .context-menu-parent > button')]
            .filter((button) => !button.disabled);
        const index = items.indexOf(document.activeElement);
        const sub = document.activeElement?.nextElementSibling;

        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            const step = event.key === 'ArrowDown' ? 1 : -1;
            this.closeSubs(menu);
            items[(index + step + items.length) % items.length]?.focus();
        } else if (event.key === 'ArrowRight' && sub?.classList.contains('context-menu')) {
            document.activeElement.click();
            sub.querySelector('button:not(:disabled)')?.focus();
        } else if ((event.key === 'ArrowLeft' || event.key === 'Escape') && menu !== this.root) {
            menu.hidden = true;
            menu.previousElementSibling.focus();
        } else if (event.key === 'Escape' || event.key === 'Tab') {
            this.close({ restoreFocus: true });
        } else {
            return;
        }
        event.preventDefault();
        // Nested menus sit inside their parent; stop so only the innermost handles the key.
        event.stopPropagation();
    }
}
