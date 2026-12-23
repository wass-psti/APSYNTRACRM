import {PROJECT_LEADS_APPLICATION} from "./registration.js";
const ROOT=PROJECT_LEADS_APPLICATION.route;
// Navigation groups adapted from the certified standalone AppShell.
// Do not activate an entry until its native business contracts are qualified.
const groups=[
  [
    "Workspace",
    [
      [
        "Home",
        "house",
        "home"
      ],
      [
        "Pipeline",
        "columns-3",
        "pipeline"
      ],
      [
        "All leads",
        "clipboard-list",
        "registry"
      ],
      [
        "Clients",
        "building-2",
        "clients"
      ],
      [
        "Knowledge base",
        "book-open",
        "knowledge"
      ]
    ]
  ],
  [
    "Commercial",
    [
      [
        "Product catalog",
        "clipboard-list",
        "products"
      ],
      [
        "Suppliers",
        "truck",
        "suppliers"
      ],
      [
        "Supplier RFQs",
        "clipboard-check",
        "rfqs"
      ],
      [
        "Quotes",
        "file-text",
        "quotes"
      ]
    ]
  ],
  [
    "Delivery",
    [
      [
        "Projects",
        "briefcase",
        "projects"
      ]
    ]
  ],
  [
    "Insights",
    [
      [
        "Dashboards",
        "chart-no-axes-column",
        "dashboards"
      ]
    ]
  ],
  [
    "People",
    [
      [
        "Team directory",
        "users",
        "team-directory"
      ],
      [
        "Team workload",
        "users",
        "team-workload"
      ]
    ]
  ],
  [
    "Administration",
    [
      [
        "Settings",
        "settings",
        "settings"
      ],
      [
        "Role Configuration",
        "shield-check",
        "roles"
      ]
    ]
  ]
];


const ids=groups.flatMap(([,items])=>items.map(([, ,id])=>id));
export function projectLeadsHref(id){
 return id!=="registry"&&ids.includes(id)?ROOT+"/"+id:ROOT;
}
export function parseProjectLeadsView(hash){
 return ids.find(id=>projectLeadsHref(id)===hash)??null;
}

// One signed projection for both menus. A disabled native destination is not a link.
export function projectLeadsNavigation({canManageRoles=false,catalogEnabled=false,rfqEnabled=false,teamEnabled=false,quotesEnabled=false,commercial=false}={}){
 return groups.map(([group,items])=>[group,items.flatMap(([label,icon,id])=>{
  if(id==="roles"&&!canManageRoles||id==="suppliers"&&catalogEnabled&&!commercial)return [];
  const disabled=(["products","suppliers"].includes(id)&&!catalogEnabled)||
   (id==="rfqs"&&(!rfqEnabled||!commercial))||
   (["team-directory","team-workload"].includes(id)&&!teamEnabled)||(id==="quotes"&&!quotesEnabled);
  return [{id,label,icon,group,disabled}];
 })]);
}
