export class TabsView {
    constructor({ tabHeaders, addTabButton, onAdd, onSelect, onClose, onRename }) {
        this.tabHeaders = tabHeaders;
        this.addTabButton = addTabButton;
        this.onAdd = onAdd;
        this.onSelect = onSelect;
        this.onClose = onClose;
        this.onRename = onRename;

        this.bindEvents();
    }

    bindEvents() {
        this.tabHeaders.addEventListener('click', (event) => {
            const closeButton = event.target.closest('.tab-close');
            if (closeButton) {
                const tabHeader = closeButton.closest('.tab-header');
                if (tabHeader?.dataset.tabId) {
                    this.onClose(tabHeader.dataset.tabId);
                }
                return;
            }

            // Clicking the active tab does nothing, so the second click of a double-click
            // doesn't re-render the tab strip out from under the rename.
            const tabHeader = event.target.closest('.tab-header');
            if (tabHeader?.dataset.tabId && !tabHeader.classList.contains('active')) {
                this.onSelect(tabHeader.dataset.tabId);
            }
        });

        this.tabHeaders.addEventListener('dblclick', (event) => {
            const title = event.target.closest('.tab-title');
            const tabId = title?.closest('.tab-header')?.dataset.tabId;
            if (tabId) this.startRename(title, tabId);
        });

        this.addTabButton.addEventListener('click', this.onAdd);

        this.addTabButton.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                this.onAdd();
            }
        });
    }

    render(tabs, activeTabId) {
        this.tabHeaders.querySelectorAll('.tab-header').forEach((node) => node.remove());

        tabs.forEach((tab) => {
            const tabHeader = document.createElement('div');
            tabHeader.className = `tab-header${tab.id === activeTabId ? ' active' : ''}`;
            tabHeader.dataset.tabId = tab.id;
            tabHeader.setAttribute('role', 'tab');
            tabHeader.setAttribute('aria-selected', String(tab.id === activeTabId));
            tabHeader.title = tab.title;

            const title = document.createElement('span');
            title.className = 'tab-title';
            title.textContent = tab.title;

            const close = document.createElement('button');
            close.type = 'button';
            close.className = 'tab-close';
            close.setAttribute('aria-label', `Close ${tab.title}`);
            close.textContent = '×';

            tabHeader.append(title, close);
            this.tabHeaders.insertBefore(tabHeader, this.addTabButton);
        });
    }

    // Swaps the title for an input: Enter or blur saves, Escape cancels.
    startRename(titleEl, tabId) {
        const input = document.createElement('input');
        input.className = 'tab-title-input';
        input.value = titleEl.textContent;
        input.setAttribute('aria-label', 'Tab name');
        input.spellcheck = false;

        let done = false;
        const finish = (save) => {
            if (done) return;
            done = true;
            if (save && input.value.trim() !== titleEl.textContent) {
                this.onRename(tabId, input.value);
            } else {
                input.replaceWith(titleEl);
            }
        };
        input.addEventListener('keydown', (event) => {
            event.stopPropagation();
            if (event.key === 'Enter') finish(true);
            if (event.key === 'Escape') finish(false);
        });
        input.addEventListener('blur', () => finish(true));

        titleEl.replaceWith(input);
        input.focus();
        input.select();
    }

    updateActiveTabTitle(title) {
        const activeTitle = this.tabHeaders.querySelector('.tab-header.active .tab-title');
        if (activeTitle) {
            activeTitle.textContent = title;
        }
    }
}
