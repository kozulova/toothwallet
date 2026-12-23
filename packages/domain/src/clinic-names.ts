/**
 * For finding the same clinic written differently. Ignores letter case, accents, spaces and
 * punctuation: "Smile Clinic", "SmileClinic" and "smile-clinic" are the same.
 */
export const comparableName = (name: string): string =>
  name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
