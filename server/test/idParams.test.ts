import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { signToken } from "../src/auth.js";
import { pool } from "../src/db.js";

const app = createApp();
const auth = `Bearer ${signToken({ id: 1, email: "admin@example.com", name: "admin", role: "admin" })}`;

afterAll(() => pool.end());

// Every one of these is rejected before any query runs, so no database is needed.
describe("malformed :id params are a 400, not a database error", () => {
  const badIds = ["abc", "1.5", "-3", "0", "1e3", "99999999999", "2147483648"];

  it.each(badIds)("GET /api/orders/%s", async (id) => {
    const res = await request(app).get(`/api/orders/${id}`).set("Authorization", auth).expect(400);
    expect(res.body).toEqual({ error: "invalid id" });
  });

  it("GET /api/products/:id", async () => {
    await request(app).get("/api/products/abc").set("Authorization", auth).expect(400);
  });

  it("GET /api/customers/:id", async () => {
    await request(app).get("/api/customers/abc").set("Authorization", auth).expect(400);
  });

  it("PUT /api/products/:id", async () => {
    await request(app)
      .put("/api/products/abc")
      .set("Authorization", auth)
      .send({ sku: "SKU-1", name: "Widget", price: 9.99 })
      .expect(400, { error: "invalid id" });
  });

  it("POST /api/products/:id/adjust", async () => {
    await request(app)
      .post("/api/products/abc/adjust")
      .set("Authorization", auth)
      .send({ delta: 5, reason: "restock" })
      .expect(400, { error: "invalid id" });
  });

  it("POST /api/orders/:id/status", async () => {
    await request(app)
      .post("/api/orders/abc/status")
      .set("Authorization", auth)
      .send({ status: "processing" })
      .expect(400, { error: "invalid id" });
  });

  it("POST /api/orders/:id/cancel", async () => {
    await request(app).post("/api/orders/abc/cancel").set("Authorization", auth).send({}).expect(400);
  });

  it("PATCH /api/users/:id", async () => {
    await request(app).patch("/api/users/abc").set("Authorization", auth).send({ name: "x" }).expect(400);
  });

  it("still checks permissions first", async () => {
    const support = `Bearer ${signToken({ id: 2, email: "support@example.com", name: "support", role: "support" })}`;
    await request(app).post("/api/orders/abc/status").set("Authorization", support).send({ status: "shipped" }).expect(403);
  });
});
