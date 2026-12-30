import { liveClient, liveIt } from "../testing/live";
import { loadExtras } from "./extras";
import { groupNotices, loadNotices } from "./NotificacionesScreen";

const plain = (x: unknown) => expect(JSON.parse(JSON.stringify(x))).toEqual(x);

liveIt("reads what surrounds Hoy and the notifications as plain JSON", async () => {
  const { client, userId } = await liveClient();
  const extras = await loadExtras(client, userId);
  expect(extras.month).not.toBeNull();
  expect(extras.totalCheckins).not.toBeNull();
  plain(extras);
  const notices = await loadNotices(client, userId);
  plain(notices);
  expect(groupNotices(notices).flatMap((g) => g.items)).toHaveLength(notices.list.length);
});
