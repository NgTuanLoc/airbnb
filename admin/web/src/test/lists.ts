// One of the API's list envelopes, filtered and paged the way the endpoint is asked to (search by title or name, status,
// ids, listingId, guestId, hostId, page); `total` stands in for a long list.
type Envelope = { data: readonly Record<string, unknown>[] };

export function listAnswer(envelope: Envelope, { total, text = "title" }: { total?: number; text?: string } = {}) {
  return (url: URL) => {
    const params = url.searchParams;
    const search = params.get("search")?.toLowerCase();
    const ids = params.get("ids")?.split(",");
    const items = envelope.data.filter(
      (item) =>
        (!search || String(item[text]).toLowerCase().includes(search)) &&
        (!params.get("status") || item.status === params.get("status")) &&
        ["listingId", "guestId", "hostId"].every((key) => !params.get(key) || item[key] === params.get(key)) &&
        (!ids || ids.includes(String(item.id))),
    );
    const page = Number(params.get("page") ?? 1);
    return Response.json({
      ...envelope,
      data: items,
      meta: { total: total ?? items.length, page, limit: 50 },
    });
  };
}
