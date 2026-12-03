import { describe, expect, it } from "vitest";
import {
  brightness,
  confidentWords,
  grey,
  judge,
  sharpness,
  workingSize,
  BLURRY_BELOW,
  DARK_BELOW,
} from "./rules";

const flat = (w: number, h: number, value: number) => new Float32Array(w * h).fill(value);

const checkerboard = (w: number, h: number, size = 4) => {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      out[y * w + x] = (Math.floor(x / size) + Math.floor(y / size)) % 2 ? 220 : 40;
  return out;
};

const sharp = { brightness: 120, sharpness: 300 };

describe("judge (R33, #407)", () => {
  it("passes a clear face photo with one face, and an ID photo with readable text", () => {
    expect(judge("face", { ...sharp, faces: 1 })).toEqual({ result: "passed" });
    expect(judge("id", { ...sharp, words: 8 })).toEqual({ result: "passed" });
  });

  it("refuses a dark or blurry photo of either kind, before looking for a face or text", () => {
    expect(judge("face", { brightness: DARK_BELOW - 1, sharpness: 300, faces: 1 })).toEqual({
      result: "failed",
      problem: "dark",
    });
    expect(judge("id", { brightness: 120, sharpness: BLURRY_BELOW - 1, words: 8 })).toEqual({
      result: "failed",
      problem: "blurry",
    });
  });

  it("refuses a face photo with no face or more than one", () => {
    expect(judge("face", { ...sharp, faces: 0 })).toMatchObject({ problem: "no_face" });
    expect(judge("face", sharp)).toMatchObject({ problem: "no_face" });
    expect(judge("face", { ...sharp, faces: 2 })).toMatchObject({ problem: "many_faces" });
  });

  it("refuses an ID photo with fewer than three confident words, and ignores faces on it", () => {
    expect(judge("id", { ...sharp, words: 2 })).toMatchObject({ problem: "no_text" });
    expect(judge("id", { ...sharp, words: 3, faces: 0 })).toEqual({ result: "passed" });
  });
});

describe("measures", () => {
  it("reads light from RGBA pixels", () => {
    expect(brightness(grey([0, 0, 0, 255, 255, 255, 255, 255]))).toBeCloseTo(127.5, 0);
    expect(brightness(grey([10, 10, 10, 255]))).toBeLessThan(DARK_BELOW);
  });

  it("finds no edges in a flat photo and strong edges in a sharp pattern", () => {
    expect(sharpness(flat(40, 30, 128), 40, 30)).toBe(0);
    expect(sharpness(checkerboard(40, 30), 40, 30)).toBeGreaterThan(BLURRY_BELOW * 100);
    expect(sharpness(flat(2, 2, 128), 2, 2)).toBe(0);
  });

  it("counts words the reader is sure of, with three or more letters or digits", () => {
    expect(
      confidentWords([
        { text: "JAMHURI", confidence: 91 },
        { text: "TANZANIA", confidence: 88 },
        { text: "19900101", confidence: 70 },
        { text: "YA", confidence: 95 },
        { text: "~|.", confidence: 90 },
        { text: "MUUNGANO", confidence: 30 },
      ]),
    ).toBe(3);
  });

  it("scales a photo down to the working size, never up", () => {
    expect(workingSize(4000, 3000)).toEqual({ width: 400, height: 300 });
    expect(workingSize(300, 600)).toEqual({ width: 200, height: 400 });
    expect(workingSize(120, 80)).toEqual({ width: 120, height: 80 });
  });
});
