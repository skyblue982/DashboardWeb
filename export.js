(() => {
  const modal = el("#exportDialog");
  const message = modal.querySelector("[role=status]");
  const choices = modal.querySelectorAll("[data-format]");
  const headers = ["ห้อง","เจ้าของ","เริ่ม – สิ้นสุดสัญญา","เงินลงทุน","ค่าเช่ารวม","ค่าเช่าล่าสุด","เดือนล่าสุด","ค่าใช้จ่าย","กำไรสุทธิ","ROI"];
  const colors = {subtotal:"E3F1E6",average:"F3F8EF",total:"CCE8CE"};
  const title = "PDSRCA   /   ผลตอบแทนรายห้อง";
  let report;

  el("#download").onclick = () => {
    const count = reportRows.filter(r=>!r.kind).length;
    if (!count) return;
    const periodLabel = el("#period summary").textContent;
    const context = [ownerFilter.selectedOptions[0].text, periodLabel, labels[category],
      el("#lookup").value.trim(), count+" ห้อง"].filter(Boolean).join(" · ");
    report = {
      context,
      name:"PDSRCA-rooms-"+(state.year===ALL_YEARS?"all":state.year+"-"+(state.viewMode==="fullYear"?"full":state.monthFrom+"-"+state.monthTo)),
      note:el("#capitalNote").hidden?"":el("#capitalNote").textContent,
      lines:reportRows.map(r=>{
        const dates = [r.contractStartDate,r.contractEndDate];
        const contract = dates.some(Boolean) ? dates.map(d=>d?d.split("-").reverse().join("/"):"—").join(" – ") : null;
        const month = r.latestMonth ? months[+r.latestMonth.slice(5)-1]+" "+r.latestMonth.slice(0,4) : null;
        return {kind:r.kind,values:[r.roomCode,r.owner,contract,r.capital,r.rent,r.latestRent,month,r.expense,r.profit,r.roi]};
      })
    };
    el("#exportInfo").textContent=context;
    message.textContent="";
    modal.showModal();
  };

  async function png({context,lines,note}) {
    await document.fonts.ready;
    const canvas=document.createElement("canvas");
    const ctx=canvas.getContext("2d");
    const font=weight=>weight+" 18px Thai, sans-serif";
    ctx.font=font(700);
    const widths=headers.map((name,i)=>Math.ceil(Math.max(108,ctx.measureText(name).width+34)));
    const data=lines.map(({kind,values})=>{
      const text=values.map((v,i)=>{
        if (kind && (i===1||i===2) || kind==="average" && i===9) return "";
        const str=v==null?"—":typeof v!=="number"?v:i===9?v.toFixed(2)+"%":money(v);
        if (!kind || i>2) widths[i]=Math.max(widths[i],Math.ceil(ctx.measureText(str).width)+36);
        return str;
      });
      return {kind,text};
    });
    const width=widths.reduce((a,b)=>a+b)+64;
    const height=164+data.length*48+(note?60:32);
    const scale=Math.min(2,Math.sqrt(15000000/(width*height)),16000/height,16000/width);
    canvas.width=Math.ceil(width*scale);
    canvas.height=Math.ceil(height*scale);
    ctx.scale(scale,scale);
    ctx.fillStyle="#fdfaf5";
    ctx.fillRect(0,0,width,height);
    ctx.textBaseline="middle";
    ctx.fillStyle="#004a2b";
    ctx.font="700 30px Thai, sans-serif";
    ctx.fillText(title,32,42);
    ctx.font=font(400);
    ctx.fillText(context,32,84,width-64);
    [ {kind:"header",text:headers}, ...data ].forEach(({kind,text},row)=>{
      const y=116+48*row;
      const head=kind==="header";
      ctx.fillStyle=head?"#004a2b":kind?"#"+colors[kind]:row%2?"white":"#f6f8f6";
      ctx.fillRect(32,y,width-64,48);
      let x=32;
      text.forEach((str,i)=>{
        const right=i>=3 && i!==6;
        ctx.textAlign=right?"right":"left";
        ctx.font=font(kind||i===0||i===8?700:400);
        ctx.fillStyle=head?"white":right&&str.startsWith("-")?"#ad362c":kind||i===8?"#004a2b":"#132d20";
        ctx.fillText(str,x+(right?widths[i]-16:16),y+25);
        x+=widths[i];
      });
    });
    ctx.font=font(400);
    ctx.textAlign="left";
    if(note) ctx.fillText(note,32,height-30,width-64);
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("PNG")),"image/png"));
  }

  async function excel({context,lines,note}) {
    if (!window.ExcelJS) await new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src="assets/exceljs.min.js";
      script.onload=resolve;
      script.onerror=reject;
      document.head.append(script);
    });
    const book=new ExcelJS.Workbook();
    const sheet=book.addWorksheet("ผลตอบแทนรายห้อง",{views:[{state:"frozen",xSplit:1,ySplit:3}]});
    sheet.columns=[30,24,32,21,20,19,18,18,20,14].map(width=>({width}));
    const fill=rgb=>({type:"pattern",pattern:"solid",fgColor:{argb:"FF"+rgb}});
    function heading(text,size) {
      const row=sheet.addRow([text]);
      sheet.mergeCells(row.number,1,row.number,10);
      row.height=32;
      row.getCell(1).font={name:"Tahoma",size,bold:size>12,color:{argb:"FF004A2B"}};
    }
    heading(title,16);
    heading(context,11);
    const header=sheet.addRow(headers);
    header.height=28;
    header.eachCell(cell=>{
      cell.fill=fill("004A2B");
      cell.font={name:"Tahoma",bold:true,color:{argb:"FFFFFFFF"}};
      cell.alignment={vertical:"middle",horizontal:"center"};
    });
    for (const {kind,values} of lines) {
      const row=sheet.addRow(values.map((v,i)=>i===9&&v!=null?v/100:v??null));
      row.height=24;
      if(kind) sheet.mergeCells(row.number,1,row.number,3);
      for(let i=1;i<=10;i++){
        const cell=row.getCell(i);
        if (kind) cell.fill=fill(colors[kind]);
        cell.font={name:"Tahoma",size:11,bold:!!kind||i===9,color:{argb:cell.value<0?"FFAD362C":"FF153B2B"}};
        cell.alignment={vertical:"middle",horizontal:typeof cell.value==="number"?"right":"left"};
        if(typeof cell.value==="number") cell.numFmt=i===10?"0.00%":"#,##0.00";
      }
    }
    if(note) heading(note,10);
    return new Blob([await book.xlsx.writeBuffer()],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
  }

  modal.onclick=e=>{if(e.target===modal && !choices[0].disabled) modal.close()};
  modal.oncancel=e=>{if(choices[0].disabled)e.preventDefault()};
  for (const button of choices) button.onclick=async()=>{
    const ext=button.dataset.format;
    modal.querySelectorAll("button").forEach(b=>b.disabled=true);
    message.textContent="กำลังสร้างไฟล์…";
    try {
      const blob=await (ext==="png"?png:excel)(report);
      const link=document.createElement("a");
      link.href=URL.createObjectURL(blob);
      link.download=report.name+"."+ext;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      modal.close();
    } catch(error) {
      console.error(error);
      message.textContent="สร้างไฟล์ไม่สำเร็จ กรุณาลองอีกครั้ง";
    } finally {
      modal.querySelectorAll("button").forEach(b=>b.disabled=false);
    }
  };
})();
