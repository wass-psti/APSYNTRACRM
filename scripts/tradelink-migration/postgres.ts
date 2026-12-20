import type { MigrationDatabase, MigrationTransaction, HistoricalCommand } from './persist.ts';

// A dedicated, already authenticated PostgreSQL connection. Never use a
// pooled query method that may switch connections during a transaction.
export interface SqlConnection {
  query(sql: string, values?: unknown[]): Promise<{rows: Record<string, unknown>[]}>;
}
export function postgresMigrationDatabase(connection: SqlConnection, boardId: string, workspaceId: string): MigrationDatabase {
  let active = false;
  return {
    async transaction<T>(work: (tx: MigrationTransaction) => Promise<T>): Promise<T> {
      if (active) throw new Error('Use a separate connection for concurrent imports');
      active = true;
      const query = (sql: string, values: unknown[] = []) => connection.query(sql, values);
      try {
        await query('BEGIN');
        const tx: MigrationTransaction = {
          async lockDocument(id) {
            await query('SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended($1::uuid::text,0))',[id]);
          },
          async lockSequence(type) {
            await query('INSERT INTO private.tradelink_document_sequences(board_id,workspace_id,document_type,next_number) VALUES($1,$2,$3,11130) ON CONFLICT(board_id,workspace_id,document_type) DO NOTHING',[boardId,workspaceId,type]);
            await query('SELECT next_number FROM private.tradelink_document_sequences WHERE board_id=$1 AND workspace_id=$2 AND document_type=$3 FOR UPDATE',[boardId,workspaceId,type]);
          },
          async findEvidence(sourceId) {
            const result = await query('SELECT command FROM private.tradelink_historical_import_evidence WHERE board_id=$1 AND workspace_id=$2 AND source_id=$3',[boardId,workspaceId,sourceId]);
            return (result.rows[0]?.command as HistoricalCommand | undefined) ?? null;
          },
          async numberExists(number) {
            const result = await query('SELECT EXISTS(SELECT 1 FROM public.tradelink_documents WHERE board_id=$1 AND workspace_id=$2 AND document_number=$3) AS found',[boardId,workspaceId,number]);
            return result.rows[0]?.found === true;
          },
          async validate(payload) {
            const result = await query('SELECT private.tl03_validate_draft($1::jsonb) AS payload',[JSON.stringify(payload)]);
            return result.rows[0].payload as Record<string,unknown>;
          },
          async saveDraft(id,payload) {
            const result = await query("SELECT private.tl03_save($1::uuid,$2::uuid,0,'create',$3::jsonb,'draft') AS receipt",[boardId,id,JSON.stringify(payload)]);
            return result.rows[0].receipt as {documentId:string;state:string};
          },
          async storeEvidence(command) {
            await query('INSERT INTO private.tradelink_historical_import_evidence(board_id,workspace_id,source_id,document_id,command) VALUES($1,$2,$3,$4,$5::jsonb)',[boardId,workspaceId,command.sourceId,command.documentId,JSON.stringify(command)]);
          }
        };
        const result = await work(tx);
        await query('COMMIT');
        return result;
      } catch (error) {
        await query('ROLLBACK');
        throw error;
      } finally { active = false; }
    }
  };
}
