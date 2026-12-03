/**
 * The photo checks on ID and photos (S05, R33, decided 2 Dec 2026 in #407). The detectors measure; these rules decide.
 * A check that fails tells the member why and asks for a retake. It never rejects an application.
 */

export type PhotoKind = "face" | "id";

export type CheckProblem = "dark" | "blurry" | "no_face" | "many_faces" | "no_text";

export type PhotoVerdict = { result: "passed" } | { result: "failed"; problem: CheckProblem };

/** What the detectors found. `faces` is only measured on a face photo, `words` only on an ID photo. */
export type PhotoMeasures = {
  brightness: number;
  sharpness: number;
  faces?: number;
  words?: number;
};

/** Average light, 0 to 255, below which the photo is too dark to read. */
export const DARK_BELOW = 45;
/** Edge strength (variance of the Laplacian on the working image) below which the photo is too blurry. */
export const BLURRY_BELOW = 12;
/** The text reader must find at least this many confident words on an ID photo. */
export const WORDS_AT_LEAST = 3;
/** A word counts when the reader is at least this sure of it, out of 100. */
export const WORD_CONFIDENCE = 50;
/** The longest side of the working image the measures are taken on, so the limits mean the same for any camera. */
export const WORKING_SIZE = 400;

/** Too dark or too blurry, which needs no detector, so it is told before the detectors load. */
export function lightProblem(
  m: Pick<PhotoMeasures, "brightness" | "sharpness">,
): CheckProblem | null {
  if (m.brightness < DARK_BELOW) return "dark";
  if (m.sharpness < BLURRY_BELOW) return "blurry";
  return null;
}

export function judge(kind: PhotoKind, m: PhotoMeasures): PhotoVerdict {
  const fail = (problem: CheckProblem): PhotoVerdict => ({ result: "failed", problem });
  const light = lightProblem(m);
  if (light) return fail(light);
  if (kind === "face") {
    if (!m.faces) return fail("no_face");
    if (m.faces > 1) return fail("many_faces");
  } else if ((m.words ?? 0) < WORDS_AT_LEAST) return fail("no_text");
  return { result: "passed" };
}

/** Grey level of each pixel from RGBA bytes, with the usual weights for how bright each colour looks. */
export function grey(rgba: ArrayLike<number>): Float32Array {
  const out = new Float32Array(Math.floor(rgba.length / 4));
  for (let i = 0; i < out.length; i++)
    out[i] = 0.299 * rgba[i * 4]! + 0.587 * rgba[i * 4 + 1]! + 0.114 * rgba[i * 4 + 2]!;
  return out;
}

export function brightness(greys: Float32Array): number {
  let sum = 0;
  for (const g of greys) sum += g;
  return greys.length ? sum / greys.length : 0;
}

/** Variance of the 4-neighbour Laplacian over the inner pixels: low when there are no sharp edges. */
export function sharpness(greys: Float32Array, width: number, height: number): number {
  if (width < 3 || height < 3) return 0;
  let sum = 0;
  let squares = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const lap =
        greys[i - 1]! + greys[i + 1]! + greys[i - width]! + greys[i + width]! - 4 * greys[i]!;
      sum += lap;
      squares += lap * lap;
      n++;
    }
  const mean = sum / n;
  return squares / n - mean * mean;
}

/** Counts the words the text reader is sure of, ignoring single letters and stray marks. */
export function confidentWords(words: readonly { text: string; confidence: number }[]): number {
  return words.filter(
    (w) => w.confidence >= WORD_CONFIDENCE && (w.text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 3,
  ).length;
}

/** Scales a photo's size so its longest side is at most WORKING_SIZE, keeping its shape. */
export function workingSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, WORKING_SIZE / Math.max(width, height, 1));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
