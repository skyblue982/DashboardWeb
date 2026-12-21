(() => {
  const modal = el("#exportDialog");
  const message = modal.querySelector("[role=status]");
  const choices = modal.querySelectorAll("[data-format]");
  const headers = ["ห้อง","เจ้าของ","เริ่ม – สิ้นสุดสัญญา","เงินลงทุน","ค่าเช่ารวม","ค่าเช่าล่าสุด","เดือนล่าสุด","ค่าใช้จ่าย","กำไรสุทธิ","ROI"];
  const colors = {subtotal:"E3F1E6",average:"F3F8EF",total:"CCE8CE"};
  const title = "ผลตอบแทนรายห้อง";
  let logoPromise;
  function loadLogo() {
    if (!logoPromise) logoPromise = new Promise((resolve,reject)=>{
      const image = new Image();
      image.onload=()=>resolve(image);
      image.onerror=()=>{logoPromise=null;reject(new Error("Logo"))};
      image.src="assets/siri-chu.png";
    });
    return logoPromise;
  }
  function drawLogo(ctx,image) {
    ctx.drawImage(image,316,120,590,708,32,12,46,52);
    ctx.drawImage(image,115,828,1030,252,85,22,142,35);
  }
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

  el("#monthlyDownload").onclick = () => {
    const table = el("#monthlyReport table");
    if (!table.querySelector("tbody .unit")) return;
    report = {
      monthly:true,
      name:"SIRI-CHU-monthly-"+(state.year===ALL_YEARS?"all":state.year),
      context:ownerFilter.selectedOptions[0].text+" · "+el("#period summary").textContent,
      note:el(".monthly-caption strong").textContent+" · "+el(".monthly-caption span").textContent,
      headers:[...table.querySelectorAll("thead th")].map(c=>c.textContent),
      lines:[...table.querySelectorAll("tbody tr,tfoot tr")].map(row=>({
        kind:row.classList.contains("grand")?"total":row.classList.contains("subtotal")?"subtotal":"",
        label:row.cells[0].textContent,
        values:[...row.querySelectorAll("td")].map(c=>({
          amount:Number(c.firstChild.textContent.replaceAll(",","")),
          roi:c.querySelector("small").textContent
        }))
      }))
    };
    el("#exportInfo").textContent=report.context;
    message.textContent="";
    modal.showModal();
  };

  async function monthlyFile(report, ext) {
    const {headers,lines,context,note}=report;
    if (ext==="xlsx") {
      if (!window.ExcelJS) await new Promise((resolve,reject)=>{
        const script=document.createElement("script");
        script.src="assets/exceljs.min.js";script.onload=resolve;script.onerror=reject;
        document.head.append(script);
      });
      const book=new ExcelJS.Workbook();
      const sheet=book.addWorksheet("ผลตอบแทนรายเดือน",{views:[{state:"frozen",xSplit:1,ySplit:4}]});
      const count=1+(headers.length-1)*2;
      sheet.columns=Array.from({length:count},(_,i)=>({width:i===0?28:i%2?18:13}));
      for(const text of ["SIRI CHU · ผลตอบแทนรายเดือน",context,note]){
        const row=sheet.addRow([text]);sheet.mergeCells(row.number,1,row.number,count);row.height=28;
      }
      sheet.addRow([headers[0],...headers.slice(1).flatMap(h=>[h+" (บาท)",h+" ROI"])]);
      for(const line of lines) {
        const row=sheet.addRow([line.label,...line.values.flatMap(v=>[v.amount,v.roi==="—"?null:parseFloat(v.roi)/100])]);
        row.height=26;
        row.eachCell({includeEmpty:true},(c,i)=>{
          c.numFmt=i===1?"General":i%2===0?"#,##0.00":"0.00%";
          if(line.kind)c.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF"+colors[line.kind]}};
          c.font={name:"Tahoma",size:11,bold:!!line.kind,color:{argb:typeof c.value==="number"&&c.value<0?"FFAD362C":"FF004A2B"}};
        });
      }
      sheet.getRow(4).eachCell(c=>{
        c.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF004A2B"}};
        c.font={name:"Tahoma",bold:true,color:{argb:"FFFFFFFF"}};
      });
      return new Blob([await book.xlsx.writeBuffer()],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
    }
    await document.fonts.ready;
    const logo=await loadLogo();
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
    const widths=headers.map((h,i)=>i?132:260);
    ctx.font="700 18px Thai";
    lines.forEach(line=>{widths[0]=Math.max(widths[0],ctx.measureText(line.label).width+32);
      line.values.forEach((v,i)=>{widths[i+1]=Math.max(widths[i+1],ctx.measureText(money(v.amount)).width+32)})});
    const width=64+widths.reduce((s,n)=>s+n,0),height=256+lines.length*64;
    const scale=Math.min(2,Math.sqrt(15000000/(width*height)),16000/height,16000/width);
    canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);ctx.scale(scale,scale);
    ctx.fillStyle="#fdfaf5";ctx.fillRect(0,0,width,height);
    drawLogo(ctx,logo);
    ctx.fillStyle="#004a2b";ctx.font="700 30px Thai";ctx.fillText("ผลตอบแทนรายเดือน",32,94);
    ctx.font="18px Thai";ctx.fillText(context,32,130);ctx.fillText(note,32,160);
    ctx.textBaseline="middle";
    [{label:headers[0],head:true},...lines].forEach((line,r)=>{
      const y=198+r*64;ctx.fillStyle=line.head?"#004a2b":line.kind?"#"+colors[line.kind]:r%2?"white":"#f4f8f4";
      ctx.fillRect(32,y,width-64,64);
      let x=32;
      widths.forEach((w,i)=>{
        ctx.textAlign=i?"right":"left";ctx.fillStyle=line.head?"white":"#004a2b";ctx.font=(line.head||line.kind?"700 ":"")+"18px Thai";
        if(line.head)ctx.fillText(headers[i],x+(i?w-16:16),y+32);
        else if(!i)ctx.fillText(line.label,x+16,y+32);
        else{
          const v=line.values[i-1];if(v.amount<0)ctx.fillStyle="#ad362c";
          ctx.fillText(money(v.amount),x+w-16,y+23);ctx.font="16px Thai";ctx.fillText(v.roi,x+w-16,y+46);
        }
        x+=w;
      });
    });
    return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("PNG")),"image/png"));
  }

  async function png({context,lines,note}) {
    await document.fonts.ready;
    const logo=await loadLogo();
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
    const height=232+data.length*48+(note?60:32);
    const scale=Math.min(2,Math.sqrt(15000000/(width*height)),16000/height,16000/width);
    canvas.width=Math.ceil(width*scale);
    canvas.height=Math.ceil(height*scale);
    ctx.scale(scale,scale);
    ctx.fillStyle="#fdfaf5";
    ctx.fillRect(0,0,width,height);
    ctx.textBaseline="middle";
    ctx.fillStyle="#004a2b";
    ctx.font="700 30px Thai, sans-serif";
    drawLogo(ctx,logo);
    ctx.fillText(title,32,94);
    ctx.font=font(400);
    ctx.fillText(context,32,132,width-64);
    [ {kind:"header",text:headers}, ...data ].forEach(({kind,text},row)=>{
      const y=184+48*row;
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
      const blob=await (report.monthly?monthlyFile(report,ext):(ext==="png"?png:excel)(report));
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
