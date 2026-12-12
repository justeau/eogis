/** Objects placed on a sheet: charts drawn from cells, and pictures (images, maps) shown as they are. */
export const isPicture = (o) => o?.type === 'image' || o?.type === 'map';
