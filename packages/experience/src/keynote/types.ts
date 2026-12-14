import type { ShareInfo } from "../ui/share";
import type { ReactNode } from "react";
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
  /** True below the phone/tablet breakpoint: charts keep their text size instead of scaling. */
  narrow: boolean;
}

export interface KeynoteLinks {
  /** The Research Framework (enabled only if it exists). */
  tutorial?: string;
  /** The reference Research Study. */
  lesson?: string;
  /** The flagship experiment. */
  experiment?: string;
  /** The repository; described honestly by `repositoryNote`. Not shown (decision D17). */
  repository?: string;
  repositoryNote?: string;
  /** A local package download (standalone app only). */
  localPackage?: string;
  /** Base path of the documentation pages (presenter notes link to them when set). */
  docs?: string;
  exit?: string;
}

export interface KeynoteProps {
  earth: EarthTextures | null;
  links: KeynoteLinks;
  /** Brand line shown in the corner (host branding is supplied by the host page). */
  brand?: ReactNode;
  /**
   * The host's shared site navigation (standalone app). Rendered in the presentation chrome in
   * place of the brand line, in compact form (brand + menu), and in the full-screen presentation too.
   */
  siteNav?: ReactNode;
  /** The public address and preview for the Share button; without it there is none. */
  share?: ShareInfo;
  className?: string;
}

/* ------------------------------------------------------------ chapters */

/** Words on a screen: fixed, or a function of engine-computed facts (no number is typed). */
export type Words = string | ((f: KeynoteFacts) => string);

export interface HeroValue {
  /** The number, formatted from an engine value. */
  value: (f: KeynoteFacts) => string;
  unit?: string;
  /** Short label when two values are compared. */
  label?: string;
}

interface SceneBase {
  /** Stable key, unique within its chapter. */
  id: string;
  /** Visual state for the chapter's visual component. */
  visual?: string;
  /** How the visual sits behind the words: shown, dimmed or hidden. */
  dim?: "dim" | "hidden";
  /** The scene contains controls (slider, part or model selection): clicks do not advance. */
  interactive?: boolean;
  /** Speaker notes: everything that is no longer on screen. */
  notes: Words;
  /** Deeper reading for the presenter: documentation page slugs (under KeynoteLinks.docs). */
  docs?: [slug: string, label: string][];
}

export type Scene = SceneBase & (
  | { kind: "opener" }
  | { kind: "caption"; text: Words; tag?: string }
  | { kind: "hero"; values: HeroValue[]; line: Words }
  | { kind: "points"; points: Words[] }
  | { kind: "term"; term: string; line: Words; tag?: string }
  | { kind: "statement"; text: Words }
  | { kind: "closing"; text: Words }
);

export interface Chapter {
  id: string;
  /** Owner-approved title (R1 authorization §11): the chapter opener. */
  title: string;
  scenes: Scene[];
  /** Chapter-level speaker notes. */
  notes: string;
  /** Model IDs whose cards appear in the Scientific Details overlay. */
  models: string[];
  /** Parameter keys (section.key) shown with provenance in the details overlay. */
  parameters: string[];
}

/** One sub-slide: a scene, and for a points scene how many points are showing. */
export interface Step { scene: number; reveal: number }

export interface ChapterVisualProps {
  scene: Scene;
  reveal: number;
  facts: KeynoteFacts;
  nominal: SimulationResult;
  ctx: SlideCtx;
}
