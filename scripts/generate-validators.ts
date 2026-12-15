import { randomUUID } from "node:crypto";
import { rename, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import standalone from "ajv/dist/standalone/index.js";
import { build } from "esbuild";
import { packSchema, sceneSchema, snapshotSchema } from "../packages/contracts/src/schemas";

const ajv = new Ajv2020({ strictRequired: false, code: { source: true, esm: true } });
ajv.addSchema(sceneSchema, "scene");
ajv.addSchema(packSchema, "pack");
ajv.addSchema(snapshotSchema, "snapshot");
const source = standalone(ajv, { validateScene: "scene", validatePack: "pack", validateSnapshot: "snapshot" });
const bundle = await build({
  stdin: { contents: source, resolveDir: fileURLToPath(new URL("../", import.meta.url)) },
  bundle: true, platform: "browser", format: "esm", write: false, minify: true
});
const path = fileURLToPath(new URL("../packages/contracts/src/validators.generated.mjs", import.meta.url));
const temp = `${path}.${randomUUID()}`;
await writeFile(temp, bundle.outputFiles[0].text);
await rename(temp, path);
