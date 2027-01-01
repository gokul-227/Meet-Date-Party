/* eslint-disable @typescript-eslint/no-require-imports -- isolated CommonJS inference process */
const tf = require("@tensorflow/tfjs-core");
require("@tensorflow/tfjs-backend-cpu");
const { loadLayersModel } = require("@tensorflow/tfjs-layers");
const sharp = require("sharp");
const { createHash } = require("node:crypto");
function checked(name, hash) {
  const data = require("node:fs").readFileSync(__dirname + "/" + name);
  if (createHash("sha256").update(data).digest("hex") !== hash) throw Error();
  return data;
}
async function run() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const image = sharp(Buffer.concat(chunks), {
    limitInputPixels: 1920000,
    failOn: "warning",
  });
  const meta = await image.metadata();
  if (
    meta.format !== "webp" ||
    meta.hasAlpha ||
    meta.pages > 1 ||
    meta.width < 32 ||
    meta.height < 32
  )
    throw Error();
  const pixels = await image.resize(224, 224, { fit: "fill" }).raw().toBuffer();
  const spec = JSON.parse(
    checked(
      "model.json",
      "11846416217e68bf1eb7b0e651bcfd305973566453c63275bbd16766ab089979",
    ),
  );
  const data = checked(
    "group1-shard1of1",
    "8e7dddbb16acacc1bf1601b1b8a761e730ff934b7f2d7771312b2f000e5f5f13",
  );
  await tf.setBackend("cpu");
  const model = await loadLayersModel(
    tf.io.fromMemory({
      modelTopology: spec.modelTopology,
      weightSpecs: spec.weightsManifest[0].weights,
      weightData: data.buffer.slice(
        data.byteOffset,
        data.byteOffset + data.length,
      ),
    }),
  );
  const output = model.predict(
    tf.div(tf.tensor4d(new Uint8Array(pixels), [1, 224, 224, 3]), 255),
  );
  console.log(JSON.stringify(Array.from(output.dataSync())));
}
run().catch(() => (process.exitCode = 1));
