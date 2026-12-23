import { Request } from "express";
import { getPayloadParamsFromApiKey } from "../../src/controllers/features";
import { lookupOrganizationByApiKey } from "../../src/models/ApiKeyModel";

jest.mock("../../src/models/ApiKeyModel", () => ({
  ...jest.requireActual("../../src/models/ApiKeyModel"),
  lookupOrganizationByApiKey: jest.fn(),
}));

describe("getPayloadParamsFromApiKey with a legacy key", () => {
  const req = (project?: unknown) =>
    (({
      query: project === undefined ? {} : { project },
    } as unknown) as Request);

  const mockKey = (project?: string) =>
    (lookupOrganizationByApiKey as jest.Mock).mockResolvedValue({
      organization: "org_1",
      environment: "production",
      project,
    });

  it("keeps a key limited to one project in that project", async () => {
    mockKey("prj_own");
    const params = await getPayloadParamsFromApiKey("key_1", req("prj_other"));
    expect(params.projects).toEqual(["prj_own"]);
  });

  it("lets a key with no project pick one with ?project=", async () => {
    mockKey();
    expect(
      (await getPayloadParamsFromApiKey("key_1", req("prj_other"))).projects
    ).toEqual(["prj_other"]);
    expect((await getPayloadParamsFromApiKey("key_1", req())).projects).toEqual(
      []
    );
    expect(
      (await getPayloadParamsFromApiKey("key_1", req(["a", "b"]))).projects
    ).toEqual([]);
  });
});
