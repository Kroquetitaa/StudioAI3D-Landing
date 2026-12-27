import { DatabaseSync } from 'node:sqlite';

// Pruebas aisladas con SQLite real y transacciones equivalentes a D1.batch.
export function fixtureDB(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec('PRAGMA foreign_keys = ON');
  const counts = db.prepare('SELECT total_changes() AS total, changes() AS direct');
  const binding = {
    prepare(sql) {
      let args = [];
      function execute() {
        // La tabla puede crearse en una sentencia anterior del mismo lote.
        const before = counts.get().total;
        const results = db.prepare(sql).all(...args).map(row => ({ ...row }));
        const { total, direct } = counts.get();
        const changes = total === before ? 0 : direct;
        return { success: true, meta: { changes }, results };
      }
      return {
        bind(...values) { args = values; return this; },
        run: execute,
        all: execute,
        first(column) {
          const [row] = execute().results;
          if (!row) return null;
          if (column === undefined) return row;
          if (!Object.hasOwn(row, column)) throw new Error('D1_COLUMN_NOTFOUND');
          return row[column];
        }
      };
    },
    batch(statements) {
      db.exec('BEGIN');
      try {
        const results = statements.map(stmt => stmt.run());
        db.exec('COMMIT');
        return results;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  };
  return {db,binding};
}
