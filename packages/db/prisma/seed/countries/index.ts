import type { CountrySeed } from "../lib/types";
import { italy } from "./italy";
import { france } from "./france";
import { spain } from "./spain";
import { brazil } from "./brazil";
import { turkey } from "./turkey";
import { mexico } from "./mexico";
import { japan } from "./japan";
import { greece } from "./greece";
import { thailand } from "./thailand";
import { portugal } from "./portugal";

/**
 * Curated launch set: 10 popular countries (Brazil replaced the US on Dec 16, 2026). Add a new country by
 * dropping a file here and appending it (see docs/add-country-runbook.md).
 */
export const countrySeeds: CountrySeed[] = [
  italy,
  france,
  spain,
  brazil,
  turkey,
  mexico,
  japan,
  greece,
  thailand,
  portugal,
];
