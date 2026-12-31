import mongoose from "mongoose";
import type { Response } from "express";
import type { OrganizationInterface } from "shared/types/organization";
import type { FeatureRule } from "shared/types/feature";
import { autoMerge } from "shared/util";
import {
  postFeatureExperimentRefRule,
  postFeatureRule,
} from "back-end/src/controllers/features";
import { insertNewRule } from "back-end/src/util/revisionRuleOps";
import { setupApp } from "../api/api.setup";

// Citizen (DATA-121): a new experiment rule that applies to production goes
// above the existing rules; every other new rule is appended, as upstream does.

const ORG_ID = "org_experiment_rule_placement";
const FEATURE_ID = "placement-flag";
const EXPERIMENT_ID = "exp_placement";

const org = {
  id: ORG_ID,
  name: "Experiment Rule Placement",
  ownerEmail: "t@t.co",
  url: "",
  dateCreated: new Date(),
  members: [
    {
      id: "u_admin",
      role: "admin",
      limitAccessByEnvironment: false,
      environments: [],
    },
  ],
  settings: {
    environments: [
      { id: "production", description: "" },
      { id: "staging", description: "" },
    ],
  },
} as unknown as OrganizationInterface;

const existingRules = [
  {
    id: "fr_everywhere",
    type: "force",
    description: "",
    value: "b",
    enabled: true,
    allEnvironments: true,
  },
  {
    id: "fr_staging",
    type: "force",
    description: "",
    value: "c",
    enabled: true,
    allEnvironments: false,
    environments: ["staging"],
  },
] as unknown as FeatureRule[];

type Scope =
  | { allEnvironments: true }
  | { allEnvironments: false; environments: string[] };

const experimentRule = (scope: Scope) => ({
  type: "experiment-ref",
  description: "",
  enabled: true,
  experimentId: EXPERIMENT_ID,
  variations: [
    { variationId: "v0", value: "a" },
    { variationId: "v1", value: "b" },
  ],
  ...scope,
});

const forceRule = (scope: Scope) => ({
  type: "force",
  description: "",
  enabled: true,
  value: "d",
  ...scope,
});

describe("where a new rule lands among a feature's existing rules", () => {
  setupApp();

  const collection = (name: string) => mongoose.connection.collection(name);

  beforeEach(async () => {
    for (const c of ["features", "featurerevisions", "experiments"]) {
      await collection(c).deleteMany({ organization: ORG_ID });
    }
    const date = new Date("2026-01-01T00:00:00Z");
    await collection("experiments").insertOne({
      id: EXPERIMENT_ID,
      organization: ORG_ID,
      project: "",
      trackingKey: EXPERIMENT_ID,
      name: EXPERIMENT_ID,
      type: "standard",
      hypothesis: "",
      description: "",
      status: "draft",
      archived: false,
      variations: ["v0", "v1"].map((id, i) => ({
        id,
        key: String(i),
        name: id,
        description: "",
        screenshots: [],
      })),
      phases: [
        {
          name: "Main",
          dateStarted: date,
          coverage: 1,
          variationWeights: [0.5, 0.5],
          variations: [
            { id: "v0", status: "active" },
            { id: "v1", status: "active" },
          ],
        },
      ],
      linkedFeatures: [],
      dateCreated: date,
      dateUpdated: date,
    });
    await collection("features").insertOne({
      id: FEATURE_ID,
      organization: ORG_ID,
      owner: "",
      description: "",
      valueType: "string",
      defaultValue: "a",
      version: 1,
      archived: false,
      tags: [],
      project: "",
      environmentSettings: {
        production: { enabled: true, rules: [] },
        staging: { enabled: true, rules: [] },
      },
      rules: existingRules,
      dateCreated: date,
      dateUpdated: date,
    });
    await collection("featurerevisions").insertOne({
      organization: ORG_ID,
      featureId: FEATURE_ID,
      version: 1,
      status: "published",
      baseVersion: 1,
      createdBy: {
        type: "dashboard",
        id: "u_admin",
        email: "a@t.co",
        name: "A",
      },
      comment: "",
      rules: existingRules,
      defaultValue: "a",
      dateCreated: date,
      dateUpdated: date,
    });
  });

  const request = (params: Record<string, string>, body: unknown) =>
    ({
      params,
      body,
      organization: org,
      userId: "u_admin",
      email: "a@t.co",
      name: "A",
      query: {},
      headers: {},
      audit: jest.fn(),
    }) as never;

  const send = async (
    handler: (req: never, res: never) => Promise<unknown>,
    params: Record<string, string>,
    body: unknown,
  ): Promise<string[]> => {
    let version = 0;
    const res = {
      locals: {
        eventAudit: {
          type: "dashboard",
          id: "u_admin",
          email: "a@t.co",
          name: "A",
        },
      },
      status() {
        return this;
      },
      json(payload: { version: number }) {
        version = payload.version;
        return this;
      },
    } as unknown as Response;
    await handler(request(params, body), res as never);
    const revision = await collection("featurerevisions").findOne({
      organization: ORG_ID,
      featureId: FEATURE_ID,
      version,
    });
    // The new rule's id is generated, so name it by its type.
    return (revision?.rules ?? []).map((r: FeatureRule) =>
      r.id === "fr_everywhere" || r.id === "fr_staging" ? r.id : r.type,
    );
  };

  // The rule modal on the feature page.
  const fromFeaturePage = (rule: Record<string, unknown>, scope: Scope) =>
    send(
      postFeatureRule as never,
      { id: FEATURE_ID, version: "1" },
      {
        rule: { ...rule, ...scope },
        environments: scope.allEnvironments ? [] : scope.environments,
      },
    );

  // "Add Feature Flag" on the experiment page.
  const fromExperimentPage = (scope: Scope) =>
    send(
      postFeatureExperimentRefRule as never,
      { id: FEATURE_ID },
      { rule: experimentRule(scope), forceNewDraft: true },
    );

  describe.each([
    [
      "the feature page",
      (scope: Scope) => fromFeaturePage(experimentRule(scope), scope),
    ],
    ["the experiment page", fromExperimentPage],
  ])("an experiment rule linked from %s", (_page, link) => {
    it("lands first when it applies to every environment", async () => {
      expect(await link({ allEnvironments: true })).toEqual([
        "experiment-ref",
        "fr_everywhere",
        "fr_staging",
      ]);
    });

    it("lands first when it applies to production only", async () => {
      expect(
        await link({ allEnvironments: false, environments: ["production"] }),
      ).toEqual(["experiment-ref", "fr_everywhere", "fr_staging"]);
    });

    it("lands last when it applies to no production environment", async () => {
      expect(
        await link({ allEnvironments: false, environments: ["staging"] }),
      ).toEqual(["fr_everywhere", "fr_staging", "experiment-ref"]);
    });
  });

  it("appends a rule of another type even when it applies to production", async () => {
    const scope: Scope = { allEnvironments: true };
    expect(await fromFeaturePage(forceRule(scope), scope)).toEqual([
      "fr_everywhere",
      "fr_staging",
      "force",
    ]);
  });
});

