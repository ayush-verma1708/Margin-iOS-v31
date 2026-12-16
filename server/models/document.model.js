export function createDocumentModel(pool) {
  return {
    async listForCase(ownerId, caseId) {
      const { rows } = await pool.query(
        `SELECT d.id, d.case_id, d.original_name, d.byte_size, d.created_at
         FROM documents d JOIN cases c ON c.id = d.case_id
         WHERE c.owner_id = $1 AND d.case_id = $2
         ORDER BY d.created_at, d.id`,
        [ownerId, caseId],
      );
      return rows;
    },
    async findForUser(ownerId, caseId, id) {
      const { rows } = await pool.query(
        `SELECT d.id, d.case_id, d.original_name, d.byte_size, d.storage_key, d.created_at
         FROM documents d JOIN cases c ON c.id = d.case_id
         WHERE c.owner_id = $1 AND d.case_id = $2 AND d.id = $3`,
        [ownerId, caseId, id],
      );
      return rows[0] || null;
    },
    async save({ id, caseId, ownerId, name, size, storageKey }) {
      const { rows } = await pool.query(
        `WITH previous AS (
           SELECT storage_key FROM documents WHERE id = $3 AND case_id = $2
         ), saved AS (
           INSERT INTO documents (id, case_id, original_name, byte_size, storage_key)
           SELECT $3, c.id, $4, $5, $6 FROM cases c
           WHERE c.owner_id = $1 AND c.id = $2
           ON CONFLICT (id) DO UPDATE SET original_name = EXCLUDED.original_name,
             byte_size = EXCLUDED.byte_size, storage_key = EXCLUDED.storage_key
           WHERE documents.case_id = EXCLUDED.case_id
           RETURNING id, case_id, original_name, byte_size, created_at
         )
         SELECT saved.*, previous.storage_key AS previous_storage_key
         FROM saved LEFT JOIN previous ON true`,
        [ownerId, caseId, id, name, size, storageKey],
      );
      return rows[0] || null;
    },
    async remove(ownerId, caseId, id) {
      const { rows } = await pool.query(
        `DELETE FROM documents d USING cases c
         WHERE c.id = d.case_id AND c.owner_id = $1 AND d.case_id = $2 AND d.id = $3
         RETURNING d.storage_key`,
        [ownerId, caseId, id],
      );
      return rows[0] || null;
    },
  };
}
