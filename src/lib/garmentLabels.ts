/**
 * Natural-language prompts for the zero-shot garment tagger, and helpers to map the
 * model's answers back to taxonomy ids. Depends on the taxonomy types only.
 */
import type { Fabric, GarmentCategory } from '../types/taxonomy';

/**
 * Prompt for each category, phrased the way image-captions are written.
 *
 * @remarks Indian garments carry a short explanation because CLIP-style models know
 * the English description better than the transliterated name. The tagger wraps each
 * prompt as "This is a photo of {prompt}.".
 */
export const CATEGORY_PROMPTS: Record<GarmentCategory, string> = {
  kurta: 'a kurta, a long Indian tunic shirt',
  kurti: "a kurti, a short Indian women's tunic top",
  palazzo: 'palazzo pants, wide-leg flowing trousers',
  saree: 'a saree, a draped Indian sari',
  blouse: 'a saree blouse, a fitted cropped top',
  lehenga: 'a lehenga, a long flared embroidered Indian skirt',
  dupatta: 'a dupatta or stole, a long scarf',
  co_ord_set: 'a matching co-ord set with a top and bottom',
  overshirt: 'an overshirt, a heavy shirt jacket',
  shirt: 'a collared button-up shirt',
  t_shirt: 'a t-shirt',
  jeans: 'a pair of blue denim jeans',
  chinos: 'a pair of chino trousers',
  trousers: 'a pair of formal trousers',
  dress: 'a dress',
  jacket: 'a jacket',
  sneakers: 'a pair of sneakers',
  loafers: 'a pair of loafers',
  kolhapuris: 'a pair of kolhapuri flat leather sandals',
  juttis: 'a pair of embroidered jutti mojari shoes',
  sandals: 'a pair of sandals',
};

/** Prompt for each fabric. */
export const FABRIC_PROMPTS: Record<Fabric, string> = {
  cotton: 'a soft cotton fabric',
  linen: 'a textured linen fabric',
  silk: 'a shiny silk fabric',
  denim: 'a thick denim fabric',
  synthetic: 'a smooth synthetic polyester fabric',
  wool: 'a warm wool knit fabric',
};

/**
 * One tagger suggestion.
 *
 * @remarks `score` is the model's probability for this label, 0 to 1.
 */
export interface Ranked<T extends string> {
  /** Taxonomy id. */
  id: T;
  /** Probability, 0 to 1. */
  score: number;
}

/**
 * Maps raw classifier output back to taxonomy ids, best first.
 *
 * @param prompts - The id-to-prompt table that was sent to the classifier.
 * @param scored - The classifier's `{ label, score }` list in any order.
 * @param limit - Maximum suggestions to return (default all).
 * @returns Suggestions sorted by descending score; unknown labels are dropped.
 */
export function rankLabels<T extends string>(
  prompts: Record<T, string>,
  scored: ReadonlyArray<{ label: string; score: number }>,
  limit = Number.POSITIVE_INFINITY,
): Ranked<T>[] {
  const byPrompt = new Map<string, T>();
  for (const id of Object.keys(prompts) as T[]) byPrompt.set(prompts[id], id);
  const out: Ranked<T>[] = [];
  for (const entry of scored) {
    const id = byPrompt.get(entry.label);
    if (id !== undefined) out.push({ id, score: entry.score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}
