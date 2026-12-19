import { putOrganization } from "../../src/routers/organizations/organizations.controller";
import { getContextFromReq } from "../../src/services/organizations";
import { getUserByEmail } from "../../src/models/UserModel";
import { updateOrganization } from "../../src/models/OrganizationModel";
import { sendOwnerEmailChangeEmail } from "../../src/services/email";

jest.mock("../../src/services/organizations", () => ({
  getContextFromReq: jest.fn(),
}));

jest.mock("../../src/models/UserModel", () => ({
  getUserByEmail: jest.fn(),
}));

jest.mock("../../src/models/OrganizationModel", () => ({
  updateOrganization: jest.fn(),
}));

jest.mock("../../src/services/email", () => ({
  sendOwnerEmailChangeEmail: jest.fn(),
}));

describe("putOrganization owner change", () => {
  const res = {
    json: jest.fn(),
    status: jest.fn().mockReturnThis(),
  };

  const request = (ownerEmail: string) => ({
    body: { ownerEmail },
    email: "admin@example.com",
    audit: jest.fn(),
    log: { error: jest.fn() },
  });

  beforeEach(() => {
    jest.clearAllMocks();
    (getContextFromReq as jest.Mock).mockReturnValue({
      org: {
        id: "org_1",
        name: "Org",
        ownerEmail: "old@example.com",
        members: [{ id: "u_member" }],
      },
      permissions: { canManageOrgSettings: () => true },
    });
  });

  it("rejects an account that is not a member of the organization", async () => {
    (getUserByEmail as jest.Mock).mockResolvedValue({
      id: "u_outsider",
      email: "outsider@example.com",
    });

    await putOrganization(
      request("outsider@example.com") as never,
      res as never
    );

    expect(res.status).toHaveBeenCalledWith(400);
    expect(updateOrganization).not.toHaveBeenCalled();
    expect(sendOwnerEmailChangeEmail).not.toHaveBeenCalled();
  });

  it("stores the member's own email as the new owner", async () => {
    (getUserByEmail as jest.Mock).mockResolvedValue({
      id: "u_member",
      email: "member@example.com",
    });

    await putOrganization(request("Member@Example.com") as never, res as never);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(updateOrganization).toHaveBeenCalledWith("org_1", {
      ownerEmail: "member@example.com",
    });
  });
});
