export type Company = "WASS" | "PSTI";
export type CompanyFilter = Company | "ALL";
export type Stock = { id: string; sku: string; name: string; company: Company; location: string; category: string; quantity: number; unit: string; min: number; unitCost: number };
export type Transfer = { id: string; sourceId: string; from: Company; to: Company; fromLocation: string; toLocation: string; item: string; quantity: number; unit: string; status: "Draft" | "Awaiting approval" | "In transit" | "Received" };
export const locations = [{id:"wass-main",company:"WASS",name:"Main Warehouse"},{id:"psti-lab",company:"PSTI",name:"Lab Storeroom"}] as const;
export const demoStock: Stock[] = [
  {id:"1",sku:"OFC-0012",name:"A4 Copy Paper 80gsm",company:"WASS",location:"wass-main",category:"Office Supplies",quantity:12,unit:"reams",min:50,unitCost:240},
  {id:"2",sku:"LAB-0231",name:"Safety Gloves (L)",company:"PSTI",location:"psti-lab",category:"Lab Consumables",quantity:18,unit:"boxes",min:40,unitCost:180},
  {id:"3",sku:"IT-0087",name:"Printer Toner 85A",company:"WASS",location:"wass-main",category:"IT Supplies",quantity:3,unit:"pcs",min:10,unitCost:1200},
  {id:"4",sku:"LAB-0302",name:"Lab Coat (M)",company:"PSTI",location:"psti-lab",category:"PPE",quantity:0,unit:"pcs",min:15,unitCost:550},
  {id:"5",sku:"OFC-0044",name:"Ballpoint Pen Blue",company:"WASS",location:"wass-main",category:"Office Supplies",quantity:640,unit:"pcs",min:200,unitCost:12},
  {id:"6",sku:"EQP-0019",name:"Digital Caliper",company:"PSTI",location:"psti-lab",category:"Equipment",quantity:14,unit:"pcs",min:5,unitCost:2500},
  {id:"7",sku:"LAB-0231",name:"Safety Gloves (L)",company:"WASS",location:"wass-main",category:"Lab Consumables",quantity:60,unit:"boxes",min:20,unitCost:180},
];
export function stockStatus(stock: Stock) {
  if (stock.quantity === 0) return "Out of stock";
  return stock.quantity <= stock.min ? "Low stock" : "In stock";
}
export function filterStock(stocks: Stock[], company: CompanyFilter, search: string, status: string) {
  const query = search.trim().toLowerCase();
  return stocks.filter(row =>
    (company === "ALL" || row.company === company) &&
    (!query || [row.sku,row.name,row.category,row.company].some(value => value.toLowerCase().includes(query))) &&
    (status === "All items" || stockStatus(row) === status));
}
export function summarize(stocks: Stock[]) {
  return {
    skus: new Set(stocks.map(row => row.company + ":" + row.sku)).size,
    value: stocks.reduce((sum, row) => sum + row.quantity * row.unitCost, 0),
    low: stocks.filter(row => stockStatus(row) !== "In stock").length,
    locations: new Set(stocks.map(row => row.location)).size,
  };
}
export function validateTransfer(stock: Stock | undefined, destination: string, quantity: string, reserved = 0): string | null {
  const target = locations.find(location => location.id === destination);
  if (!stock || !target) return "Select an item and a destination.";
  if (target.company === stock.company) return "Choose a warehouse in the other company.";
  const count = Number(quantity);
  if (!Number.isSafeInteger(count) || count <= 0) return "Enter a positive whole quantity.";
  if (count > stock.quantity - reserved) return "Quantity exceeds available demo stock.";
  return null;
}
export function csvCell(value: string | number) {
  const raw = String(value);
  const safe = typeof value === "string" && /^[\s]*[=+@-]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"','""') + '"';
}
export function stockCsv(stocks: Stock[]) {
  return [["SKU","Item","Company","Location","Quantity","Unit","Status"].map(csvCell).join(","),
    ...stocks.map(row => [row.sku,row.name,row.company,row.location,row.quantity,row.unit,stockStatus(row)].map(csvCell).join(","))].join("\r\n");
}
