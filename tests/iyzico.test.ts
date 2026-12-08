import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { iyzicoAuthHeader } from "@/lib/payments/iyzico";

describe("iyzico IYZWSv2 imzası", () => {
  it("randomKey + yol + gövdeyi HMAC-SHA256 ile imzalar", () => {
    const cfg = { apiKey: "api-key", secretKey: "secret", baseUrl: "https://sandbox-api.iyzipay.com" };
    const body = JSON.stringify({ locale: "tr" });
    const header = iyzicoAuthHeader(cfg, "/payment/test", body, "123");
    expect(header.startsWith("IYZWSv2 ")).toBe(true);
    const decoded = Buffer.from(header.slice(8), "base64").toString("utf8");
    const sig = createHmac("sha256", "secret").update("123/payment/test" + body).digest("hex");
    expect(decoded).toBe(`apiKey:api-key&randomKey:123&signature:${sig}`);
  });
});
