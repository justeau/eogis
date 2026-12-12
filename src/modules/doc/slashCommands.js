/**
 * "/" at the start of an empty line opens a menu of blocks to insert.
 * The menu itself is React (SlashMenu.jsx); this extension feeds it through slashStore.
 */
import { Extension } from '@tiptap/core';
import Suggestion from '@tiptap/suggestion';
import { PluginKey } from '@tiptap/pm/state';
import { create } from 'zustand';

export const useSlashStore = create(() => ({ open: false, items: [], index: 0, rect: null, command: null }));

const slashKey = new PluginKey('slashCommands');

export const SlashCommands = Extension.create({
  name: 'slashCommands',

  addOptions() {
    // getItems(query) → [{ id, label, icon, run(editor) }]; provided by the editor component (it knows the language).
    return { getItems: () => [] };
  },

  addProseMirrorPlugins() {
    const getItems = this.options.getItems;
    return [
      Suggestion({
        editor: this.editor,
        pluginKey: slashKey,
        char: '/',
        startOfLine: true,
        allowSpaces: false,
        items: ({ query }) => getItems(query),
        command: ({ editor, range, props }) => {
          editor.chain().focus().deleteRange(range).run();
          props.run(editor);
        },
        render: () => {
          const sync = (props) =>
            useSlashStore.setState((s) => ({
              open: props.items.length > 0,
              items: props.items,
              index: Math.min(s.index, Math.max(0, props.items.length - 1)),
              rect: props.clientRect?.() ?? null,
              command: props.command,
            }));
          return {
            onStart: (props) => {
              useSlashStore.setState({ index: 0 });
              sync(props);
            },
            onUpdate: sync,
            onKeyDown: ({ event }) => {
              const s = useSlashStore.getState();
              if (!s.open) return false;
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                const d = event.key === 'ArrowDown' ? 1 : -1;
                useSlashStore.setState({ index: (s.index + d + s.items.length) % s.items.length });
                return true;
              }
              if (event.key === 'Enter' || event.key === 'Tab') {
                const item = s.items[s.index];
                if (item) s.command(item);
                return true;
              }
              if (event.key === 'Escape') {
                useSlashStore.setState({ open: false });
                return true;
              }
              return false;
            },
            onExit: () => useSlashStore.setState({ open: false, items: [], rect: null, command: null }),
          };
        },
      }),
    ];
  },
});
