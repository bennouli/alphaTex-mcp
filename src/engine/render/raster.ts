/** resvg turns an SVG drawing into pixels. It is WebAssembly, so it runs wherever Node does. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initWasm, Resvg } from '@resvg/resvg-wasm';

/**
 * What a caller makes of a picture while its memory is held.
 * @param pixels Four bytes for every pixel, row by row.
 * @param ownPng resvg's own PNG of the same pixels, made only when asked for.
 */
export type Use<Result> = (pixels: Uint8Array, width: number, height: number, ownPng: () => Uint8Array) => Result;

/**
 * Draws an SVG on white at pixel ratio 1. Only the fonts given are used, never those of the
 * machine. Fails when resvg cannot read the drawing.
 */
export type Draw = <Result>(svg: string, fonts: readonly Uint8Array[], use: Use<Result>) => Result;

const draw: Draw = (svg, fonts, use) => {
  const resvg = new Resvg(svg, { fitTo: { mode: 'zoom', value: 1 }, background: 'white', font: { loadSystemFonts: false, fontBuffers: [...fonts] } });
  try {
    const picture = resvg.render();
    try {
      return use(picture.pixels, picture.width, picture.height, () => picture.asPng());
    } finally {
      picture.free();
    }
  } finally {
    resvg.free();
  }
};

async function load(): Promise<Draw> {
  await initWasm(readFileSync(createRequire(import.meta.url).resolve('@resvg/resvg-wasm/index_bg.wasm')));
  return draw;
}

let loading: Promise<Draw> | undefined;

/** The one rasteriser of the process. Its WebAssembly module is loaded on the first call, so that a process that never draws does not pay for it. */
export function rasteriser(): Promise<Draw> {
  loading ||= load();
  return loading;
}
