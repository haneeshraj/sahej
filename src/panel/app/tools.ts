/** What a tool is, as far as the shell is concerned. Features export lists of these. */
import type { ComponentType } from 'preact';
import type { IconName } from '../icons/icons.ts';

export type CategoryId = 'favorites' | 'animate' | 'easing' | 'layout' | 'color' | 'project' | 'customize';

export interface Category {
  id: CategoryId;
  title: string;
  icon: IconName;
  /** Sections in display order (tools name theirs). */
  sections: string[];
}

/** Modifier keys held when a tool was clicked. `ctrl` is Ctrl on Windows and Cmd on macOS. */
export interface Modifiers {
  alt: boolean;
  shift: boolean;
  ctrl: boolean;
}

export interface ToolDef {
  /** Stable id, used for favourites and settings ("easing.copy"). */
  id: string;
  category: Exclude<CategoryId, 'favorites'>;
  section: string;
  title: string;
  /** One sentence: what it does to what. Shown as the tooltip. */
  description: string;
  icon: IconName;
  /** One-click action. Tools with both run on click and open their page from the chevron. */
  run?: (mods: Modifiers) => unknown;
  /** Dedicated page for tools with real configuration. */
  page?: ComponentType;
  /** Modifier variants for the tooltip, e.g. ["Alt: composition markers"]. */
  hints?: string[];
  /** Extra words for search. */
  keywords?: string;
  /**
   * A secondary tool: on its category board it waits behind the section's "N more" tile until
   * opened, so a board shows its main tools first. Search, Favorites and Customize list it as usual.
   */
  more?: boolean;
  /** An on/off option shown as a tile: clicking flips it, and the tile shows its state. */
  toggle?: { on: () => boolean; set: (on: boolean) => void };
}

export function modsFrom(e: MouseEvent | KeyboardEvent): Modifiers {
  return { alt: e.altKey, shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey };
}

export const NO_MODS: Modifiers = { alt: false, shift: false, ctrl: false };
