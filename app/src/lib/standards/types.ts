import type { Json } from "./std";

/** The team standards as the page reads them: the team's own file, the merged values and the built-in defaults. */
export interface StdData {
  file: string;
  fileExists: boolean;
  team: Json;
  merged: Json;
  defaults: Json;
  ruleSets: { id: string; name: string }[];
  ruleSet: string;
}

export type Setter = (path: string[], value: Json) => void | Promise<void>;
