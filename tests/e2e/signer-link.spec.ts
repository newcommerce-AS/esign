import { test, expect, request } from "@playwright/test";
import { getSignTokensForRequest } from "./helpers";

test("sender can fetch a signer's sign_url with the lookup token", async ({ baseURL }) => {
  const api = await request.newContext({ baseURL });
  const create = await api.post("/api/v1/signing-requests", {
    data: {
      sender_email: "ole+e2e@example.com",
      document: { filename: "g.txt", format: "text", content_base64: Buffer.from("x").toString("base64") },
      signers: [{ name: "Simon", email: "simon+e2e@example.com" }],
    },
  });
  const body = await create.json();
  const [s] = await getSignTokensForRequest(body.id);

  const link = await api.get(`/api/v1/signing-requests/${body.id}/signers/${s.id}/link`, {
    headers: { "x-lookup-token": body.sender_lookup_token },
  });
  expect(link.ok()).toBeTruthy();
  const linkBody = await link.json();
  expect(linkBody.sign_url).toContain(`/sign/${s.signToken}`);
});

test("fetching a signer's sign_url with the wrong lookup token is rejected", async ({ baseURL }) => {
  const api = await request.newContext({ baseURL });
  const create = await api.post("/api/v1/signing-requests", {
    data: {
      sender_email: "ole+e2e@example.com",
      document: { filename: "g.txt", format: "text", content_base64: Buffer.from("x").toString("base64") },
      signers: [{ name: "Simon", email: "simon+e2e@example.com" }],
    },
  });
  const body = await create.json();
  const [s] = await getSignTokensForRequest(body.id);

  const link = await api.get(`/api/v1/signing-requests/${body.id}/signers/${s.id}/link`, {
    headers: { "x-lookup-token": "wrong-token" },
  });
  expect(link.status()).toBe(401);
});
