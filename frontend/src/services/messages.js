// A snapshot can arrive after the send response or a reconnect, in either order.
export function mergeMessages(current, incoming) {
  const byId = new Map(current.map(message => [String(message.id), message]));
  for (const message of incoming) byId.set(String(message.id), message);
  return [...byId.values()].sort((a, b) => a.createdAt - b.createdAt || a.id - b.id);
}
