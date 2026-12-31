import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { generateExperimentTrackingKey } from "shared/experiments";
import { ReqContextClass } from "back-end/src/services/context";
import { createExperiment } from "back-end/src/models/ExperimentModel";

// Citizen (DATA-120): createExperiment and the new experiment form must give a
// name the same tracking key. The form calls generateExperimentTrackingKey, so
// each case here also checks createExperiment against that function.

jest.mock("back-end/src/util/logger", () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

let mongo: MongoMemoryServer;

const context = () =>
  new ReqContextClass({
    org: {
      id: "org",
      name: "Org",
      ownerEmail: "admin@example.com",
      url: "",
      dateCreated: new Date(),
      members: [{ id: "admin", role: "admin" }],
    },
    user: { id: "admin", email: "admin@example.com" },
    auditUser: { id: "admin", email: "admin@example.com", name: "Admin" },
  });

const create = (name: string, trackingKey?: string) =>
  createExperiment({
    context: context(),
    data: {
      name,
      trackingKey,
      variations: [
        { id: "v0", key: "0", name: "Control", screenshots: [] },
        { id: "v1", key: "1", name: "Treatment", screenshots: [] },
      ],
    },
  });

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
}, 30000);
afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
beforeEach(async () => {
  await mongoose.connection.collection("experiments").deleteMany({});
});

describe("createExperiment tracking key", () => {
  it.each([
    ["checkoutRedesign20260115", "checkoutRedesign20260115"],
    ["Main Tab Sample Experiment", "Main-Tab-Sample-Experiment"],
    ["Sample Paywall IOS - 12/07/22", "Sample-Paywall-IOS-12/07/22"],
    ["031923 City-Wide Sample: NYC", "031923-City-Wide-Sample:-NYC"],
    ["  padded name  ", "padded-name"],
  ])("gives the name %j the key %j", async (name, key) => {
    const experiment = await create(name);
    expect(experiment.trackingKey).toBe(key);
    expect(await generateExperimentTrackingKey({ name })).toBe(key);
  });

  it("adds a number when another experiment has the key", async () => {
    await create("Sample Test");
    expect((await create("Sample Test")).trackingKey).toBe("Sample-Test-2");
    expect((await create("Sample Test")).trackingKey).toBe("Sample-Test-3");
  });

  it("keeps a tracking key that the caller supplies", async () => {
    const experiment = await create("Sample Test", "My Own Key");
    expect(experiment.trackingKey).toBe("My Own Key");
  });
});