describe("insertNewRule", () => {
  const ref = (scope: Record<string, unknown>) =>
    ({ id: "fr_new", ...experimentRule(scope as Scope) }) as FeatureRule;
  const ids = (rules: FeatureRule[]) => rules.map((r) => r.id);

  it("starts a list that has no rules", () => {
    expect(ids(insertNewRule([], ref({ allEnvironments: true })))).toEqual([
      "fr_new",
    ]);
  });

  it("puts an experiment rule with no scope first, since it applies everywhere", () => {
    expect(ids(insertNewRule(existingRules, ref({})))).toEqual([
      "fr_new",
      "fr_everywhere",
      "fr_staging",
    ]);
  });

  it("appends an experiment rule that applies to no environment yet", () => {
    expect(
      ids(
        insertNewRule(
          existingRules,
          ref({ allEnvironments: false, environments: [] }),
        ),
      ),
    ).toEqual(["fr_everywhere", "fr_staging", "fr_new"]);
  });

  it("leaves the list it was given untouched", () => {
    const before = [...existingRules];
    insertNewRule(existingRules, ref({ allEnvironments: true }));
    expect(existingRules).toEqual(before);
  });

  it("still places other rules above the rule they name", () => {
    const force = { id: "fr_new", ...forceRule({ allEnvironments: true }) };
    expect(
      ids(insertNewRule(existingRules, force as FeatureRule, "fr_staging")),
    ).toEqual(["fr_everywhere", "fr_new", "fr_staging"]);
  });
});

// A linked experiment's draft is published when the experiment starts, which
// can be after someone else has published a change to the same feature.
describe("publishing a draft after the live rules have changed", () => {
  const added = (rule: Record<string, unknown>, id = "fr_new") =>
    ({ id, ...rule }) as FeatureRule;
  const base = { version: 1, defaultValue: "a", rules: existingRules };
  const [everywhere, staging] = existingRules;
  const edited = { ...everywhere, value: "edited" } as FeatureRule;
  const publish = (live: FeatureRule[], draft: FeatureRule[]) => {
    const merge = autoMerge(
      { version: 2, defaultValue: "a", rules: live },
      base,
      { version: 3, defaultValue: "a", rules: draft },
      ["production", "staging"],
      {},
    );
    return merge.success ? (merge.result.rules ?? []).map((r) => r.id) : null;
  };

  it("keeps a production experiment rule first", () => {
    const rule = added(experimentRule({ allEnvironments: true }));
    expect(publish([edited, staging], [rule, everywhere, staging])).toEqual([
      "fr_new",
      "fr_everywhere",
      "fr_staging",
    ]);
  });

  it("puts it above an experiment rule published in the meantime", () => {
    const scope: Scope = {
      allEnvironments: false,
      environments: ["production"],
    };
    const earlier = added(experimentRule(scope), "fr_earlier");
    const rule = added(experimentRule(scope));
    expect(
      publish([earlier, everywhere, staging], [rule, everywhere, staging]),
    ).toEqual(["fr_new", "fr_earlier", "fr_everywhere", "fr_staging"]);
  });

  it("keeps an experiment rule for other environments last", () => {
    const rule = added(
      experimentRule({ allEnvironments: false, environments: ["staging"] }),
    );
    expect(publish([edited, staging], [everywhere, staging, rule])).toEqual([
      "fr_everywhere",
      "fr_staging",
      "fr_new",
    ]);
  });

  it("appends a rule of another type the draft added on top, as upstream does", () => {
    const rule = added(forceRule({ allEnvironments: true }));
    expect(publish([edited, staging], [rule, everywhere, staging])).toEqual([
      "fr_everywhere",
      "fr_staging",
      "fr_new",
    ]);
  });
});
