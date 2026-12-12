import { NodeViewWrapper } from '@tiptap/react';
import { Pencil } from 'lucide-react';
import { useT } from '../../i18n/I18nProvider';
import { useEmbedStore } from './embedStore';
import './embeds.css';

/** A map block in the editor: its image; double-click or the button to edit the map. */
export function MapEmbedView({ node, editor, getPos, selected }) {
  const { t } = useT();
  const { src, alt, data } = node.attrs;
  const edit = () => data && useEmbedStore.getState().editMap(editor, getPos(), node.attrs);
  return (
    <NodeViewWrapper as="figure" className={`eogis-map ${selected ? 'is-selected' : ''}`} data-drag-handle="">
      <img src={src} alt={alt} draggable={false} onDoubleClick={edit} />
      {data && editor.isEditable && (
        <button type="button" className="eogis-map-edit" onClick={edit} contentEditable={false}>
          <Pencil size={14} aria-hidden />
          {t('embed.map.edit')}
        </button>
      )}
    </NodeViewWrapper>
  );
}
