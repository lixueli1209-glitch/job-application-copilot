const utf16Hex=(value:string)=>"FEFF"+[...value].map(char=>char.charCodeAt(0).toString(16).padStart(4,"0")).join("").toUpperCase();

export function createResumePdf(lines:string[]):Buffer{
  const commands=["BT","/F1 11 Tf","50 790 Td",...lines.slice(0,38).flatMap((line,index)=>[index?"0 -18 Td":"",`<${utf16Hex(line)}> Tj`]).filter(Boolean),"ET"].join("\n");
  const objects=[
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(commands)} >>\nstream\n${commands}\nendstream`,
    "<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UCS2-H /DescendantFonts [6 0 R] >>",
    "<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 4 >> >>",
  ];
  let output="%PDF-1.4\n%âãÏÓ\n";const offsets=[0];
  objects.forEach((object,index)=>{offsets.push(Buffer.byteLength(output,"binary"));output+=`${index+1} 0 obj\n${object}\nendobj\n`});
  const xref=Buffer.byteLength(output,"binary");output+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
  for(let index=1;index<=objects.length;index++)output+=`${String(offsets[index]).padStart(10,"0")} 00000 n \n`;
  output+=`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(output,"binary");
}
