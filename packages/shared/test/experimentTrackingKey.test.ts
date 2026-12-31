import {
  generateExperimentTrackingKey,
  generateTrackingKey,
} from "../src/experiments";

// Citizen (DATA-120): an experiment's tracking key is its name with whitespace
// swapped for hyphens. Case and punctuation are kept, because warehouse models
// and dashboards parse these keys.
//
// Each expected key below is the output of the generator Citizen ran before the
// v5.2.1 upgrade. The names are invented, but each one has the shape of a real
// experiment name.

const keyFor = (name: string) => generateExperimentTrackingKey({ name });

describe("generateExperimentTrackingKey", () => {
  it.each([
    // The naming convention: lowerCamelCase ending in an eight digit date
    ["checkoutRedesign20260115", "checkoutRedesign20260115"],
    ["onboardingTooltipAndroid20261103", "onboardingTooltipAndroid20261103"],
    ["mapPinsV2NoHarm20260702", "mapPinsV2NoHarm20260702"],
    ["aiSummaryHoldout20260814", "aiSummaryHoldout20260814"],
    ["checkoutRedesign01152026", "checkoutRedesign01152026"],

    // Single words that miss the convention
    ["sampleExperiment0825", "sampleExperiment0825"],
    ["profileBadgesPhase2Exp260206", "profileBadgesPhase2Exp260206"],
    ["settingsCleanup202606", "settingsCleanup202606"],
    ["videoPlayerV2", "videoPlayerV2"],
    ["sampleTestExperiment", "sampleTestExperiment"],
    ["SettingsCleanup20240716", "SettingsCleanup20240716"],
    ["DEEPENING", "DEEPENING"],
    ["3dGlobeV120250923", "3dGlobeV120250923"],
    ["20240916SampleInviteIOS", "20240916SampleInviteIOS"],
    ["carouselPhase1.3Android02192025", "carouselPhase1.3Android02192025"],
    ["titleCard2.1Exp03212025", "titleCard2.1Exp03212025"],
    ["sample_flow_and_onboarding", "sample_flow_and_onboarding"],
    ["first_time_sample_02262026", "first_time_sample_02262026"],
    ["sampleresolution_04242026", "sampleresolution_04242026"],
    ["sample_hash_v2_smoke", "sample_hash_v2_smoke"],
    ["sample-onboarding-post-price-app", "sample-onboarding-post-price-app"],
    ["New-Sample-Screen", "New-Sample-Screen"],
    ["Test-Blank-Id", "Test-Blank-Id"],
    ["ab-1234", "ab-1234"],

    // Free text
    ["Main Tab Sample Experiment", "Main-Tab-Sample-Experiment"],
    ["Share Sheet", "Share-Sheet"],
    ["sample test", "sample-test"],
    ["Sample Paywall IOS - 12/07/22", "Sample-Paywall-IOS-12/07/22"],
    ["Sample Search iOS - 04/27/23", "Sample-Search-iOS-04/27/23"],
    ["Sample Clarity 0.5 iOS - 05/04/23", "Sample-Clarity-0.5-iOS-05/04/23"],
    ["031923 - Sample Digest v2 NYC", "031923-Sample-Digest-v2-NYC"],
    ["031923 City-Wide Sample: NYC", "031923-City-Wide-Sample:-NYC"],
    [
      "041823 Sample Digest Recently-Churned v2",
      "041823-Sample-Digest-Recently-Churned-v2",
    ],
    [
      "Sample Experiment Batch 1 - Nearby Items - 2023-05-25",
      "Sample-Experiment-Batch-1-Nearby-Items-2023-05-25",
    ],
    ["Items on the map v1 iOS - 06/30/23", "Items-on-the-map-v1-iOS-06/30/23"],
    ["Sample Push Copy V2 06102026", "Sample-Push-Copy-V2-06102026"],
    ["Sample Attribution 20260516 V2", "Sample-Attribution-20260516-V2"],
    ["sampleCupiOS20260630 90-10", "sampleCupiOS20260630-90-10"],
    [
      "Sample Experiment Round 2 - 01/09/23 - Do NOT Use, Unit of Diversion Wrong - Check with A/B",
      "Sample-Experiment-Round-2-01/09/23-Do-NOT-Use,-Unit-of-Diversion-Wrong-Check-with-A/B",
    ],
    [
      "[C2] Sample Notification Inactive Users",
      "[C2]-Sample-Notification-Inactive-Users",
    ],
    ["Sample 50% Off (Annual) + Trial", "Sample-50%-Off-(Annual)-+-Trial"],
    ["Sample Polygon & Radio Experiment", "Sample-Polygon-&-Radio-Experiment"],
    [
      "[RETIRED 2026-09-17] sampleActivity20260909 — legacy view, use exp_sample",
      "[RETIRED-2026-09-17]-sampleActivity20260909-—-legacy-view,-use-exp_sample",
    ],
    [
      "Sample Activities run 2 (Sep 9–25)",
      "Sample-Activities-run-2-(Sep-9–25)",
    ],
  ])("turns the name %j into the key %j", async (name, key) => {
    expect(await keyFor(name)).toBe(key);
  });

  it.each([
    [
      "trailing space",
      "Sample Location Permissions nudging ",
      "Sample-Location-Permissions-nudging",
    ],
    [
      "trailing space on one word",
      "carouselPhase1.3iOS02192025 ",
      "carouselPhase1.3iOS02192025",
    ],
    ["leading and trailing spaces", "  padded name  ", "padded-name"],
    ["tabs and newlines", "\tTabbed\tname\n", "Tabbed-name"],
    ["non-breaking space", "non\u00a0breaking", "non-breaking"],
    ["repeated spaces", "double  spaced   name", "double-spaced-name"],
    [
      "a hyphen between spaces",
      "sampleModule1022Android - Actual ",
      "sampleModule1022Android-Actual",
    ],
    ["repeated hyphens", "sample -- name", "sample-name"],
    [
      "leading and trailing hyphens",
      "--leading and trailing--",
      "leading-and-trailing",
    ],
    [
      "hyphens at both ends after trimming",
      " - dash at both ends - ",
      "dash-at-both-ends",
    ],
    ["colons", "a:b:c", "a:b:c"],
    [
      "a whole cohort string",
      "exp1:sampleName20260101:control",
      "exp1:sampleName20260101:control",
    ],
    ["mixed case", "MiXeD CaSe NaMe", "MiXeD-CaSe-NaMe"],
    ["nothing but stopwords", "the and of to", "the-and-of-to"],
    ["non-Latin letters", "日本語 テスト", "日本語-テスト"],
  ])("handles %s", async (_, name, key) => {
    expect(await keyFor(name)).toBe(key);
  });

  it("adds a number when the key is taken", async () => {
    const taken = new Set(["Sample-Test", "Sample-Test-2"]);
    const key = await generateExperimentTrackingKey(
      { name: "Sample Test" },
      async (k) => (taken.has(k) ? { trackingKey: k } : null),
    );
    expect(key).toBe("Sample-Test-3");
  });

  it("uses the name unchanged when no other experiment has that key", async () => {
    const lookups: string[] = [];
    const key = await generateExperimentTrackingKey(
      { name: "checkoutRedesign20260115" },
      async (k) => {
        lookups.push(k);
        return null;
      },
    );
    expect(key).toBe("checkoutRedesign20260115");
    expect(lookups).toEqual(["checkoutRedesign20260115"]);
  });

  it("falls back to the id when there is no name", async () => {
    expect(await generateExperimentTrackingKey({ id: "exp_abc123" })).toBe(
      "exp_abc123",
    );
  });

  it.each([[""], ["   "], ["-"]])(
    "falls back to a random key when the name %j leaves nothing",
    async (name) => {
      expect(await keyFor(name)).toMatch(/^[a-z0-9]{8,}$/);
    },
  );

  it("falls back to a random key when every numbered key is taken", async () => {
    const key = await generateExperimentTrackingKey(
      { name: "Sample Test" },
      async (k) => ({ trackingKey: k }),
    );
    expect(key).toMatch(/^[a-z0-9]{8,}$/);
  });
});

