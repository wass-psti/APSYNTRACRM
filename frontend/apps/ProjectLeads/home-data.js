// Use existing signed bounded reads. Never present page counts as global totals.
export async function loadHomeSnapshot(repository){
 const [leads,clients]=await Promise.all([repository.registry({limit:25}),repository.clients({limit:25})]);
 const items=leads.items;
 const count=(label,value,view)=>({label,value,view});
 return {
  cards:[count("Leads on first page",items.length,"registry"),
   count("Engineering",items.filter(row=>row.stage?.key==="engineering").length,"pipeline"),
   count("Quoted",items.filter(row=>row.stage?.key==="quoted").length,"pipeline"),
   count("Stuck",items.filter(row=>row.stage?.key==="stuck").length,"pipeline"),
   count("Clients on first page",clients.items.length,"clients")],
  recent:items.slice(0,8),
  leadsHaveMore:leads.nextCursor!==null,clientsHaveMore:clients.nextCursor!==null
 };
}
