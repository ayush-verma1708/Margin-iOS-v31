export function recordView(item) {
  return {
    id: item.record_id,
    collection: item.collection,
    data: item.data,
    updatedAt: item.updated_at,
  };
}
