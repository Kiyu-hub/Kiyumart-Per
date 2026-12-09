import { expect, test } from "@playwright/test";
import { getTestToken } from "./test-utils";

test("admin can read and send messages in the seller group chat", async ({ request }) => {
  const adminToken = await getTestToken(request, "admin@kiyumart.com");
  const headers = { Authorization: `Bearer ${adminToken}` };

  const messagesRes = await request.get("http://localhost:5000/api/group-chat/sellers/messages?limit=1", { headers });
  expect(messagesRes.ok()).toBeTruthy();

  const message = `Seller group admin access check ${Date.now()}`;
  const sendRes = await request.post("http://localhost:5000/api/group-chat/sellers/messages", {
    headers,
    data: { message },
  });
  expect(sendRes.ok()).toBeTruthy();

  const sentMessage = await sendRes.json();
  expect(sentMessage.message).toBe(message);
  expect(sentMessage.senderRole).toBe("admin");
});
