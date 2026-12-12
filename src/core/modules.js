import { FileText, Table2, Presentation, Map } from 'lucide-react';

/**
 * The four modules. `implemented` flips to true as each milestone lands;
 * until then the module opens text-based files in the provisional text editor.
 */
export const MODULES = {
  doc: {
    id: 'doc',
    path: '/doc',
    icon: FileText,
    color: 'text-mod-doc',
    bg: 'bg-mod-doc',
    defaultExt: 'odt',
    mime: 'application/vnd.oasis.opendocument.text',
    milestone: 'M1',
  },
  sheet: {
    id: 'sheet',
    path: '/sheet',
    icon: Table2,
    color: 'text-mod-sheet',
    bg: 'bg-mod-sheet',
    defaultExt: 'ods',
    mime: 'application/vnd.oasis.opendocument.spreadsheet',
    milestone: 'M2',
  },
  slides: {
    id: 'slides',
    path: '/slides',
    icon: Presentation,
    color: 'text-mod-slides',
    bg: 'bg-mod-slides',
    defaultExt: 'odp',
    mime: 'application/vnd.oasis.opendocument.presentation',
    milestone: 'M4',
  },
  map: {
    id: 'map',
    path: '/map',
    icon: Map,
    color: 'text-mod-map',
    bg: 'bg-mod-map',
    defaultExt: 'geojson',
    mime: 'application/geo+json',
    milestone: 'M3',
  },
};

export const MODULE_ORDER = ['doc', 'sheet', 'slides', 'map'];
