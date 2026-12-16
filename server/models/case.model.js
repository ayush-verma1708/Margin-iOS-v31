export function createCaseModel(pool) {
  return {
    async listForUser(ownerId) {
      const { rows } = await pool.query(
        `SELECT id, name, metadata, last_opened_at, created_at, updated_at
         FROM cases WHERE owner_id = $1 ORDER BY updated_at DESC, name`,
        [ownerId],
      );
      return rows;
    },
    async findForUser(ownerId, id) {
      const { rows } = await pool.query(
        `SELECT id, owner_id, name, metadata, last_opened_at, created_at, updated_at
         FROM cases WHERE owner_id = $1 AND id = $2`,
        [ownerId, id],
      );
      return rows[0] || null;
    },
    async create({ id, ownerId, name }) {
      const { rows } = await pool.query(
        `INSERT INTO cases (id, owner_id, name)
         VALUES ($1, $2, $3)
         RETURNING id, owner_id, name, metadata, last_opened_at, created_at, updated_at`,
        [id, ownerId, name],
      );
      return rows[0];
    },
    async rename(ownerId, id, name) {
      const { rows } = await pool.query(
        `UPDATE cases SET name = $3, updated_at = now()
         WHERE owner_id = $1 AND id = $2
         RETURNING id, owner_id, name, metadata, last_opened_at, created_at, updated_at`,
        [ownerId, id, name],
      );
      return rows[0] || null;
    },
    async updateMetadata(ownerId, id, metadata) {
      const { rows } = await pool.query(
        `UPDATE cases SET metadata = $3::jsonb, updated_at = now()
         WHERE owner_id = $1 AND id = $2
         RETURNING id, owner_id, name, metadata, last_opened_at, created_at, updated_at`,
        [ownerId, id, JSON.stringify(metadata)],
      );
      return rows[0] || null;
    },
    async remove(ownerId, id) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows: documents } = await client.query(
          `SELECT d.storage_key FROM documents d JOIN cases c ON c.id = d.case_id
           WHERE c.owner_id = $1 AND c.id = $2`,
          [ownerId, id],
        );
        const result = await client.query(
          'DELETE FROM cases WHERE owner_id = $1 AND id = $2',
          [ownerId, id],
        );
        await client.query('COMMIT');
        return { removed: result.rowCount > 0, storageKeys: documents.map(item => item.storage_key) };
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    async touch(ownerId, id) {
      const { rows } = await pool.query(
        `UPDATE cases SET last_opened_at = now(), updated_at = now()
         WHERE owner_id = $1 AND id = $2
         RETURNING id, owner_id, name, metadata, last_opened_at, created_at, updated_at`,
        [ownerId, id],
      );
      return rows[0] || null;
    },
  };
}
