import { mountToolTraceability } from '../../apps/ToolTraceability/dashboard.js';
export function createFixtureRepository() {
  const tool = (id, name, itemType, category, availability) => ({ id, name, itemType, category, availability, stockQuantity: 1 });
  const state = {
    tools: [
      tool('t1','Adjustable wrench','Tool','Hand Tool','Available'),
      tool('t2','Adjustable wrench','Tool','Hand Tool','Available'),
      tool('t3','Power drill','Tool','Power Tool','In Use'),
      tool('t4','A-frame ladder','Equipment','Safety','Returned'),
      tool('t5','Angle grinder','Tool','Power Tool','Available'),
      tool('t6','Measuring tape','Tool','Measurement','Pending Approval')
    ],
    personnel: [
      {id:'p1',name:'Sample Leader',role:'Team Leader',active:true},
      {id:'p2',name:'Sample Member A',role:'Team Member',active:true},
      {id:'p3',name:'Sample Member B',role:'Team Member',active:true}
    ],
    requests: [
      {id:'r1',reference:'TRC-DEMO-0001',name:'Sample Leader',requestStatus:'Borrowed',borrowWindow:{from:'2026-11-01',to:'2026-11-02'},tools:{linkedItems:[{id:'t3',name:'Power drill'}]},teamMembers:[],isMine:false},
      {id:'r2',reference:'TRC-DEMO-0002',name:'Sample Leader',requestStatus:'Pending Approval',borrowWindow:{from:'2026-11-29',to:'2026-11-30'},tools:{linkedItems:[{id:'t6',name:'Measuring tape'}]},teamMembers:[],isMine:false},
      {id:'r3',reference:'TRC-DEMO-0003',name:'Sample Leader',requestStatus:'Returned',borrowWindow:{from:'2026-11-15',to:'2026-11-16'},tools:{linkedItems:[{id:'t4',name:'A-frame ladder'}]},teamMembers:[],isMine:false}
    ]
  };
  return {
    mode:'fixture',
    async load() { return structuredClone(state); },
    async submit(fields) {
      const tools = fields.tools.linkedItems.map(item => state.tools.find(tool => tool.id === item.id));
      if (tools.some(tool => !tool || tool.availability !== 'Available')) throw new Error('Preview tool unavailable');
      for (const tool of tools) tool.availability = 'Pending Approval';
      const id = 'r' + (state.requests.length + 1);
      state.requests.unshift({
        ...fields,id,reference:'TRC-DEMO-' + String(state.requests.length + 1).padStart(4,'0'),requestStatus:'Pending Approval',isMine:true,
        tools:{linkedItems:tools.map(tool=>({id:tool.id,name:tool.name}))}
      });
    }
  };
}
if (typeof document !== 'undefined') {
  const host = document.querySelector('#app');
  if (host) mountToolTraceability(host, createFixtureRepository(), {today:'2026-11-29'});
}
