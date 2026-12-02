// Copies the photo check detectors (R33) into public/photo-checks, so the member app serves them from its own site.
// Run before `expo start` and `expo export`. The folder is gitignored; the npm packages pin the versions.
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(app, "package.json"));
const out = join(app, "public", "photo-checks");

const pkg = (name) => dirname(require.resolve(`${name}/package.json`));

const files = [
  [join(pkg("@tensorflow/tfjs-core"), "dist/tf-core.min.js"), "tf/tf-core.min.js"],
  [join(pkg("@tensorflow/tfjs-converter"), "dist/tf-converter.min.js"), "tf/tf-converter.min.js"],
  [
    join(pkg("@tensorflow/tfjs-backend-webgl"), "dist/tf-backend-webgl.min.js"),
    "tf/tf-backend-webgl.min.js",
  ],
  [join(pkg("@tensorflow-models/blazeface"), "dist/blazeface.min.umd.js"), "tf/blazeface.min.js"],
  [join(app, "photo-checks/blazeface/model.json"), "blazeface/model.json"],
  [join(app, "photo-checks/blazeface/group1-shard1of1.bin"), "blazeface/group1-shard1of1.bin"],
  [join(pkg("tesseract.js"), "dist/tesseract.min.js"), "tesseract/tesseract.min.js"],
  [join(pkg("tesseract.js"), "dist/worker.min.js"), "tesseract/worker.min.js"],
  ...["relaxedsimd-lstm", "simd-lstm", "lstm"].map((v) => [
    join(pkg("tesseract.js-core"), `tesseract-core-${v}.wasm.js`),
    `tesseract/core/tesseract-core-${v}.wasm.js`,
  ]),
  [
    join(pkg("@tesseract.js-data/eng"), "4.0.0_best_int/eng.traineddata.gz"),
    "tesseract/lang/eng.traineddata.gz",
  ],
];

rmSync(out, { recursive: true, force: true });
for (const [from, to] of files) {
  mkdirSync(dirname(join(out, to)), { recursive: true });
  copyFileSync(from, join(out, to));
}
console.log(`photo checks: copied ${files.length} files to public/photo-checks`);
