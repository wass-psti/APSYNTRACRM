// Compare freshly authorized projection to a cached or in-flight board detail.
// This is defense-in-depth; the database remains the confidentiality boundary.
export function usesStatusViewProjection(detail){
 return detail?.status_view_projection_version===1;
}
export function sameBoardColumnProjection(snapshot,latest){
 if(!snapshot?.board||!latest?.board||
    snapshot.board.id!==latest.board.id||
    snapshot.board.workspace_id!==latest.board.workspace_id||
    !Array.isArray(snapshot.columns)||!Array.isArray(latest.columns))return false;
 const ids=cols=>cols.map(c=>c?.id).sort();
 return JSON.stringify(ids(snapshot.columns))===JSON.stringify(ids(latest.columns));
}
export function sameBoardProjectionRevision(snapshot,latest){
 return sameBoardColumnProjection(snapshot,latest)&&
  Number.isFinite(Date.parse(snapshot.board.updated_at))&&
  Date.parse(snapshot.board.updated_at)===Date.parse(latest.board.updated_at)&&
  (!usesStatusViewProjection(snapshot)||usesStatusViewProjection(latest));
}
