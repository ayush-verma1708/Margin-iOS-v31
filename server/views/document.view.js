export function documentView(item) {
  return {
    id: item.id,
    caseId: item.case_id,
    name: item.original_name,
    size: Number(item.byte_size),
    createdAt: item.created_at,
  };
}
