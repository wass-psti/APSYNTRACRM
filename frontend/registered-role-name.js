/** Presentation only: account identifiers remain in the existing operations. */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function registeredRoleName(value){
 const name=typeof value==='string'?value.trim():'';
 return name&&!uuid.test(name)?name:'Registered name unavailable';
}
export function registeredRoleNameMap(snapshot,workspaceId){
 if(snapshot?.adminVerified!==true||snapshot.workspaceId!==workspaceId||!Array.isArray(snapshot.users))return new Map();
 return new Map(snapshot.users.filter(u=>typeof u.id==='string'&&registeredRoleName(u.name)!=='Registered name unavailable').map(u=>[u.id,registeredRoleName(u.name)]));
}
