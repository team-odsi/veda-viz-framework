import { afterEach, expect } from "vitest";
import { installStrictBusCheck, takeBusProblems } from "./contract/strictBusCheck";

// Vitest setup for MMGIS unit tests (jsdom environment).
//
// jsdom already provides `window`, `document`, and the standard browser
// element types, which is enough for most of the browser-coupled modules these
// specs import. The remaining gap is Leaflet: some modules read `window.L` at
// import time (e.g. Layers_/LayerConstructors.js extends `L.Tooltip` at module
// load). jsdom doesn't bundle Leaflet, so stub the minimal surface touched
// during import. Specs that need real Leaflet behavior install their own
// `global.L` mock at runtime (see LeafletAdapter.spec.js).
if (typeof window !== "undefined") {
    window.L = window.L || {};
    if (!window.L.Tooltip) {
        window.L.Tooltip = { prototype: {}, include() {} };
    }
    window.L.DomUtil = window.L.DomUtil || { setPosition() {} };
}

// A spec that sends something undeclared over the real event bus fails.
installStrictBusCheck();
// The bus and many callers swallow errors, so what was thrown is not enough.
afterEach(() => {
    expect(takeBusProblems(), "undeclared use of the event bus").toEqual([]);
});

// pdfjs-dist, reached through react-pdf whenever a spec transitively imports
// Viewer_, calls `Promise.withResolvers()` while its module body runs. That
// method is ES2024: every browser MMGIS targets has it, and so does Node 22,
// but Node 20 — what the Docker image and CI run — does not. Supply it so the
// suite behaves the same on either runtime.
if (typeof Promise.withResolvers !== "function") {
    Promise.withResolvers = function withResolvers() {
        let resolve;
        let reject;
        const promise = new Promise((res, rej) => {
            resolve = res;
            reject = rej;
        });
        return { promise, resolve, reject };
    };
}
