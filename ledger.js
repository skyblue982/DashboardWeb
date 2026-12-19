const ledgerYear=document.querySelector("#ledgerYear");
const ledgerSearch=document.querySelector("#ledgerSearch");
const ledgerBody=document.querySelector("#ledgerBody");
const ledgerDialog=document.querySelector("#ledgerDialog");
const ledgerForm=document.querySelector("#ledgerForm");
const ledgerError=document.querySelector("#ledgerError");
const ledgerHistory=document.querySelector("#ledgerHistory");
const ledgerNames={expense:"ค่าใช้จ่าย",capital:"ทุน"};
let selectedLedger=null;
let ledgerBusy=false;

function ledgerDescription(tx){
  const name=tx.item_name?.trim();
  const details=tx.details?.trim();
  if(!details)return name||ledgerNames[tx.flow_type];
  return name && name!==ledgerNames[tx.flow_type] && name!==details ? name+" · "+details : details;
}
function ledgerLine(tx,canDelete=false){
  const label=ledgerDescription(tx);
  return `<div class="ledger-line">
    <time datetime="${tx.tx_date}">${months[Number(tx.tx_date.slice(5,7))-1]}</time>
    <span>${escapeHtml(label)}</span><b>${money(Number(tx.amount))}</b>
    ${canDelete?`<button type="button" data-remove="${tx.id}">ลบ</button>`:""}
  </div>`;
}
function newestLedgerFirst(a,b){
  return b.tx_date.localeCompare(a.tx_date)||String(b.created_at||"").localeCompare(String(a.created_at||""));
}
function ledgerPreview(items){
  if(!items.length)return '<span class="no-entries">ยังไม่มีรายการ</span>';
  const lines=items.sort(newestLedgerFirst).map(tx=>ledgerLine(tx));
  if(lines.length<=3)return lines.join("");
  return lines.slice(0,3).join("")+
    `<div class="ledger-extra" hidden>${lines.slice(3).join("")}</div>
     <button type="button" class="ledger-more" aria-expanded="false">ดูทั้งหมด (${lines.length} รายการ)</button>`;
}
function renderLedger(){
  const type=state.entryTab;
  if(!ledgerNames[type])return;
  const year=ledgerYear.value||String(new Date().getFullYear());
  const years=new Set([...getFormYearOptions(),year,String(new Date().getFullYear()-1)]);
  ledgerYear.replaceChildren(...[...years].sort().reverse().map(y=>new Option("ปี "+y,y,false,y===year)));
  const q=ledgerSearch.value.trim().toLowerCase();
  const rooms=state.rooms.filter(r=>[r.room_code,r.owner_name].some(v=>v.toLowerCase().includes(q)))
    .sort((a,b)=>Number(isRentalRoom(b))-Number(isRentalRoom(a))||a.room_code.localeCompare(b.room_code,"th",{numeric:true}));
  const grouped=new Map(rooms.map(room=>[room.id,[]]));
  for(const tx of state.transactions){
    if(tx.flow_type===type&&tx.tx_date.slice(0,4)===ledgerYear.value)grouped.get(tx.room_id)?.push(tx);
  }
  let grand=0,count=0;
  document.querySelector("#ledgerItems").textContent="รายการ"+ledgerNames[type]+" · "+ledgerYear.value;
  const firstOwn=rooms.findIndex(room=>!isRentalRoom(room));
  ledgerBody.innerHTML=rooms.map((room,index)=>{
    const items=grouped.get(room.id);
    const sum=items.reduce((total,tx)=>total+Math.round(Number(tx.amount)*100),0);
    grand+=sum;
    count+=items.length;
    const code=escapeHtml(room.room_code);
    const divider=firstOwn>0 && index===firstOwn
      ? `<tr class="room-divider"><td colspan="5"><span>อยู่เอง · ${rooms.length-firstOwn} ห้อง</span></td></tr>`
      : "";
    return `${divider}<tr data-room="${room.id}">
      <th scope="row"><button aria-label="บันทึก${ledgerNames[type]} ห้อง ${code}">${code}<small>${escapeHtml(room.owner_name)}</small><small>฿${money(sum/100)}</small></button></th>
      <td>${escapeHtml(room.owner_name)}</td>
      <td>${ledgerPreview(items)}</td>
      <td>${money(sum/100)}</td>
      <td><button class="ledger-add" aria-label="เพิ่มรายการห้อง ${code}">＋</button></td>
    </tr>`;
  }).join("")||'<tr><td colspan="5">ไม่พบห้องที่ค้นหา</td></tr>';
  document.querySelector("#ledgerCount").textContent=rooms.length+" ห้อง · "+count+" รายการ";
  document.querySelector("#ledgerTotal").textContent=ledgerNames[type]+"รวม "+money(grand/100)+" บาท";
}
ledgerYear.onchange=renderLedger;
ledgerSearch.oninput=renderLedger;
function showLedgerHistory(){
  const {room,type,year}=selectedLedger;
  const items=state.transactions.filter(tx=>tx.room_id===room.id&&tx.flow_type===type&&tx.tx_date.startsWith(year+"-"));
  document.querySelector("#ledgerHistoryTitle").textContent="ประวัติปี "+year+" · "+items.length+" รายการ";
  ledgerHistory.innerHTML=items.sort(newestLedgerFirst).map(tx=>ledgerLine(tx,true)).join("")||"ยังไม่มีรายการ";
}
function toggleInterval(){
  const enabled=selectedLedger.type==="expense"&&ledgerForm.elements.recurring.checked;
  document.querySelector("#repeatInterval").hidden=!enabled;
  ledgerForm.elements.interval.disabled=!enabled;
  ledgerForm.elements.interval.required=enabled;
  ledgerForm.elements.details.required=enabled;
}
ledgerForm.elements.recurring.onchange=toggleInterval;
ledgerBody.onclick=e=>{
  const more=e.target.closest(".ledger-more");
  if(more){
    const extra=more.previousElementSibling;
    more.dataset.label ||= more.textContent;
    extra.hidden=!extra.hidden;
    more.setAttribute("aria-expanded",String(!extra.hidden));
    more.textContent=extra.hidden?more.dataset.label:"ย่อรายการ";
    return;
  }
  const tr=e.target.closest("tr[data-room]");
  if(!tr||ledgerBusy)return;
  const room=state.rooms.find(r=>r.id===tr.dataset.room);
  const type=state.entryTab;
  const year=ledgerYear.value;
  selectedLedger={room,type,year};
  ledgerForm.reset();
  ledgerError.textContent="";
  document.querySelector("#ledgerTitle").textContent="บันทึก"+ledgerNames[type]+" · "+room.room_code+" · "+year;
  document.querySelector("#capitalLabel").hidden=type!=="capital";
  document.querySelector("#repeatLabel").hidden=type!=="expense";
  toggleInterval();
  ledgerForm.elements.month.innerHTML=buildMonthOptions(getDefaultMonthValue().slice(5));
  showLedgerHistory();
  ledgerDialog.showModal();
  ledgerDialog.scrollTop=0;
  ledgerForm.elements.amount.focus();
};
document.querySelector("#ledgerClose").onclick=()=>ledgerDialog.close();
ledgerDialog.oncancel=e=>{if(ledgerBusy)e.preventDefault()};
async function withLedgerSave(action){
  if(ledgerBusy)return;
  ledgerBusy=true;
  ledgerDialog.inert=true;
  ledgerError.textContent="";
  try{await action()}catch(error){ledgerError.textContent=error.message}
  finally{ledgerBusy=false;ledgerDialog.inert=false}
}
ledgerForm.onsubmit=e=>{
  e.preventDefault();
  withLedgerSave(async()=>{
    const {room,type,year}=selectedLedger;
    const fields=ledgerForm.elements;
    const recurring=type==="expense"&&fields.recurring.checked;
    const details=fields.details.value.trim();
    if(recurring&&!details)throw Error("กรุณาระบุชื่องานในรายละเอียด");
    if(recurring&&!state.maintenanceAvailable)throw Error("ระบบงานประจำยังไม่พร้อมใช้งาน");
    const txDate=year+"-"+fields.month.value+"-01";
    const tx=await insertTransaction({roomCode:room.room_code,txDate,flowType:type,
      amount:Number(fields.amount.value),itemName:type==="capital"?fields.itemName.value.trim()||"ทุน":"ค่าใช้จ่าย",details});
    state.transactions.unshift(tx);
    state.transactions.sort((a,b)=>b.tx_date.localeCompare(a.tx_date));
    renderAll();
    if(recurring){
      try{
        await upsertMaintenanceRule({roomCode:room.room_code,taskName:details,details,intervalMonths:Number(fields.interval.value),lastDoneDate:txDate});
      }catch(error){
        showLedgerHistory();
        ledgerForm.reset();
        toggleInterval();
        throw Error("บันทึกค่าใช้จ่ายแล้ว แต่ตั้งรอบงานไม่ได้ • "+error.message);
      }
    }
    ledgerDialog.close();
    document.dispatchEvent(new Event("room-saved"));
  });
};
ledgerHistory.onclick=e=>{
  const id=e.target.dataset.remove;
  if(!id)return;
  const {room,type}=selectedLedger;
  const tx=state.transactions.find(t=>t.id===id);
  if(!confirm("ลบ"+ledgerNames[type]+" ห้อง "+room.room_code+" จำนวน "+money(Number(tx.amount))+" บาท ใช่ไหม?"))return;
  withLedgerSave(async()=>{
    const {error}=await supabaseClient.from("transactions").delete().eq("id",id).eq("room_id",room.id).eq("flow_type",type).select("id").single();
    if(error)throw error;
    state.transactions=state.transactions.filter(t=>t.id!==id);
    renderAll();
    showLedgerHistory();
  });
};

