import { Platform } from "react-native";
import {
  brightness,
  confidentWords,
  grey,
  judge,
  lightProblem,
  sharpness,
  workingSize,
  type PhotoKind,
  type PhotoVerdict,
} from "./rules";

/** A check that could not run (no browser canvas, a detector failed to load, too slow): the member may still send. */
export type PhotoCheck = PhotoVerdict | { result: "skipped" };

/** Served by the member app itself; scripts/copy-photo-checks.mjs puts the files there. */
const BASE = "/photo-checks";
/** Loading the detectors on a slow connection and running them must finish within this, or the check is skipped. */
const TIME_LIMIT_MS = 90_000;
/** The text reader works on a larger image than the other measures, because ID text is small. */
const READING_SIZE = 1600;

type Face = { probability?: number[] | Float32Array };
type FaceModel = { estimateFaces: (input: HTMLCanvasElement, flip: boolean) => Promise<Face[]> };
type TextWord = { text: string; confidence: number };
type TextPage = {
  blocks: { paragraphs: { lines: { words: TextWord[] }[] }[] }[] | null;
};
type TextReader = {
  recognize: (
    image: HTMLCanvasElement,
    options: { rotateAuto: boolean },
    output: { blocks: boolean; text: boolean },
  ) => Promise<{ data: TextPage }>;
};
type Globals = typeof globalThis & {
  tf?: { setBackend: (name: string) => Promise<boolean>; ready: () => Promise<void> };
  blazeface?: { load: (config: { modelUrl: string; maxFaces: number }) => Promise<FaceModel> };
  Tesseract?: {
    createWorker: (
      lang: string,
      oem: number,
      options: { workerPath: string; corePath: string; langPath: string },
    ) => Promise<TextReader>;
  };
};

const scripts = new Map<string, Promise<void>>();

function loadScript(path: string): Promise<void> {
  let loading = scripts.get(path);
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const tag = document.createElement("script");
      tag.src = `${BASE}/${path}`;
      tag.async = false;
      tag.onload = () => resolve();
      tag.onerror = () => {
        scripts.delete(path);
        tag.remove();
        reject(new Error(`could not load ${path}`));
      };
      document.head.appendChild(tag);
    });
    scripts.set(path, loading);
  }
  return loading;
}

let faceModel: Promise<FaceModel> | null = null;
let textReader: Promise<TextReader> | null = null;

function loadFaceModel(): Promise<FaceModel> {
  faceModel ??= (async () => {
    await loadScript("tf/tf-core.min.js");
    await Promise.all([
      loadScript("tf/tf-converter.min.js"),
      loadScript("tf/tf-backend-webgl.min.js"),
    ]);
    await loadScript("tf/blazeface.min.js");
    const g = globalThis as Globals;
    if (!g.tf || !g.blazeface) throw new Error("face detector missing");
    if (!(await g.tf.setBackend("webgl"))) throw new Error("no WebGL");
    await g.tf.ready();
    return g.blazeface.load({ modelUrl: `${BASE}/blazeface/model.json`, maxFaces: 5 });
  })().catch((error: unknown) => {
    faceModel = null;
    throw error;
  });
  return faceModel;
}

function loadTextReader(): Promise<TextReader> {
  textReader ??= (async () => {
    await loadScript("tesseract/tesseract.min.js");
    const tesseract = (globalThis as Globals).Tesseract;
    if (!tesseract) throw new Error("text reader missing");
    const origin = window.location.origin;
    return tesseract.createWorker("eng", 1, {
      workerPath: `${origin}${BASE}/tesseract/worker.min.js`,
      corePath: `${origin}${BASE}/tesseract/core`,
      langPath: `${origin}${BASE}/tesseract/lang`,
    });
  })().catch((error: unknown) => {
    textReader = null;
    throw error;
  });
  return textReader;
}

async function decode(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob, { imageOrientation: "from-image" });
}

function draw(image: ImageBitmap, size: { width: number; height: number }): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("no canvas");
  context.drawImage(image, 0, 0, size.width, size.height);
  return canvas;
}

function scaled(image: ImageBitmap, longest: number) {
  const scale = Math.min(1, longest / Math.max(image.width, image.height, 1));
  return {
    width: Math.max(1, Math.round(image.width * scale)),
    height: Math.max(1, Math.round(image.height * scale)),
  };
}

async function measure(kind: PhotoKind, blob: Blob): Promise<PhotoVerdict> {
  const image = await decode(blob);
  try {
    const size = workingSize(image.width, image.height);
    const working = draw(image, size);
    const pixels = working.getContext("2d")!.getImageData(0, 0, size.width, size.height).data;
    const greys = grey(pixels);
    const light = {
      brightness: brightness(greys),
      sharpness: sharpness(greys, size.width, size.height),
    };
    const problem = lightProblem(light);
    if (problem) return { result: "failed", problem };
    if (kind === "face") {
      const model = await loadFaceModel();
      const faces = await model.estimateFaces(draw(image, scaled(image, 640)), false);
      return judge(kind, { ...light, faces: faces.length });
    }
    const reader = await loadTextReader();
    const { data } = await reader.recognize(
      draw(image, scaled(image, READING_SIZE)),
      { rotateAuto: true },
      { blocks: true, text: false },
    );
    const words = (data.blocks ?? []).flatMap((b) =>
      b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)),
    );
    return judge(kind, { ...light, words: confidentWords(words) });
  } finally {
    image.close();
  }
}

/** Starts loading the detectors early, at the ID and photos step, so the check is quicker when a photo is chosen. */
export function preparePhotoChecks(): void {
  if (!photoChecksCanRun()) return;
  loadFaceModel().catch(() => {});
  loadTextReader().catch(() => {});
}

export function photoChecksCanRun(): boolean {
  return (
    Platform.OS === "web" &&
    process.env.EXPO_PUBLIC_PHOTO_CHECKS !== "off" &&
    typeof document !== "undefined" &&
    typeof createImageBitmap === "function"
  );
}

/** Checks a photo before it is uploaded. Never throws: anything that stops the check makes it "skipped". */
export async function checkPhoto(kind: PhotoKind, blob: Blob): Promise<PhotoCheck> {
  if (!photoChecksCanRun()) return { result: "skipped" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<PhotoCheck>((resolve) => {
    timer = setTimeout(() => resolve({ result: "skipped" }), TIME_LIMIT_MS);
  });
  try {
    return await Promise.race([measure(kind, blob), late]);
  } catch {
    return { result: "skipped" };
  } finally {
    clearTimeout(timer);
  }
}
