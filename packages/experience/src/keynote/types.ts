import type { SimulationResult } from "@cubetwin/core";
import type { EarthTextures } from "@cubetwin/three";
import type { KeynoteFacts } from "./content";

export interface SlideCtx {
  earth: EarthTextures | null;
  webgl: boolean;
  reducedMotion: boolean;
  quality: "high" | "low";
  /** Called on any scientific interaction: pauses autoplay. */
  onInteract: () => void;
  links: KeynoteLinks;
}

export interface KeynoteLinks {
  /** The flagship lesson (enabled only if it exists). */
  tutorial?: string;
  /** The repository; described honestly by `repositoryNote`. */
  repository?: string;
  repositoryNote?: string;
  /** A local package download (standalone app only). */
  localPackage?: string;
  exit?: string;
}

export interface SlideProps {
  build: number;
  facts: KeynoteFacts;
  nominal: SimulationResult;
  ctx: SlideCtx;
}
