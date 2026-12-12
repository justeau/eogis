/**
 * Fallback for browsers without the File System Access API (Firefox, Safari):
 * open through <input type=file>, save = download a copy.
 */
import { ACCEPT_ALL } from '../../core/fileTypes';

export const id = 'download';

export const isSupported = () => true;

/** @returns {Promise<{file: File, ref: object} | null>} */
export function open() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = ACCEPT_ALL;
    input.style.display = 'none';
    const done = (value) => {
      input.remove();
      resolve(value);
    };
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      done(file ? { file, ref: { provider: id } } : null);
    });
    input.addEventListener('cancel', () => done(null));
    document.body.appendChild(input);
    input.click();
  });
}

export function saveAs(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return Promise.resolve({ provider: id, name });
}

export const write = (ref, blob) => saveAs(ref.name, blob);