// The key format setting (experimentKeyRegexValidator and experimentKeyExample
// in the organization's settings) is checked with `new RegExp(pattern).test`.
describe("Citizen experiment key format", () => {
  const pattern = "^[a-z][A-Za-z0-9]*[0-9]{8}$";
  const example = "checkoutRedesign20260115";
  const matches = (key: string) => new RegExp(pattern).test(key);

  it("accepts the example", () => {
    expect(matches(example)).toBe(true);
  });

  it.each([
    ["checkoutRedesign20260115"],
    ["onboardingTooltipAndroid20261103"],
    ["mapPinsV2NoHarm20260702"],
    ["a20260101"],
  ])("accepts the key generated for the valid name %j", async (name) => {
    const key = await keyFor(name);
    expect(key).toBe(name);
    expect(matches(key)).toBe(true);
  });

  it.each([
    ["a short date", "checkoutRedesign0115"],
    ["no date", "checkoutRedesign"],
    ["an uppercase first letter", "CheckoutRedesign20260115"],
    ["a leading digit", "3dGlobe20260115"],
    ["a space", "Checkout Redesign 20260115"],
    ["a hyphen", "checkout-redesign-20260115"],
    ["an underscore", "checkout_redesign_20260115"],
    ["a dot", "checkoutRedesign1.3Android20260115"],
    ["a colon", "exp1:checkoutRedesign20260115"],
    ["a variation name", "checkoutRedesign20260115:control"],
    ["a duplicate's number", "checkoutRedesign20260115-2"],
    ["text after the date", "checkoutRedesign20260115V2"],
    ["a trailing newline", "checkoutRedesign20260115\n"],
    ["nothing", ""],
  ])("rejects %s", (_, key) => {
    expect(matches(key)).toBe(false);
  });

  it("rejects the key generated for a name that breaks the convention", async () => {
    expect(matches(await keyFor("Checkout Redesign 20260115"))).toBe(false);
  });
});

// Everything else that derives a key from a name (constants, configs, custom
// fields and contextual bandits) keeps upstream v5.2.1 behaviour.
describe("generateTrackingKey", () => {
  const upstream = (name: string) => generateTrackingKey({ name });

  it.each([
    ["checkoutRedesign20260115", "checkoutredesign20260115"],
    ["Main Tab Sample Experiment", "main-tab-sample-experiment"],
    ["Sample Paywall IOS - 12/07/22", "sample-paywall-ios-120722"],
    ["031923 City-Wide Sample: NYC", "031923-city-wide-sample-nyc"],
    ["Items on the map v1 iOS - 06/30/23", "items-map-v1-ios-063023"],
    ["Sample 50% Off (Annual) + Trial", "sample-50-off-annual-trial"],
    ["sample_flow_and_onboarding", "sample_flow_and_onboarding"],
    ["  padded name  ", "padded-name"],
    ["the and of to", "to"],
  ])("still turns the name %j into the key %j", async (name, key) => {
    expect(await upstream(name)).toBe(key);
  });

  it("still adds a number when the key is taken", async () => {
    const key = await generateTrackingKey({ name: "Sample Test" }, async (k) =>
      k === "sample-test" ? { trackingKey: k } : null,
    );
    expect(key).toBe("sample-test-2");
  });
});
