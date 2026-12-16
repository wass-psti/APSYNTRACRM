import { createElement as h } from "react";
import { lucideNodes } from "../../lucide-icons.js";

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

function Icon({name}){
 return h("svg",{viewBox:"0 0 24 24",width:17,height:17,fill:"none",stroke:"currentColor",strokeWidth:1.8,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true},
  ...lucideNodes(name).map(([tag,attrs],i)=>h(tag,{...attrs,key:i})));
}

export function ProjectLeadsShell({actor,active,canManageRoles,catalogEnabled=false,rfqEnabled=false,teamEnabled=false,quotesEnabled=false,commercial=false,onNavigate,children}){
 const title=({knowledge:"Knowledge base",projects:"Projects",dashboards:"Dashboards",settings:"Settings"})[active]??(active==="team-directory"?"Team directory":active==="team-workload"?"Team workload":active==="home"?"Home":active==="pipeline"?"Pipeline":active==="registry"?"All leads":active==="clients"?"Clients":active==="products"?"Product catalog":active==="suppliers"?"Suppliers":active==="rfqs"?"Supplier RFQs":active==="quotes"?"Quotation Registry":"Role configuration");
 return h("div",{className:"pl-original-shell"},
  h("aside",{className:"pl-original-sidebar","aria-label":"Project Leads application"},
   h("div",{className:"pl-sidebar-brand"},h("span",{className:"pl-brand-mark"},h(Icon,{name:"columns-3"})),
    h("div",null,h("strong",null,"Project Leads"),h("small",null,"Pre-design engineering"))),
   h("nav",{className:"pl-sidebar-nav","aria-label":"Registry views"},
    ...groups.map(([group,items])=>h("div",{className:"pl-nav-group",key:group},
     h("div",{className:"pl-nav-label"},group),
     ...items.filter(([, ,key])=>key!=="roles"||canManageRoles).map(([label,icon,entry])=>{
      if(entry==="suppliers"&&catalogEnabled&&!commercial)return null;
      const key=(["products","suppliers"].includes(entry)&&!catalogEnabled)||(entry==="rfqs"&&(!rfqEnabled||!commercial))||(["team-directory","team-workload"].includes(entry)&&!teamEnabled)||(entry==="quotes"&&!quotesEnabled)?null:entry;
      const current=active===key;
      if(!key)return h("span",{key:label,className:"pl-nav-item pl-nav-unavailable","aria-disabled":"true",title:"Native integration pending"},h(Icon,{name:icon}),label);
      return h("button",{key:label,type:"button",className:"pl-nav-item","aria-current":current?"page":undefined,onClick:()=>onNavigate(key)},h(Icon,{name:icon}),label);
     }))))),
  h("div",{className:"pl-original-main"},
   h("header",{className:"pl-original-topbar"},h("span",null,"Work management / Project Leads"),h("span",null,actor?"Signed in · "+actor:"Native registry")),
   h("div",{className:"pl-original-content"},h("h2",null,title),children)));
}
