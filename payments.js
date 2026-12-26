(() => {
  const root = el("#payments");
  const kinds = ["rent","power","water"];
  const names = ["ค่าเช่า","ค่าไฟ","ค่าน้ำ"];
  const paint = ["#138642","#e77900","#058bd4"];
  const now = new Date();
  const current = now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0");
  const fmt = n => n==null ? "—" : Number(n).toLocaleString("en-US",{maximumFractionDigits:2});
  const esc = escapeHtml;
  const tag = (i,paid) => `<i class="bill-dot ${paid?"paid":""}" style="color:${paint[i]}"></i>`;
  const pencil = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16 12-12 4 4-12 12-5 1z M14 6l4 4"/></svg>';
  root.innerHTML = `
    <div class="pay-toolbar">
    <div class="pay-title"><h2>รับชำระเงิน</h2>
      <div class="pay-switch"><button data-mode="compact" aria-pressed="true"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M1 1h8v8H1zM11 1h8v8h-8zM1 11h8v8H1zM11 11h8v8h-8z"/></svg>แบบกระชับ</button><button data-mode="detail" aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M1 2h18v4H1zM1 8h18v4H1zM1 14h18v4H1z"/></svg>แบบละเอียด</button></div>
    </div>
    <div class="pay-tools">
      <select id="payOwner" aria-label="เจ้าของห้อง"></select>
      <select id="payYear" aria-label="ปี"></select>
      <select id="payStatus" aria-label="สถานะ"><option value="">ทุกสถานะ</option><option value="yes">จ่ายครบ</option><option value="no">ยังจ่ายไม่ครบ</option></select>
      <select id="payMonth" aria-label="เดือนที่กรองสถานะ" hidden></select>
      <div class="pay-actions"><input id="paySearch" type="search" placeholder="ค้นหาเลขห้อง" aria-label="ค้นหาเลขห้อง">
        <button id="payDownload" aria-haspopup="dialog" disabled>Download</button>
      </div>
    </div>
    <div class="pay-key">${names.map((n,i)=>`<span>${tag(i,true)}${n}</span>`).join("")}<span>${tag(0,true)}จ่ายแล้ว</span><span>${tag(0,false)}ยังไม่จ่าย</span><span><b class="renew-key"></b>เดือนเริ่มสัญญาใหม่</span></div>
    </div>
    <div id="payNotice" role="status">กำลังโหลดข้อมูล…</div>
    <div class="pay-scroll"><table><thead></thead><tbody></tbody></table></div>
    <dialog id="payDialog" aria-labelledby="payTitle"></dialog>
    <dialog id="paySuccess" aria-labelledby="paySuccessTitle" aria-describedby="payCountdown">
      <svg viewBox="0 0 48 48" aria-hidden="true"><path d="m13 25 7 7 15-16"/></svg>
      <h2 id="paySuccessTitle">บันทึกสำเร็จ</h2>
      <p id="payCountdown">ปิดอัตโนมัติใน <b>3</b> วินาที</p>
      <form method="dialog"><button type="submit" autofocus>ปิด</button></form>
    </dialog>`;
  const success=el("#paySuccess");
  document.body.append(success);
  document.addEventListener("room-saved",showSuccess);
  function showSuccess(){
    const counter=success.querySelector("b");
    counter.textContent="3";
    success.showModal();
    const end=Date.now()+3000;
    const timer=setInterval(()=>{
      const remaining=Math.ceil((end-Date.now())/1000);
      if(remaining<=0) success.close();
      else counter.textContent=String(remaining);
    },1000);
    success.addEventListener("close",()=>clearInterval(timer),{once:true});
  }
  const owner=el("#payOwner"), year=el("#payYear"), status=el("#payStatus"), month=el("#payMonth");
  const search=el("#paySearch"), notice=el("#payNotice"), dialog=el("#payDialog");
  month.innerHTML=MONTH_NAMES.map(m=>`<option value="${m.value}">${m.label}</option>`).join("");
  month.value=current.slice(5);
  let detailed=false, ready=false, busy=false, revision=0;
  let rents=[], rates=[], bills=[], dailyRents=[];
  const warning="โหลดข้อมูลไม่สำเร็จ กรุณารีเฟรชหน้า";
  async function readAll(table,order) {
    const rows=[];
    for (;;) {
      let q=supabaseClient.from(table).select("*");
      for(const key of order) q=q.order(key);
      const {data,error}=await q.range(rows.length,rows.length+499);
      if(error) throw error;
      rows.push(...data);
      if(data.length<500)return rows;
    }
  }
  async function refresh(silent=false){
    const rev=++revision;
    const oldOwner=owner.value, oldYear=year.value;
    owner.replaceChildren(new Option("เจ้าของทั้งหมด",""),...state.owners.map(o=>new Option(o.name,o.id)));
    if(state.owners.some(o=>o.id===oldOwner))owner.value=oldOwner;
    rents=getRentTransactions(false).sort((a,b)=>b.tx_date.localeCompare(a.tx_date));
    const years=new Set([...getYearOptions().filter(y=>y!==ALL_YEARS),current.slice(0,4),String(now.getFullYear()+1),String(now.getFullYear()-1)]);
    for(const room of getRentalRooms()){
      for(const fee of room.lease_fees)years.add(fee.due.slice(0,4));
      for(const lease of room.room_leases){
        for(let y=+lease.starts.slice(0,4);y<=+lease.ends.slice(0,4);y++)years.add(String(y));
      }
    }
    year.replaceChildren(...[...years].sort().reverse().map(y=>new Option("ปี "+y,y)));
    year.value=oldYear||current.slice(0,4);
    ready=false;
    download.disabled=true;
    notice.textContent=silent?"":"กำลังโหลดข้อมูล…";
    root.querySelector(".pay-scroll").inert=true;
    try {
      const result=await Promise.all([readAll("rent_rates",["room_id","effective_month"]),readAll("utility_payments",["room_id","bill_month","kind"]),readAll("daily_rents",["room_id","bill_month"])]);
      if(rev!==revision)return;
      [rates,bills,dailyRents]=result;
      for(const y of new Set(dailyRents.map(r=>r.bill_month.slice(0,4)))){
        if(!years.has(y))year.add(new Option("ปี "+y,y));
      }
      ready=true;
      notice.textContent="";
    } catch(error) {
      if(rev!==revision)return;
      rates=[];bills=[];dailyRents=[];
      notice.textContent=error.code==="PGRST205"?warning:"โหลดข้อมูลรับชำระเงินไม่สำเร็จ กรุณารีเฟรชหน้า";
    }
    root.querySelector(".pay-scroll").inert=!ready;
    render();
  }
  function rate(room,date) {
    const row=rates.filter(r=>r.room_id===room.id&&r.effective_month<=date).at(-1);
    const previous=rents.find(r=>r.room_id===room.id&&r.tx_date.slice(0,7)<=date.slice(0,7)&&Number(r.amount)>0);
    return row?.amount??previous?.amount??null;
  }
  const isPaid=(item,i)=>!!item && (i===0 ? item.complete??(Number(item.amount)>0) : item.paid!==false);
  function hasRegularDue(room,date){
    const key=date.slice(0,7);
    return room.room_leases.length ? !!leaseForMonth(room,key)
      : key>=(room.contract_start_date||room.rent_start_date||"").slice(0,7);
  }
  function entries(room,date,combine=true) {
    const rental=rents.filter(r=>r.room_id===room.id&&r.tx_date.slice(0,7)===date.slice(0,7));
    const data=[rental[0],...kinds.slice(1).map(k=>bills.find(b=>b.room_id===room.id&&b.bill_month===date&&b.kind===k))];
    if(rental.length>1)data[0]={multiple:true,amount:rental.reduce((a,r)=>a+Number(r.amount),0)};
    const daily=dailyRents.find(d=>d.room_id===room.id&&d.bill_month===date);
    if(combine&&daily){
      const regular=data[0];
      const complete=daily.paid&&(isPaid(regular,0)||!hasRegularDue(room,date));
      const amount=Number(regular?.amount??0)+(daily.paid?Number(daily.amount):0);
      data[0]={amount,complete,daily};
    }
    return data;
  }
  function commissionRecords(transactions,roomId,y){
    return transactions.filter(tx=>tx.room_id===roomId && tx.flow_type==="expense" &&
      tx.tx_date.startsWith(y+"-") && /ค่านายหน้า|ค่าคอม(?!พิวเตอร์)|\bcommission\b/i.test([tx.item_name,tx.details].join(" ")));
  }
  function feeRows(room){
    const saved=commissionRecords(state.transactions,room.id,year.value);
    const plans=room.lease_fees.filter(f=>f.due.startsWith(year.value+"-"));
    const unlinked=saved.filter(tx=>!plans.some(p=>p.id===tx.id));
    // Imported leases have no explicit fee settings. Only suggest their first instalment.
    for(const lease of room.room_leases){
      if(lease.source!=="legacy"||!lease.starts.startsWith(year.value+"-"))continue;
      if(room.lease_fees.some(f=>f.lease_id===lease.id)||unlinked.length)continue;
      const amount=lease.rent??rate(room,current+"-01")??rate(room,lease.starts)??"";
      plans.push({id:lease.id,lease_id:lease.id,due:lease.starts,amount,start_due:lease.starts});
    }
    return plans.concat(unlinked.map(tx=>({id:tx.id,due:tx.tx_date,amount:tx.amount})))
      .map(p=>({...p,tx:saved.find(t=>t.id===p.id),lease:room.room_leases.find(l=>l.id===p.lease_id)}))
      .sort((a,b)=>a.due.localeCompare(b.due));
  }
  function renewalMonths(room){
    const leases=room.room_leases;
    const result=new Set(leases.map(lease=>lease.starts.slice(0,7)));
    // Only project the next start when no later contract has been recorded.
    const latest=leases.at(-1);
    if(latest?.ends&&!latest.vacant_after){
      const [y,m]=latest.ends.split("-").map(Number);
      result.add(new Date(Date.UTC(y,m,1)).toISOString().slice(0,7));
    }
    return result;
  }

  function feeMonth(fee){
    return (fee.lease?.starts||fee.due).slice(0,7);
  }
  function commissionInfo(fees){
    const paid=fees.filter(f=>f.tx);
    const sum=paid.reduce((n,f)=>n+Number(f.tx.amount),0);
    const labels=[...new Set(fees.map(f=>months[+feeMonth(f).slice(5)-1]))];
    const label=fees.length?"สัญญาใหม่ "+labels.join(", "):"";
    const status=paid.length===fees.length?"true":paid.length?"mixed":"false";
    return {sum,label,status,hasPaid:paid.length>0};
  }
  function commissionCell(room,fees){
    const {sum,label,status,hasPaid}=commissionInfo(fees);
    const title=esc("ค่าคอมฯ ห้อง "+room.room_code+" "+label+" · จ่ายแล้ว "+fmt(sum)+" บาท");
    return `<td class="commission" rowspan="${detailed?3:1}">${fees.length?
      `<button type="button" data-commission role="checkbox" aria-checked="${status}" aria-label="${title}" title="${title}">
        <span class="commission-status" aria-hidden="true"><span class="tick ${hasPaid?"checked":""}">${status==="mixed"?"−":hasPaid?"✓":""}</span>${hasPaid?fmt(sum):""}</span>
        <small class="pay-day">${label}</small></button>`:"—"}</td>`;
  }
  function editCommission(room){
    const fees=feeRows(room);
    const form=openForm("ค่าคอมฯ · "+esc(room.room_code)+" · "+year.value,`
      <p>เลือกงวดที่จ่ายแล้วและแก้ยอดได้ทีละสัญญา</p>
      ${fees.map((f,i)=>`<section class="fee-line">
        <strong>${f.lease?leaseDate(f.lease.starts)+" – "+leaseDate(f.lease.ends):esc(f.tx?.details||"ค่าคอมฯ เดิม")}</strong>
        <small>${f.lease?"กำหนดจ่าย":"รายการเดิม"} ${leaseDate(f.due)}</small>
        <fieldset style="--bill:var(--green)">
          <label><input type="checkbox" name="paid${i}" ${f.tx?"checked":""}>จ่ายแล้ว</label>
          <input type="number" aria-label="ยอดค่าคอมฯ งวด ${i+1}" name="amount${i}" min=".01" step=".01" required value="${f.tx?.amount??f.amount}">
        </fieldset></section>`).join("")}
      <div class="fee-summary"></div><p class="commission-effect removing"></p>`,async()=>{
        const changes=fees.flatMap((f,i)=>{
          const amount=checked(i)?value(i):null,previous=f.tx?Number(f.tx.amount):null;
          const original=Number(f.amount);
          return amount===previous&&value(i)===original?[]:[{id:f.id,previous,amount,original,planned:value(i),expected_due:f.due,start_due:f.start_due}];
        });
        if(!changes.length){dialog.close();return false}
        const {error}=await supabaseClient.rpc("set_lease_fees",{p_room:room.id,p_changes:changes});
        if(error)throw error;
        for(const change of changes){
          const plan=room.lease_fees.find(p=>p.id===change.id);
          if(plan)plan.amount=change.planned;
          else room.lease_fees.push({id:change.id,lease_id:change.start_due?change.id:null,due:fees.find(f=>f.id===change.id).due,amount:change.planned});
        }
        return true;
      });
    const checked=i=>form.elements["paid"+i].checked;
    const value=i=>Number(form.elements["amount"+i].value);
    function totals(){
      let paid=0,total=0,removed=0;
      fees.forEach((f,i)=>{
        total+=value(i);
        if(checked(i))paid+=value(i);
        else if(f.tx)removed+=Number(f.tx.amount);
      });
      form.querySelector(".fee-summary").innerHTML=`รวม ${fmt(total)} บาท · จ่ายแล้ว ${fmt(paid)} บาท<br><b>คงเหลือ ${fmt(total-paid)} บาท</b>`;
      form.querySelector(".commission-effect").textContent=removed?"เมื่อบันทึก จะลบค่าใช้จ่ายที่เอาติ๊กออก "+fmt(removed)+" บาท":"";
    }
    form.oninput=totals;
    totals();
  }
  const download=el("#payDownload");
  download.prepend(el("#download svg").cloneNode(true));
  let visibleRooms=[];
  download.onclick=()=>{
    const context=[owner.selectedOptions[0].text,visibleRooms.length+" ห้อง"].join(" · ");
    const lines=visibleRooms.map(({room,price,day,fees,renewals,data,beforeStart})=>({
      code:room.room_code,price,day,
      fees:indices=>commissionInfo(fees.filter(f=>indices.includes(+feeMonth(f).slice(5)-1))),
      cells:data.map((items,j)=>({
        renewal:renewals.has(year.value+"-"+MONTH_NAMES[j].value),
        bills:items.map((item,i)=>beforeStart[j]?null:{paid:isPaid(item,i),amount:item?.amount??null})
      }))
    }));
    document.dispatchEvent(new CustomEvent("payment-report",{detail:{year:year.value,context,lines,names,paint}}));
  };
  let sortKey="", direction=0;
  const roomOrder=new Intl.Collator("th",{numeric:true});
  function sortButton(key,label,description=label){
    const active=sortKey===key;
    const arrow=active?(direction===1?"▲":"▼"):"⇅";
    const action=active&&direction===-1?"กลับไปเรียงตามวันที่จ่ายเริ่มต้น":
      "เรียงตาม"+description+(active?" จากมากไปน้อย":" จากน้อยไปมาก");
    return `<button type="button" data-sort="${key}" class="${active?"sorted":""}" title="${action}" aria-label="${action}">${label} <span aria-hidden="true">${arrow}</span></button>`;
  }
  function sortValue(row){
    if(sortKey==="price")return row.price;
    if(sortKey==="day")return row.day;
    if(sortKey==="fee"){
      const starts=row.fees.map(f=>Number(feeMonth(f).slice(5)));
      return starts.length?Math.min(...starts):null;
    }
    const j=Number(sortKey);
    return row.beforeStart[j]?null:row.data[j].filter(isPaid).length;
  }
  function compareRows(a,b){
    const byRoom=roomOrder.compare(a.room.room_code,b.room.room_code);
    if(sortKey==="room")return byRoom*direction;
    const fallback=(a.day??32)-(b.day??32)||byRoom;
    if(!sortKey)return fallback;
    const x=sortValue(a),y=sortValue(b);
    // No bill or missing values always follow the sortable rooms.
    if(x==null||y==null)return Number(x==null)-Number(y==null)||fallback;
    return (x-y)*direction||fallback;
  }
  function render() {
    visibleRooms=[];
    status.disabled=!ready;
    month.hidden=!status.value;
    const dates=MONTH_NAMES.map(m=>year.value+"-"+m.value+"-01");
    const displayMonth=year.value+"-"+(status.value?month.value:current.slice(5));
    const displayLease=room=>leaseForMonth(room,displayMonth)||room.room_leases.filter(l=>l.starts.slice(0,7)<=displayMonth).at(-1)||room.room_leases[0];
    const dueDay=room=>Number((displayLease(room)?.starts||room.contract_start_date)?.slice(8,10))||null;
    const rooms=getRentalRooms().filter(r=>(!owner.value||owner.value===r.owner_id)&&r.room_code.toLowerCase().includes(search.value.trim().toLowerCase()));
    root.classList.toggle("detailed",detailed);
    const dayButton=sortButton("day","วันที่จ่าย","วันที่จ่ายค่าเช่า");
    const priceButton=sortButton("price","ค่าเช่า/เดือน","ยอดค่าเช่าต่อเดือน");
    root.querySelector("thead").innerHTML=`<tr>
      <th>${sortButton("room","ห้อง","เลขห้อง")}${detailed?dayButton:""}</th>
      <th>${detailed?"รายการ"+priceButton:priceButton+dayButton}</th>
      <th>${sortButton("fee","ค่าคอมฯ","เดือนเริ่มสัญญาใหม่")}</th>
      ${months.map((m,j)=>`<th>${sortButton(String(j),m,"จำนวนรายการที่จ่ายแล้วในเดือน"+MONTH_NAMES[j].label)}</th>`).join("")}</tr>`;
    for(const room of rooms){
      const data=dates.map(d=>entries(room,d));
      // Imported zero rent entries are placeholders. Keep their IDs for edits.
      const beforeStart=data.map(([rent,power,water],j)=>
        !hasRegularDue(room,dates[j]) && !Number(rent?.amount) && !rent?.daily && !power && !water
      );
      const selected=Number(month.value)-1;
      if(status.value&&(beforeStart[selected]||data[selected].every(isPaid)!==(status.value==="yes")))continue;
      const day=dueDay(room);
      const fees=feeRows(room),renewals=renewalMonths(room);
      const monthlyRate=rate(room,displayMonth+"-01")??displayLease(room)?.rent;
      visibleRooms.push({room,price:monthlyRate,day,fees,renewals,data,beforeStart});
    }
    visibleRooms.sort(compareRows);
    root.querySelector("tbody").innerHTML=visibleRooms.map(({room,price:monthlyRate,day,fees,renewals,data,beforeStart})=>{
      const price=`<button class="pay-rate" data-price title="ตั้งอัตราค่าเช่า">${fmt(monthlyRate)} ${pencil}</button>
        <small class="pay-day">${day?"จ่ายทุกวันที่ "+day:"ยังไม่ระบุวันจ่าย"}</small>`;
      const code=esc(room.room_code);
      return (detailed?kinds:["all"]).map((k,i)=>{
        const cells=data.map((group,j)=>{
          const renewal=renewals.has(dates[j].slice(0,7));
          const frame=renewal?` class="renew ${detailed?["first","middle","last"][i]:"first last"}"`:"";
          const title=code+" "+MONTH_NAMES[j].label+" "+year.value+(renewal?" · เดือนเริ่มสัญญาใหม่":"");
          if(beforeStart[j]){
            const label=title+" · ไม่มีงวดตามสัญญา";
            return `<td${frame}><button class="pay-cell pay-before-start" title="${label}" aria-label="${label}" data-date="${dates[j]}" data-kind="${k}">—</button></td>`;
          }
          const describe=group.map((item,n)=>names[n]+" "+(!ready&&n?"ไม่พร้อม":isPaid(item,n)?"จ่ายแล้ว "+(item.amount==null?"":fmt(item.amount)):"ยังไม่จ่าย"+(item?.amount!=null?" "+fmt(item.amount):"")));
          if(group[0]?.daily){
            const {amount,complete,daily}=group[0];
            describe[0]="ค่าเช่า"+(complete?"จ่ายครบ":"ยังจ่ายไม่ครบ")+" · รับแล้ว "+fmt(amount)+" บาท · รายวัน "+fmt(daily.amount)+(daily.paid?" จ่ายแล้ว":" ยังไม่จ่าย");
          }
          const label=esc(title+" "+(detailed?describe[i]:describe.join(" • ")));
          const item=group[i];
          const content=detailed
            ? (!ready&&i?"—":`<span class="tick ${isPaid(item,i)?"checked":""}">${isPaid(item,i)?"✓":""}</span>${item?.amount!=null?fmt(item.amount):""}`)
            : group.map((entry,n)=>!ready&&n?'<i class="unknown">–</i>':tag(n,isPaid(entry,n))).join("");
          return `<td${frame}><button class="pay-cell" title="${label}" aria-label="${label}" data-date="${dates[j]}" data-kind="${k}" ${detailed&&i&&!ready?"disabled":""}>${content}</button></td>`;
        }).join("");
        const heading=detailed
          ? (i?"":`<th rowspan="3">${code}${price}</th>`)+`<td class="pay-type">${tag(i,true)}${names[i]}</td>`
          : `<th>${code}</th><td>${price}</td>`;
        return `<tr data-room="${room.id}" class="${i?"":"group-start"}" style="--bill:${paint[i]}">${heading}${i?"":commissionCell(room,fees)}${cells}</tr>`;
      }).join("");
    }).join("")||'<tr><td colspan="15">ไม่พบห้องที่ตรงกับเงื่อนไข</td></tr>';
    download.disabled=!ready||!visibleRooms.length;
  }

  function openForm(title,body,submit) {
    dialog.innerHTML=`<form><h2 id="payTitle">${title}</h2>${body}
      <div class="pay-error" role="alert"></div>
      <footer><button type="button" class="cancel">ยกเลิก</button><button class="commit">บันทึก</button></footer></form>`;
    const form=dialog.querySelector("form");
    form.querySelector(".cancel").onclick=()=>dialog.close();
    dialog.oncancel=e=>{if(busy)e.preventDefault()};
    form.onsubmit=async e=>{
      e.preventDefault();
      if(busy)return;
      busy=true;
      form.inert=true;
      form.querySelector(".commit").textContent="กำลังบันทึก…";
      try {
        if(!await submit(form))return;
        dialog.close();
        showSuccess();
        try {
          const {data}=await loadTransactions();
          state.transactions=data;
          renderAll();
          await refresh(true);
        }catch{ notice.textContent="บันทึกแล้ว แต่โหลดข้อมูลใหม่ไม่สำเร็จ กรุณารีเฟรชหน้า"; }
      } catch(error) {
        form.querySelector(".pay-error").textContent=error.message;
      } finally {
        busy=false;
        form.inert=false;
        form.querySelector(".commit").textContent="บันทึก";
      }
    };
    setupDateFields(form);
    dialog.showModal();
    return form;
  }
  function editRate(room){
    const price=rate(room,current+"-01");
    const form=openForm("ค่าเช่า · "+esc(room.room_code),`
      <p>ใช้เป็นยอดตั้งต้นเมื่อรับชำระ ยอดที่บันทึกแล้วจะคงเดิม</p>
      <label>เริ่มใช้เดือน<input type="month" name="start" required value="${current}"></label>
      <label>ค่าเช่าต่อเดือน (บาท)<input name="amount" type="number" step=".01" min=".01" required value="${price??""}"></label>
      ${ready?"":`<p>${warning}</p>`}`,async f=>{
        if(!ready)return false;
        const {error}=await supabaseClient.from("rent_rates").upsert({room_id:room.id,effective_month:f.start.value+"-01",amount:Number(f.amount.value)},{onConflict:"room_id,effective_month"}).select().single();
        if(error)throw error;
        return true;
      });
    form.start.onchange=()=>form.amount.value=rate(room,form.start.value+"-01")??"";
    form.querySelector(".commit").disabled=!ready;
  }
  function editMonth(room,date,kind) {
    const old=entries(room,date,false);
    const daily=dailyRents.find(d=>d.room_id===room.id&&d.bill_month===date);
    const last=new Date(Date.UTC(+date.slice(0,4),+date.slice(5,7),0)).toISOString().slice(0,10);
    const dailyFields=`
      <button type="button" class="daily-add" ${daily?"hidden":""}>＋ เพิ่มค่าเช่ารายวัน</button>
      <section class="daily-box" ${daily?"":"hidden"}>
        <header><strong>ค่าเช่ารายวัน</strong><button type="button" class="daily-remove">เอาออก</button></header>
        <div class="daily-range">
          <label>ตั้งแต่วันที่<input type="date" name="dailyStart" min="${date}" max="${last}" value="${daily?.starts??""}" required></label>
          <label>ถึงวันที่<input type="date" name="dailyEnd" min="${date}" max="${last}" value="${daily?.ends??""}" required></label>
        </div>
        <fieldset style="--bill:${paint[0]}">
          <label><input type="checkbox" name="dailyPaid" ${daily?.paid?"checked":""}>จ่ายแล้ว</label>
          <input type="number" name="dailyAmount" aria-label="ยอดค่าเช่ารายวันรวม" placeholder="ยอดรวม (บาท)" required min=".01" step=".01" value="${daily?.amount??""}">
        </fieldset>
      </section>`;
    const form=openForm(esc(room.room_code)+" · "+MONTH_NAMES[+date.slice(5,7)-1].label+" "+date.slice(0,4),`
      <p>ติ๊กเฉพาะยอดที่รับแล้ว กรอกยอดรายวันรวมได้ล่วงหน้า</p>
      ${kinds.map((k,i)=>{
        const item=old[i];
        const checked=isPaid(item,i);
        const value=i===0?(item?.amount||rate(room,date)):item?.amount;
        return `<fieldset style="--bill:${paint[i]}" ${(!ready&&i)||item?.multiple?"disabled":""}>
          <label><input type="checkbox" name="${k}" ${checked?"checked":""}>${names[i]}</label>
          <input type="number" aria-label="ยอด${names[i]}" name="${k}Amount" step=".01" min="${i?0:0.01}" ${i?"":"required"} placeholder="${i?"ไม่บังคับ":"ระบุยอด"}" value="${value??""}" ${i||checked?"":"disabled"}>
        </fieldset>${i===0?dailyFields:""}`;
      }).join("")}
      <p>${old[0]?.multiple?"พบค่าเช่าหลายรายการ จึงแสดงยอดรวมและล็อกการแก้ไขค่าเช่า":ready?"ค่าไฟและค่าน้ำไม่รวมในรายรับ เว้นยอดได้":warning}</p>`,async f=>{
        const changes=[];
        kinds.forEach((k,i)=>{
          const item=old[i], paid=f.elements[k].checked;
          if(item?.multiple||(!ready&&i))return;
          const raw=f.elements[k+"Amount"].value;
          const amount=(i||paid)&&raw!==""?Number(raw):null;
          if(!i&&!paid&&!isPaid(item,i))return;
          if(paid===isPaid(item,i)&&amount===(item?.amount??null))return;
          changes.push({kind:k,paid,amount,id:item?.id??null,previous:item?.amount??null,wasPaid:isPaid(item,i)});
        });
        if(!boxDaily.hidden){
          const starts=f.dailyStart.value,ends=f.dailyEnd.value,amount=Number(f.dailyAmount.value),paid=f.dailyPaid.checked;
          if(!starts||!ends||starts<date||ends>last||starts>ends)throw Error("กรุณาระบุช่วงวันที่ภายในเดือนนี้ และให้วันสิ้นสุดตรงกับหรือหลังวันเริ่ม");
          if(!daily||daily.starts!==starts||daily.ends!==ends||daily.amount!==amount||daily.paid!==paid)
            changes.push({kind:"daily",before:daily??null,starts,ends,amount,paid});
        } else if(daily)changes.push({kind:"daily",before:daily,amount:null,paid:false});
        if(!changes.length){dialog.close();return false;}
        if(ready){
          const {error}=await supabaseClient.rpc("save_room_payments",{p_room:room.id,p_month:date,p_changes:changes});
          if(error)throw error;
        } else throw Error(warning);
        return true;
      });
    const boxDaily=form.querySelector(".daily-box"),add=form.querySelector(".daily-add");
    function toggleDaily(show){
      boxDaily.hidden=!show;
      add.hidden=show;
      boxDaily.querySelectorAll("input").forEach(field=>field.disabled=!show);
      add.textContent=daily?"↶ คืนรายการรายวันก่อนบันทึก":"＋ เพิ่มค่าเช่ารายวัน";
    }
    toggleDaily(!!daily);
    add.onclick=()=>{toggleDaily(true);boxDaily.querySelector("input").focus()};
    form.querySelector(".daily-remove").onclick=()=>toggleDaily(false);
    kinds.forEach(k=>{
      const box=form.elements[k], input=form.elements[k+"Amount"];
      box.onchange=()=>{if(k==="rent")input.disabled=!box.checked;if(box.checked)input.focus()};
    });
    if(kind!=="all")form.elements[kind+"Amount"].focus();
  }
  root.addEventListener("click",e=>{
    const btn=e.target.closest("button");
    if(!btn||busy)return;
    if(btn.hasAttribute("data-sort")){
      const key=btn.dataset.sort;
      direction=key!==sortKey?1:direction===1?-1:0;
      sortKey=direction?key:"";
      render();
      root.querySelector(".pay-scroll").scrollTop=0;
      root.querySelector(`[data-sort="${key}"]`).focus({preventScroll:true});
      return;
    }
    if(btn.dataset.mode){
      detailed=btn.dataset.mode==="detail";
      root.querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",b===btn));
      render();
    }
    const tr=btn.closest("[data-room]");
    if(!tr)return;
    const room=state.rooms.find(r=>r.id===tr.dataset.room);
    if(btn.hasAttribute("data-commission"))editCommission(room);
    else if(btn.hasAttribute("data-price"))editRate(room);
    else editMonth(room,btn.dataset.date,btn.dataset.kind);
  });
  [owner,year,status,month].forEach(s=>s.onchange=render);
  search.oninput=render;
  window.addEventListener("hashchange",()=>{if(location.hash==="#payments"&&ready)render()});
  document.addEventListener("portfolio-loaded",()=>refresh());
})();

