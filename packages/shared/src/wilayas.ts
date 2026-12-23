export interface WilayaInfo { code: number; name: string; lat: number; lng: number }

/** Codes 1 to 58. Coordinates are the wilaya capital, rounded; they are only used to rank bakeries by distance. */
const rows: [string, number, number][] = [
  ['Adrar', 27.87, -0.29], ['Chlef', 36.17, 1.33], ['Laghouat', 33.8, 2.87], ['Oum El Bouaghi', 35.88, 7.11],
  ['Batna', 35.56, 6.17], ['Béjaïa', 36.75, 5.06], ['Biskra', 34.85, 5.73], ['Béchar', 31.62, -2.22],
  ['Blida', 36.47, 2.83], ['Bouira', 36.37, 3.9], ['Tamanrasset', 22.79, 5.52], ['Tébessa', 35.4, 8.12],
  ['Tlemcen', 34.88, -1.31], ['Tiaret', 35.37, 1.32], ['Tizi Ouzou', 36.72, 4.05], ['Algiers', 36.75, 3.06],
  ['Djelfa', 34.67, 3.25], ['Jijel', 36.82, 5.77], ['Sétif', 36.19, 5.41], ['Saïda', 34.83, 0.15],
  ['Skikda', 36.88, 6.91], ['Sidi Bel Abbès', 35.19, -0.63], ['Annaba', 36.9, 7.77], ['Guelma', 36.46, 7.43],
  ['Constantine', 36.37, 6.61], ['Médéa', 36.26, 2.75], ['Mostaganem', 35.93, 0.09], ["M'Sila", 35.71, 4.54],
  ['Mascara', 35.4, 0.14], ['Ouargla', 31.95, 5.33], ['Oran', 35.7, -0.63], ['El Bayadh', 33.68, 1.02],
  ['Illizi', 26.48, 8.47], ['Bordj Bou Arréridj', 36.07, 4.76], ['Boumerdès', 36.77, 3.48], ['El Tarf', 36.77, 8.31],
  ['Tindouf', 27.67, -8.15], ['Tissemsilt', 35.61, 1.81], ['El Oued', 33.37, 6.86], ['Khenchela', 35.44, 7.14],
  ['Souk Ahras', 36.29, 7.95], ['Tipaza', 36.59, 2.45], ['Mila', 36.45, 6.26], ['Aïn Defla', 36.26, 1.97],
  ['Naâma', 33.27, -0.31], ['Aïn Témouchent', 35.3, -1.14], ['Ghardaïa', 32.49, 3.67], ['Relizane', 35.74, 0.56],
  ['Timimoun', 29.26, 0.23], ['Bordj Badji Mokhtar', 21.33, 0.95], ['Ouled Djellal', 34.42, 5.06], ['Béni Abbès', 30.13, -2.17],
  ['In Salah', 27.2, 2.48], ['In Guezzam', 19.57, 5.77], ['Touggourt', 33.1, 6.06], ['Djanet', 24.55, 9.48],
  ["El M'Ghair", 33.95, 5.92], ['El Meniaa', 30.58, 2.88],
];

export const WILAYAS: WilayaInfo[] = rows.map(([name, lat, lng], index) => ({ code: index + 1, name, lat, lng }));
export const wilayaName = (code: number | null | undefined) => WILAYAS[(code ?? 0) - 1]?.name ?? 'Algeria';

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
}
