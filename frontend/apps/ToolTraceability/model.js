export const TOOL_TYPES = Object.freeze(['Tool', 'Equipment']);
export const CATEGORIES = Object.freeze(['Power Tool', 'Hand Tool', 'Measurement', 'Safety', 'Heavy Equipment']);
export const PERSON_ROLES = Object.freeze(['Team Leader', 'Team Member']);
export const AVAILABILITY = Object.freeze(['Available', 'Pending Approval', 'In Use', 'Returned']);
export const REQUEST_STATES = Object.freeze(['Pending Approval', 'Borrowed', 'Returned', 'Rejected']);

export function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function newDraft(today = localDate()) {
  return { toolIds: [], leaderId: '', memberIds: [], start: today, end: '', purpose: '' };
}

export function selectTool(draft, tool) {
  if (!tool || tool.availability !== 'Available' || tool.stockQuantity < 1 || (tool.borrowedQuantity ?? 0) > 0) return false;
  if (draft.toolIds.includes(tool.id)) return false;
  draft.toolIds.push(tool.id);
  return true;
}

export function selectPerson(draft, person) {
  if (!person?.active) return false;
  if (person.role === 'Team Leader') {
    draft.leaderId = person.id;
    return true;
  }
  if (person.role !== 'Team Member' || draft.memberIds.includes(person.id) || draft.memberIds.length >= 15) return false;
  draft.memberIds.push(person.id);
  return true;
}

export function validateDraft(draft, snapshot) {
  const errors = [];
  const tools = new Map(snapshot.tools.map(tool => [tool.id, tool]));
  const people = new Map(snapshot.personnel.map(person => [person.id, person]));
  if (!draft.toolIds.length) errors.push('Select at least one tool or equipment item.');
  if (new Set(draft.toolIds).size !== draft.toolIds.length || draft.toolIds.some(id => {
    const tool = tools.get(id);
    return !tool || tool.availability !== 'Available' || tool.stockQuantity < 1 || (tool.borrowedQuantity ?? 0) > 0;
  })) errors.push('A selected tool is unavailable or duplicated.');
  const leader = people.get(draft.leaderId);
  if (!leader?.active || leader.role !== 'Team Leader') errors.push('Select an active team leader.');
  if (draft.memberIds.length > 15 || new Set(draft.memberIds).size !== draft.memberIds.length ||
      draft.memberIds.some(id => !people.get(id)?.active || people.get(id)?.role !== 'Team Member')) {
    errors.push('Select valid team members (maximum 15).');
  }
  if (!isDate(draft.start) || !isDate(draft.end)) errors.push('Enter valid start and return dates.');
  else if (draft.end < draft.start) errors.push('Return date cannot precede start date.');
  return errors;
}

export function requestFields(draft, snapshot) {
  const errors = validateDraft(draft, snapshot);
  if (errors.length) throw new Error(errors.join(' '));
  return {
    name: snapshot.personnel.find(person => person.id === draft.leaderId).name,
    tools: { linkedItems: draft.toolIds.map(id => ({ id })) },
    _toolQuantities: Object.fromEntries(draft.toolIds.map(id => [id, 1])),
    teamLeader: [{ id: draft.leaderId }],
    teamMembers: draft.memberIds.map(id => ({ id })),
    borrowWindow: { from: draft.start, to: draft.end },
    purpose: draft.purpose.trim()
  };
}

export function dashboardMetrics(snapshot) {
  // Current native contract describes catalog records, not independently tracked units.
  return {
    total: snapshot.tools.length,
    available: snapshot.tools.filter(tool => tool.availability === 'Available' && tool.stockQuantity > 0 && (tool.borrowedQuantity ?? 0) === 0).length,
    inUse: snapshot.tools.filter(tool => tool.availability === 'In Use').length,
    active: snapshot.requests.filter(request => ['Pending Approval', 'Borrowed'].includes(request.requestStatus)).length,
    returned: snapshot.requests.filter(request => request.requestStatus === 'Returned').length
  };
}

export function displayStatus(request, today = localDate()) {
  if (request.requestStatus === 'Borrowed' && isDate(request.borrowWindow?.to) && request.borrowWindow.to < today) return 'Overdue';
  return request.requestStatus;
}

export function filterCatalog(tools, query = '', category = '') {
  const search = query.trim().toLowerCase();
  return tools.filter(tool => (!category || tool.category === category) &&
    (!search || [tool.name, tool.category, tool.itemType].some(value => String(value ?? '').toLowerCase().includes(search))));
}
