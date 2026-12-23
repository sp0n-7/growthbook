import express from "express";
import request from "supertest";
import { uploadRouter } from "../../src/routers/upload/upload.router";
import { getContextFromReq } from "../../src/services/organizations";

jest.mock("../../src/services/organizations", () => ({
  getContextFromReq: jest.fn(),
}));

jest.mock("../../src/services/files", () => ({
  getImageData: () => {
    const { Readable } = jest.requireActual("stream");
    return Readable.from(["img"]);
  },
  uploadFile: jest.fn(),
}));

const app = express().use("/upload", uploadRouter);

// These paths end in an image extension, which CDNs cache by default.
it("GET /upload/:path is marked no-store", async () => {
  (getContextFromReq as jest.Mock).mockReturnValue({ org: { id: "org_1" } });
  const res = await request(app).get("/upload/org_1/2026-01/img_1.png");
  expect(res.status).toBe(200);
  expect(res.headers["cache-control"]).toBe("no-store");
});
