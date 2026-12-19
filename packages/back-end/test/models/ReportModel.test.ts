import { ReportInterface } from "../../types/report";
import {
  canReadReport,
  isReportSharedWithUser,
} from "../../src/models/ReportModel";
import { getExperimentById } from "../../src/models/ExperimentModel";

jest.mock("../../src/models/ExperimentModel", () => ({
  getExperimentById: jest.fn(),
  getExperimentsByIds: jest.fn(),
  getAllExperiments: jest.fn(),
}));

const report = (fields: Record<string, unknown>) =>
  ({ userId: "u_owner", ...fields } as ReportInterface);

describe("isReportSharedWithUser", () => {
  it("always shows a report to its owner, and ownerless reports to anyone", () => {
    expect(
      isReportSharedWithUser(report({ status: "private" }), "u_owner")
    ).toBe(true);
    expect(
      isReportSharedWithUser(
        report({ status: "private", userId: undefined }),
        "u_other"
      )
    ).toBe(true);
  });

  it("hides private reports from other users and from callers with no user", () => {
    const priv = report({ status: "private" });
    expect(isReportSharedWithUser(priv, "u_other")).toBe(false);
    expect(isReportSharedWithUser(priv, "")).toBe(false);
    expect(isReportSharedWithUser(priv, undefined)).toBe(false);
  });

  it("shows published reports and ones saved before the status existed", () => {
    expect(
      isReportSharedWithUser(report({ status: "published" }), "u_other")
    ).toBe(true);
    expect(isReportSharedWithUser(report({}), "u_other")).toBe(true);
  });
});

describe("canReadReport", () => {
  const context = { userId: "u_other", org: { id: "org_1" } } as never;

  beforeEach(() => jest.clearAllMocks());

  it("follows read access to the report's experiment", async () => {
    const r = report({ status: "published", experimentId: "exp_1" });

    (getExperimentById as jest.Mock).mockResolvedValue(null);
    expect(await canReadReport(context, r)).toBe(false);

    (getExperimentById as jest.Mock).mockResolvedValue({ id: "exp_1" });
    expect(await canReadReport(context, r)).toBe(true);
  });

  it("does not look up the experiment for someone else's private report", async () => {
    const r = report({ status: "private", experimentId: "exp_1" });
    expect(await canReadReport(context, r)).toBe(false);
    expect(getExperimentById).not.toHaveBeenCalled();
  });
});
