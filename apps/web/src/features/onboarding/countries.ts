import { profileCountries } from "@paysplit/contracts/profile";

const regionNames = new Intl.DisplayNames("en", { type: "region" });
const alphabetical = new Intl.Collator("en");

export const residenceCountries = profileCountries
  .map((code) => ({ code, label: regionNames.of(code) ?? code }))
  .sort((first, second) => alphabetical.compare(first.label, second.label));
