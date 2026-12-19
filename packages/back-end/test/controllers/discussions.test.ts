import {
  getDiscussion,
  getRecentDiscussions,
} from "../../src/controllers/discussions";
import {
  getDiscussionByParent,
  getLastNDiscussions,
  getProjectsByParentId,
} from "../../src/services/discussions";
import { getContextFromReq } from "../../src/services/organizations";

jest.mock("../../src/services/organizations", () => ({
  getContextFromReq: jest.fn(),
}));

jest.mock("../../src/services/discussions", () => ({
  addComment: jest.fn(),
  getDiscussionByParent: jest.fn(),
  getLastNDiscussions: jest.fn(),
  getProjectsByParentId: jest.fn(),
}));

describe("discussion read access", () => {
  const res = {
    json: jest.fn(),
    status: jest.fn().mockReturnThis(),
  };

  const discussion = (parentId: string) => ({
    id: "com_" + parentId,
    parentType: "experiment",
    parentId,
    comments: [
      {
        content: "about " + parentId,
        date: new Date(),
        userId: "u_1",
        userName: "",
        userEmail: "",
      },
    ],
  });

  beforeEach(() => {
    jest.clearAllMocks();
    (getContextFromReq as jest.Mock).mockReturnValue({
      org: { id: "org_1" },
      permissions: {
        canReadMultiProjectResource: (projects: string[]) =>
          !projects.includes("prj_hidden"),
        throwPermissionError: () => {
          throw new Error("You do not have permission");
        },
      },
    });
    (getProjectsByParentId as jest.Mock).mockImplementation(
      async (_context, _type, id: string) => {
        if (id === "exp_missing") throw new Error("Experiment not found");
        return id === "exp_hidden" ? ["prj_hidden"] : ["prj_open"];
      }
    );
  });

  it("does not return a discussion whose parent the caller cannot read", async () => {
    for (const parentId of ["exp_hidden", "exp_missing"]) {
      const req = { params: { parentType: "experiment", parentId } };
      await expect(getDiscussion(req as never, res as never)).rejects.toThrow(
        "You do not have permission"
      );
    }
    expect(getDiscussionByParent).not.toHaveBeenCalled();
  });

  it("returns a discussion whose parent the caller can read", async () => {
    (getDiscussionByParent as jest.Mock).mockResolvedValue(
      discussion("exp_open")
    );
    const req = { params: { parentType: "experiment", parentId: "exp_open" } };

    await getDiscussion(req as never, res as never);

    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("leaves unreadable parents out of recent discussions", async () => {
    (getLastNDiscussions as jest.Mock).mockResolvedValue([
      discussion("exp_hidden"),
      discussion("exp_open"),
    ]);
    const req = { params: { num: "10" } };

    await getRecentDiscussions(req as never, res as never);

    const { discussions } = res.json.mock.calls[0][0];
    expect(discussions.map((d: { parentId: string }) => d.parentId)).toEqual([
      "exp_open",
    ]);
  });
});
