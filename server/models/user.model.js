export function createUserModel(pool) {
  return {
    async findByEmail(email) {
      const { rows } = await pool.query(
        'SELECT id, email, password_hash FROM users WHERE email = $1',
        [email],
      );
      return rows[0] || null;
    },
    async create({ id, email, passwordHash }) {
      const { rows } = await pool.query(
        'INSERT INTO users (id, email, password_hash) VALUES ($1, $2, $3) RETURNING id, email',
        [id, email, passwordHash],
      );
      return rows[0];
    },
  };
}
