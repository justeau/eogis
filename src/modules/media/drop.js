/** Library media dragged from the media panel onto a document. */
const TYPE = 'application/x-eogis-media';

export const mediaDrop = {
  TYPE,
  /** During dragover: is a library item being dragged? */
  accepts: (e) => [...(e.dataTransfer?.types || [])].includes(TYPE),
  /** On drop: { src, width, height, label, color, id } or null. */
  read(e) {
    const raw = e.dataTransfer?.getData(TYPE);
    if (!raw) return null;
    try {
      const m = JSON.parse(raw);
      return /^data:image\/svg\+xml;base64,/.test(m.src) && m.width > 0 && m.height > 0 ? m : null;
    } catch {
      return null;
    }
  },
};
