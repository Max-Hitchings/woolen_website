// Puts the face tracker's engine next to the page, so nothing about a visitor's face goes through another company's server.
// Stay on version 0.10.21: from 1.x on, the package reports how it is used to Google, which the page promises not to do.
import { cpSync, mkdirSync } from "node:fs";

const from = new URL("../node_modules/@mediapipe/tasks-vision/wasm/", import.meta.url);
const to = new URL("../public/try/engine/", import.meta.url);
mkdirSync(to, { recursive: true });
for (const file of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) cpSync(new URL(file, from), new URL(file, to));
