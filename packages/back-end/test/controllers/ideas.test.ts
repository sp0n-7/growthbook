import { getIdea, getIdeas, postVote } from "../../src/controllers/ideas";
import { getIdeaById, getIdeasByOrganization } from "../../src/services/ideas";
import { getContextFromReq } from "../../src/services/organizations";

jest.mock("../../src/services/organizations", () => ({
  getContextFromReq: jest.fn(),
}));

jest.mock("../../src/services/ideas", () => ({
  getIdeaById: jest.fn(),
  getIdeasByOrganization: jest.fn(),
}));

describe("idea read access", () => {
  const res = {
    json: jest.fn(),
    status: jest.fn().mockReturnThis(),
  };

  const hidden = { id: "idea_1", organization: "org_1", project: "prj_hidden" };
  const open = { id: "idea_2", organization: "org_1", project: "prj_open" };

  beforeEach(() => {
    jest.clearAllMocks();
    (getContextFromReq as jest.Mock).mockReturnValue({
      org: { id: "org_1" },
      userId: "u_1",
      permissions: {
        canReadSingleProjectResource: (project?: string) =>
          project !== "prj_hidden",
      },
    });
  });

  it("lists only ideas in projects the caller can read", async () => {
    (getIdeasByOrganization as jest.Mock).mockResolvedValue([hidden, open]);

    await getIdeas({ query: {} } as never, res as never);

    expect(res.json).toHaveBeenCalledWith({ status: 200, ideas: [open] });
  });

  it("answers an unreadable idea like a missing one", async () => {
    (getIdeaById as jest.Mock).mockResolvedValue(hidden);

    await getIdea({ params: { id: hidden.id } } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it("does not record a vote on an unreadable idea", async () => {
    const save = jest.fn();
    (getIdeaById as jest.Mock).mockResolvedValue({ ...hidden, save });

    await postVote(
      { params: { id: hidden.id }, body: { dir: 1 } } as never,
      res as never
    );

    expect(res.status).toHaveBeenCalledWith(403);
    expect(save).not.toHaveBeenCalled();
  });
});
