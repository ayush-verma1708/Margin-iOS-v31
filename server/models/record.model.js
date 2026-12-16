export function createRecordModel(pool) {
  return {
    async listForCase(ownerId, caseId, collection) {
      const values = [ownerId, caseId];
      let filter = '';
      if (collection) {
        values.push(collection);
        filter = ' AND r.collection = $3';
      }
      const { rows } = await pool.query(
        `SELECT r.record_id, r.collection, r.data, r.updated_at
         FROM case_records r
         JOIN cases c ON c.id = r.case_id
         WHERE c.owner_id = $1 AND r.case_id = $2${filter}
         ORDER BY r.collection, r.record_id`,
        values,
      );
      return rows;
    },
    async save(ownerId, caseId, collection, recordId, data) {
      const { rows } = await pool.query(
        `INSERT INTO case_records (case_id, collection, record_id, data)
         SELECT c.id, $3, $4, $5::jsonb
         FROM cases c WHERE c.owner_id = $1 AND c.id = $2
         ON CONFLICT (case_id, collection, record_id)
         DO UPDATE SET data = EXCLUDED.data, updated_at = now()
         RETURNING record_id, collection, data, updated_at`,
        [ownerId, caseId, collection, recordId, JSON.stringify(data)],
      );
      return rows[0] || null;
    },
    async remove(ownerId, caseId, collection, recordId) {
      const result = await pool.query(
        `DELETE FROM case_records r USING cases c
         WHERE c.id = r.case_id AND c.owner_id = $1 AND r.case_id = $2
           AND r.collection = $3 AND r.record_id = $4`,
        [ownerId, caseId, collection, recordId],
      );
      return result.rowCount > 0;
    },
  };
}
