// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const pushToDevices = vi.fn();
vi.mock("web-push", () => ({ sendNotification: vi.fn(), WebPushError: class extends Error {} }));
vi.mock("@/lib/push/send", async (original) => ({
  ...(await original<typeof import("@/lib/push/send")>()),
  pushToDevices: (...args: unknown[]) => pushToDevices(...args),
}));

const { POST } = await import("./route");

const body = {
  notice: { id: "7d1c3c62-0f8e-4b8a-9d0e-2a3b4c5d6e7f", kind: "scheduled", body: "Scheduled: Wed, Jan 13, arriving 7:30 AM" },
  subscriptions: [{ endpoint: "https://push.example/a", keys: { p256dh: "k", auth: "a" } }],
};
const call = (payload: unknown, auth?: string) =>
  POST(
    new Request("http://localhost/api/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(auth ? { Authorization: auth } : {}) },
      body: JSON.stringify(payload),
    }),
  );

describe("push route", () => {
  beforeEach(() => {
    vi.stubEnv("PUSH_SECRET", "s3cret");
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "pub");
    vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
    pushToDevices.mockResolvedValue({ sent: 0, gone: ["https://push.example/a"] });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    pushToDevices.mockReset();
  });

  it("refuses calls without the shared secret", async () => {
    expect((await call(body)).status).toBe(401);
    expect((await call(body, "Bearer wrong")).status).toBe(401);
    vi.stubEnv("PUSH_SECRET", "");
    expect((await call(body, "Bearer ")).status).toBe(401);
    expect(pushToDevices).not.toHaveBeenCalled();
  });

  it("refuses a bad request", async () => {
    expect((await call({ ...body, subscriptions: [] }, "Bearer s3cret")).status).toBe(400);
    expect((await call({ ...body, subscriptions: [{ endpoint: "http://x.example", keys: { p256dh: "k", auth: "a" } }] }, "Bearer s3cret")).status).toBe(400);
  });

  it("says when phone notices aren't set up", async () => {
    vi.stubEnv("VAPID_PRIVATE_KEY", "");
    expect((await call(body, "Bearer s3cret")).status).toBe(503);
  });

  it("sends the notice text only, opens it when tapped, and reports gone devices", async () => {
    const res = await call(body, "Bearer s3cret");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('{"gone":["https://push.example/a"]}');
    expect(pushToDevices).toHaveBeenCalledWith(
      body.subscriptions,
      {
        title: "ContractorCRM",
        body: "Scheduled: Wed, Jan 13, arriving 7:30 AM",
        url: `/notices/${body.notice.id}/open`,
        tag: body.notice.id,
      },
      expect.objectContaining({ publicKey: "pub", privateKey: "priv" }),
    );
  });
});
