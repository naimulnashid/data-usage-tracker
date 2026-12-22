import type { ImageMetadata } from 'astro';

/**
 * The README's screenshots, imported from docs/screenshots so the site and the
 * README always show the same images. `npm run demo:shots` regenerates them
 * from invented demo data, each page dark and `-light` from one run, and
 * the phone app's are copied from data-usage-native.
 */
const files = import.meta.glob<ImageMetadata>('../../../docs/screenshots/*.webp', {
  eager: true,
  import: 'default',
});

export interface Screenshot {
  dark: ImageMetadata;
  light: ImageMetadata;
}

/** One image by its file name, for the phone app, which has a single theme. */
export function screenshotFile(file: string): ImageMetadata {
  const hit = Object.entries(files).find(([path]) => path.endsWith(`/${file}.webp`));
  if (!hit) throw new Error(`docs/screenshots/${file}.webp is missing`);
  return hit[1];
}

/** A screenshot in both themes, by its base name ("windows-overview"). */
export function screenshot(name: string): Screenshot {
  return { dark: screenshotFile(name), light: screenshotFile(`${name}-light`) };
}
