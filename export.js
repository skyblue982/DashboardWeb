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
  async function loadExcel(){
    if (!window.ExcelJS) await new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src="assets/exceljs.min.js";
      script.onload=resolve;
      script.onerror=reject;
      document.head.append(script);
    });
  }
  const picker=el("#exportMonths"),all=el("#allMonths");
  const originalTitle=el("#exportTitle").textContent;
  picker.querySelector("div").innerHTML=months.map((m,i)=>`<label><input type="checkbox" value="${i}">${m}</label>`).join("");
  const boxes=[...picker.querySelectorAll("div input")];
  const selectedMonths=()=>boxes.filter(b=>b.checked).map(b=>+b.value);
  picker.onchange=e=>{
    if(e.target===all) boxes.forEach(b=>b.checked=all.checked);
    const n=selectedMonths().length;
    all.checked=n===12;
    all.indeterminate=n>0&&n<12;
    message.textContent=n?"":"กรุณาเลือกอย่างน้อย 1 เดือน";
  };
  document.addEventListener("payment-report",({detail})=>{
    report={...detail,payments:true,name:"SIRI-CHU-payments-"+detail.year};
    picker.hidden=false;
    all.indeterminate=false;
    all.checked=true;
    boxes.forEach(b=>b.checked=true);
    el("#exportTitle").textContent="ดาวน์โหลดรายงานรับชำระเงิน";
    el("#exportInfo").textContent="ปี "+report.year+" · "+report.context+" · แบบละเอียด";
    message.textContent="";
    modal.showModal();
  });
  modal.addEventListener("close",()=>{
    picker.hidden=true;
    el("#exportTitle").textContent=originalTitle;
  });

  async function paymentFile(report,ext,indices){
    const {lines,year,context,names,paint}=report;
    const heads=["ห้อง","รายการ","ค่าคอมฯ",...indices.map(i=>months[i])];
    const legend="✓ จ่ายแล้ว    □ ยังจ่ายไม่ครบ    — ไม่มีงวด    กรอบทอง = เดือนเริ่มสัญญาใหม่";
    const title="รับชำระเงิน · "+year;
    const mark=cell=>!cell?"—":cell.paid?"✓":"□";
    const amount=value=>value==null?"":Number(value).toLocaleString("en-US",{maximumFractionDigits:2});
    const dayLabel=r=>r.day?"จ่ายทุกวันที่ "+r.day:"ยังไม่ระบุวันจ่าย";
    const groups=lines.map(r=>{
      const fee=r.fees(indices);
      const feeMark=!fee.label?"—":fee.status==="mixed"?"◩":fee.hasPaid?"✓":"□";
      return {...r,fee,feeMark,selected:indices.map(i=>r.cells[i])};
    });
    if(ext==="xlsx"){
      await loadExcel();
      const book=new ExcelJS.Workbook();
      const sheet=book.addWorksheet("รับชำระเงิน",{
        views:[{state:"frozen",xSplit:3,ySplit:4,showGridLines:false}],
        pageSetup:{orientation:"landscape",paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:"1:4"}
      });
      sheet.columns=heads.map((_,i)=>({width:[23,15,23][i]||17}));
      const divider={style:"thin",color:{argb:"FFBCD5C8"}};
      const inks=["126B42","A65100","006B9D"];
      const fill=rgb=>({type:"pattern",pattern:"solid",fgColor:{argb:"FF"+rgb}});
      const gold={style:"medium",color:{argb:"FFBE881E"}};
      function style(c,bg,ink="153B2B",bold=false){
        c.font={name:"Tahoma",size:11,bold,color:{argb:"FF"+ink}};
        c.fill=fill(bg);
        c.alignment={horizontal:"center",vertical:"middle",wrapText:true};
      }
      function value(c,num,symbol){
        c.value=num==null?symbol:Number(num);
        if(num!=null)c.numFmt='"'+symbol+' " #,##0.00';
      }
      // Embed the same horizontal lockup as the PNG, at triple resolution.
      const logo=document.createElement("canvas");
      logo.width=780;logo.height=228;
      const brush=logo.getContext("2d");
      brush.scale(3,3);
      drawLogo(brush,await loadLogo());
      const image=book.addImage({base64:logo.toDataURL("image/png"),extension:"png"});
      sheet.mergeCells("A1:B2");
      style(sheet.getCell("A1"),"FFFFFF");
      sheet.addImage(image,{tl:{col:0,row:0},br:{col:2,row:2},editAs:"oneCell"});
      function heading(index,first,text,height,size,bg,ink){
        sheet.mergeCells(index,first,index,heads.length);
        const row=sheet.getRow(index),cell=row.getCell(first);
        row.height=height;
        cell.value=text;
        style(cell,bg,ink,index===1);
        cell.font={...cell.font,size};
        cell.alignment={horizontal:"left",vertical:"middle",indent:1,wrapText:true};
      }
      heading(1,3,"รายงานรับชำระเงิน · "+year,33,16,"FFFFFF","004A2B");
      heading(2,3,context,25,11,"FFFFFF","446255");
      heading(3,1,legend,heads.length<6?36:24,10,"E5F2EB","27523F");
      const header=sheet.addRow(heads);
      header.height=29;
      header.eachCell(c=>style(c,"004A2B","FFFFFF",true));
      groups.forEach((r,n)=>{
        const bg=n%2?"EDF6F1":"FFFFFF",start=5+n*3;
        names.forEach((name,i)=>{
          const row=sheet.getRow(start+i);
          row.height=23;
          row.getCell(2).value=name;
          style(row.getCell(2),bg,inks[i],true);
          if(i===2)row.getCell(2).border={bottom:divider};
          r.selected.forEach(({renewal,bills},j)=>{
            const c=row.getCell(4+j),bill=bills[i];
            style(c,bg,bill?.paid?inks[i]:"61736B");
            value(c,bill?.amount,mark(bill));
            if(renewal)c.border={left:gold,right:gold,top:i===0?gold:undefined,bottom:i===2?gold:undefined};
            else if(i===2)c.border={bottom:divider};
          });
        });
        const row=sheet.getRow(start);
        const room=row.getCell(1);
        room.value=r.code;
        style(room,bg,"004A2B",true);
        room.font={...room.font,size:13};
        const price=sheet.getRow(start+1).getCell(1);
        price.value=r.price==null?"—":Number(r.price);
        price.numFmt='#,##0.00" บาท"';
        style(price,bg);
        const day=sheet.getRow(start+2).getCell(1);
        day.value=dayLabel(r);
        style(day,bg,"446255");
        day.font={...day.font,size:10};
        day.border={bottom:divider};
        sheet.mergeCells(start,3,start+1,3);
        style(row.getCell(3),bg,"004A2B",true);
        value(row.getCell(3),r.fee.hasPaid?r.fee.sum:null,r.feeMark);
        const label=sheet.getRow(start+2).getCell(3);
        label.value=r.fee.label;
        style(label,bg,"446255");
        label.font={...label.font,size:10};
        label.border={bottom:divider};
      });
      return new Blob([await book.xlsx.writeBuffer()],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
    }
    const logo=await loadLogo();
    await document.fonts.ready;
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
    const widths=[176,108,184,...indices.map(()=>126)];
    const width=widths.reduce((a,b)=>a+b,0)+48, height=177+groups.length*108;
    const scale=Math.min(2,12000/height);
    canvas.width=width*scale;canvas.height=height*scale;
    ctx.scale(scale,scale);
    ctx.fillStyle="#fff";ctx.fillRect(0,0,width,height);
    drawLogo(ctx,logo);
    function text(s,x,y,w,size=16,color="#133d2c",bold=false){
      ctx.font=(bold?"bold ":"")+size+"px Tahoma, sans-serif";
      ctx.fillStyle=color;ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.fillText(s,x,y,w-10);
    }
    text(title,width-176,27,300,23,"#004a2b",true);
    text(context,width-176,54,300,14);
    text(legend,width/2,88,width-40,15);
    ctx.fillStyle="#004a2b";ctx.fillRect(24,110,width-48,43);
    let x=24;
    heads.forEach((h,i)=>{text(h,x+widths[i]/2,132,widths[i],17,"white",true);x+=widths[i]});
    groups.forEach((r,n)=>{
      const y=153+n*108;
      ctx.fillStyle=n%2?"#f1f7f3":"#fff";ctx.fillRect(24,y,width-48,108);
      ctx.fillStyle="#cbded1";ctx.fillRect(24,y+107,width-48,1);
      const roomX=24+widths[0]/2,feeX=24+widths[0]+widths[1]+widths[2]/2;
      text(r.code,roomX,y+28,widths[0],18,"#004a2b",true);
      text(amount(r.price)||"—",roomX,y+55,widths[0]);
      text(dayLabel(r),roomX,y+80,widths[0],14);
      text(r.feeMark+" "+(r.fee.hasPaid?amount(r.fee.sum):""),feeX,y+42,widths[2],17,"#004a2b",true);
      text(r.fee.label,feeX,y+70,widths[2],14);
      names.forEach((name,i)=>text(name,24+widths[0]+widths[1]/2,y+18+i*36,widths[1],16,paint[i],true));
      x=feeX+widths[2]/2;
      r.selected.forEach(({renewal,bills},j)=>{
        const w=widths[j+3];
        bills.forEach((bill,i)=>text(mark(bill)+" "+amount(bill?.amount),x+w/2,y+18+i*36,w,16,bill?.paid?paint[i]:"#53685b"));
        if(renewal){
          ctx.strokeStyle="#be881e";ctx.lineWidth=2;
          ctx.beginPath();ctx.roundRect(x+2,y+3,w-4,101,8);ctx.stroke();
        }
        x+=w;
      });
    });
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("PNG"))));
  }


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
      await loadExcel();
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
    await loadExcel();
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
    const indices=selectedMonths();
    if(report.payments&&!indices.length)return;
    picker.disabled=true;
    modal.querySelectorAll("button").forEach(b=>b.disabled=true);
    message.textContent="กำลังสร้างไฟล์…";
    try {
      const blob=await (report.payments?paymentFile(report,ext,indices):report.monthly?monthlyFile(report,ext):(ext==="png"?png:excel)(report));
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
      picker.disabled=false;
      modal.querySelectorAll("button").forEach(b=>b.disabled=false);
    }
  };
})();
