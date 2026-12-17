import type { ExperienceSeed } from "../../lib/types";
import type { ExperienceDetails } from "../../lib/details";
import type { MoreSeed } from "./types";
import { italyMore } from "./italy";
import { franceMore } from "./france";
import { spainMore } from "./spain";
import { portugalMore } from "./portugal";
import { greeceMore } from "./greece";
import { turkeyMore } from "./turkey";
import { japanMore } from "./japan";
import { thailandMore } from "./thailand";
import { mexicoMore } from "./mexico";
import { brazilMore } from "./brazil";

const MORE: Record<string, MoreSeed> = {
  IT: italyMore,
  FR: franceMore,
  ES: spainMore,
  PT: portugalMore,
  GR: greeceMore,
  TR: turkeyMore,
  JP: japanMore,
  TH: thailandMore,
  MX: mexicoMore,
  BR: brazilMore,
};

export const MORE_EXPERIENCES: Record<string, ExperienceSeed[]> = Object.fromEntries(
  Object.entries(MORE).map(([cc, m]) => [cc, m.experiences]),
);

export const MORE_DETAILS: Record<string, ExperienceDetails> = Object.assign(
  {},
  ...Object.values(MORE).map((m) => m.details ?? {}),
);
