import uniqid from "uniqid";
import {
  ExperimentInterface,
  ExperimentInterfaceStringDates,
} from "shared/types/experiment";

// Citizen (DATA-120): an experiment's tracking key keeps its name's case and
// punctuation, because warehouse models and dashboards parse these keys.
// generateTrackingKey lowercases the name and strips punctuation and stopwords,
// so experiments use this instead. Everything else still uses
// generateTrackingKey.
export async function generateExperimentTrackingKey<
  T = ExperimentInterface | ExperimentInterfaceStringDates,
>(
  exp: Partial<ExperimentInterface>,
  getEntityByKey?: (key: string) => Promise<T | null>,
): Promise<string> {
  // Try to generate a unique tracking key based on the experiment name
  let n = 1;
  let found: null | string = null;
  while (n < 10 && !found) {
    const key = generate(exp.name || exp.id || "", n);
    if (!getEntityByKey || !(await getEntityByKey(key))) {
      found = key;
    }
    n++;
  }

  // Fall back to uniqid if couldn't generate
  return found || uniqid();

  function generate(name: string, n: number): string {
    let key = ("-" + name)
      // Replace whitespace with hyphen
      .replace(/\s+/g, "-")
      // Collapse duplicate hyphens
      .replace(/-{2,}/g, "-")
      // Remove leading and trailing hyphens
      .replace(/(^-|-$)/g, "");

    // Add number if this is not the first attempt. A name with nothing in it
    // gets no key, so that it falls back to uniqid instead of "-2".
    if (n > 1 && key) {
      key += "-" + n;
    }

    return key;
  }
}
