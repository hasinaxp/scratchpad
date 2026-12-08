import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keyLabel, isMod } from '../src/utils.js';

test('keyLabel turns Ctrl/Alt/Shift into Mac symbols in Apple order', () => {
    assert.equal(keyLabel('Ctrl+X', true), '⌘X');
    assert.equal(keyLabel('Ctrl+Shift+K', true), '⇧⌘K');
    assert.equal(keyLabel('Ctrl+Alt+F', true), '⌥⌘F');
    assert.equal(keyLabel('Undo (Ctrl+Z)', true), 'Undo (⌘Z)');
    assert.equal(keyLabel('Ctrl+X', false), 'Ctrl+X');
    assert.equal(keyLabel('', true), '');
});

test('isMod is Ctrl off Mac (Node has no Mac platform string here)', () => {
    assert.equal(isMod({ ctrlKey: true, metaKey: false }), !isMod({ ctrlKey: false, metaKey: true }));
});
