export function caseView(item) {
  return {
    id: item.id,
    name: item.name,
    metadata: item.metadata || {},
    lastOpenedAt: item.last_opened_at,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
  };
}
