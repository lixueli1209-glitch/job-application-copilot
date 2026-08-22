import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

type PdfTextItem = { str?: string; transform?: number[] };
const clean=(value:string)=>value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"").replace(/\s+/g," ").trim();

function pageLines(items:PdfTextItem[]):string[]{
  const rows=new Map<number,Array<{x:number;text:string}>>();
  for(const item of items){const text=clean(item.str??"");if(!text)continue;const transform=item.transform??[];const y=Math.round(Number(transform[5]??0)/3)*3;const row=rows.get(y)??[];row.push({x:Number(transform[4]??0),text});rows.set(y,row)}
  return [...rows.entries()].sort(([a],[b])=>b-a).map(([,cells])=>clean(cells.sort((a,b)=>a.x-b.x).map(cell=>cell.text).join(" "))).filter(Boolean);
}

export async function extractPdfText(pdf:Buffer):Promise<{text:string;warnings:string[]}>{
  if(pdf.subarray(0,5).toString("ascii")!=="%PDF-")throw new Error("INVALID_PDF");
  const warnings:string[]=[],task=getDocument({data:new Uint8Array(pdf),useSystemFonts:true}),document=await task.promise,lines:string[]=[];
  try{for(let pageNumber=1;pageNumber<=document.numPages;pageNumber++){const page=await document.getPage(pageNumber),content=await page.getTextContent(),extracted=pageLines(content.items as PdfTextItem[]);if(!extracted.length)warnings.push(`第 ${pageNumber} 页未检测到可复制文字`);lines.push(...extracted);page.cleanup()}}finally{await task.destroy()}
  const text=lines.join("\n").trim();if(text.length<10)throw new Error("PDF_TEXT_NOT_EXTRACTABLE");return{text,warnings:[...new Set(warnings)]};
}

export function resumeLines(text:string):string[]{const direct=text.split(/\r?\n/).map(line=>clean(line.replace(/^[\s•●▪◦·\-*]+/,""))).filter(line=>line.length>=4&&line.length<=600);const expanded=direct.flatMap(line=>line.length<=220?[line]:line.split(/(?<=[。！？；.!?;])\s*/).map(clean).filter(Boolean));return expanded.filter((line,index,all)=>all.indexOf(line)===index);}
