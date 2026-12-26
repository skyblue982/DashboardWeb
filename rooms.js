const roomSearch = document.querySelector("#roomSearch");
const roomConfirm = document.querySelector("#roomConfirm");
const saveRoom = document.querySelector("#saveRoom");
const roomError = document.querySelector("#roomError");
const fields = {
  owner_id:["เจ้าของห้อง","select"],
  tenant_name:["ชื่อผู้เช่า","text"],
  usage_type:["การใช้งาน","select"],
  contract_start_date:["เริ่มสัญญา","date"],
  contract_end_date:["สิ้นสุดสัญญา","date"],
  rent_start_date:["เริ่มปล่อยเช่า","month"],
  deposit_amount:["ค่ามัดจำ","number"],
  notes:["หมายเหตุ","text"]
};
const roomUsage = {rental:"ปล่อยเช่า",owner_use:"อยู่เอง"};
let pendingEdit=null;

const roomHeader=roomDeleteList.closest("table").tHead;
const roomCollator=new Intl.Collator("th",{numeric:true});
let managementSort="",managementDirection=0;

for(const [i,key] of ["room_code",...Object.keys(fields)].entries()){
  const th=roomHeader.rows[0].cells[i];
  const button=document.createElement("button");
  button.type="button";
  button.dataset.manageSort=key;
  button.textContent=th.textContent;
  const arrow=document.createElement("span");
  arrow.setAttribute("aria-hidden","true");
  button.append(arrow);
  th.replaceChildren(button);
  button.onclick=()=>{
    if(pendingEdit)return;
    managementDirection=key!==managementSort?1:managementDirection===1?-1:0;
    managementSort=managementDirection?key:"";
    renderRoomGrid();
    roomHeader.closest(".room-grid").scrollTop=0;
  };
}

function compareManagedRooms(a,b,today){
  const key=managementSort;
  const value=r=>key==="owner_id"?r.owner_name:key==="rent_start_date"?r[key]?.slice(0,7):r[key];
  const x=value(a),y=value(b);
  const missing=v=>v==null||String(v).trim()==="";
  const tie=roomCollator.compare(a.room_code,b.room_code);
  if(missing(x)||missing(y))return Number(missing(x))-Number(missing(y))||tie;
  if(key==="contract_end_date"){
    // Keep current contracts ahead of future starts and expired contracts.
    const group=r=>r.contract_end_date<today?2:r.contract_start_date>today?1:0;
    const priority=group(a)-group(b);
    if(priority)return priority;
  }
  const order=key==="deposit_amount"?Number(x)-Number(y):roomCollator.compare(x,y);
  return order*managementDirection||tie;
}

function expiryHint(end,today){
  if(!end)return "";
  const days=(Date.parse(end)-Date.parse(today))/86400000;
  const tone=days<0?"expired":days<=30?"soon":days<=60?"upcoming":"";
  const text=days<0?"หมดสัญญาแล้ว "+(-days)+" วัน":days===0?"หมดสัญญาวันนี้":"เหลือ "+days+" วัน";
  return ` data-expiry="${tone}" title="${text}"`;
}

function renderRoomGrid(){
  const today=leaseToday();
  for(const button of roomHeader.querySelectorAll("[data-manage-sort]")){
    const active=button.dataset.manageSort===managementSort;
    const direction=active?managementDirection:0;
    button.lastElementChild.textContent=direction===1?"▲":direction===-1?"▼":"⇅";
    button.parentElement.setAttribute("aria-sort",direction===1?"ascending":direction===-1?"descending":"none");
    button.title=direction===-1?"กลับลำดับเดิม":direction===1?"เรียงย้อนกลับ":
      button.dataset.manageSort==="contract_end_date"?"ใกล้หมดสัญญาก่อน":"เรียงจากน้อยไปมาก";
  }
  managementOwnerFilter.options[0].textContent="เจ้าของทั้งหมด";
  const query=roomSearch.value.trim().toLowerCase();
  const rooms=getManagedRooms().filter(r=>[r.room_code,r.tenant_name].some(s=>s?.toLowerCase().includes(query)));
  if(managementSort&&managementSort!=="usage_type")rooms.sort((a,b)=>compareManagedRooms(a,b,today));
  const options={owner_id:state.owners.map(o=>[o.id,o.name]),usage_type:Object.entries(roomUsage)};
  function roomRow(room){
    const code=escapeHtml(room.room_code);
    const controls=Object.entries(fields).map(([key,[label,type]])=>{
      const value=type==="month"?room[key]?.slice(0,7)??"":room[key]??"";
      const attrs=`data-key="${key}" aria-label="${label} ${code}"`;
      const input=type==="select"
        ? `<select ${attrs}>${options[key].map(([id,name])=>`<option value="${escapeHtml(id)}" ${id===value?"selected":""}>${escapeHtml(name)}</option>`).join("")}</select>`
        : `<input ${attrs} type="${type}" value="${escapeHtml(value)}" placeholder="—" ${type==="number"?'min="0" step="0.01"':""} ${type==="month"&&room.usage_type==="owner_use"?"disabled":""}>`;
      return `<td${key==="contract_end_date"?expiryHint(value,today):""}>${input}</td>`;
    }).join("");
    return `<tr data-id="${room.id}"><th scope="row">${code}${isRentalRoom(room)?leaseButton(room):""}</th>${controls}<td><button class="remove-room" data-room-id="${room.id}" data-room-code="${code}" aria-label="ลบห้อง ${code}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg></button></td></tr>`;
  }
  const rentals=rooms.filter(isRentalRoom);
  const own=rooms.filter(room=>!isRentalRoom(room));
  const ownFirst=managementSort==="usage_type"&&managementDirection===-1;
  const [first,second]=ownFirst?[own,rentals]:[rentals,own];
  const divider=first.length && second.length
    ? `<tr class="room-divider"><td colspan="10"><span>${ownFirst?"ปล่อยเช่า":"อยู่เอง"} · ${second.length} ห้อง</span></td></tr>`
    : "";
  roomDeleteList.innerHTML=first.map(roomRow).join("")+divider+second.map(roomRow).join("")
    ||'<tr><td colspan="10">ไม่พบห้องที่ตรงกับเงื่อนไข</td></tr>';
  setupDateFields(roomDeleteList);
}
roomSearch.oninput=renderRoomGrid;
function restoreField(input){
  input.value=input.tagName==="SELECT"?[...input.options].find(o=>o.defaultSelected)?.value:input.defaultValue;
  input.syncDisplay?.();
}
function displayField(key,value){
  if(value==null||value==="")return "ยังไม่ระบุ";
  if(key==="owner_id")return state.owners.find(o=>o.id===value)?.name??"—";
  if(key==="usage_type")return roomUsage[value];
  if(key==="deposit_amount")return money(Number(value))+" บาท";
  if(key==="rent_start_date")return value.slice(0,7).split("-").reverse().join("/");
  if(fields[key][1]==="date")return value.split("-").reverse().join("/");
  return value;
}
function finishEdit(input){
  const key=input.dataset.key;
  if(!key||pendingEdit||!input.isConnected)return;
  const room=state.rooms.find(r=>r.id===input.closest("tr").dataset.id);
  let value=input.value.trim()||null;
  if(!input.validity.valid){input.reportValidity();return}
  if(key==="deposit_amount"&&value!==null)value=Number(value);
  if(key==="rent_start_date"&&value){
    if(room[key]?.slice(0,7)===value)return;
    value+="-01";
  }
  if(value===(room[key]??null)){restoreField(input);return}
  const patch={[key]:value};
  if(key==="usage_type"&&value==="owner_use"&&room.rent_start_date)patch.rent_start_date=null;
  const changed={...room,...patch};
  let invalid="";
  if(key.startsWith("contract_")){
    const start=changed.contract_start_date, end=changed.contract_end_date;
    const leases=isRentalRoom(room)?room.room_leases:[];
    const previous=leases.slice(0,-1).find(l=>start<=l.ends);
    if(leases.length&&(!start||!end))invalid="กรุณาระบุวันเริ่มและวันสิ้นสุดสัญญาให้ครบ";
    else if(start&&end&&start>end)invalid="วันสิ้นสุดสัญญาต้องไม่ก่อนวันเริ่มต้น";
    else if(previous)invalid="วันเริ่มสัญญาต้องอยู่หลังวันสิ้นสุดสัญญาก่อนหน้า "+displayField("contract_end_date",previous.ends);
  }
  pendingEdit={room,patch,input};
  document.querySelector("#roomPrompt").textContent="ห้อง "+room.room_code+" · "+fields[key][0];
  document.querySelector("#roomChanges").innerHTML=Object.keys(patch).map(k=>`
    <div><small>${k===key?"ค่าเดิม":fields[k][0]}</small>${escapeHtml(displayField(k,room[k]))}</div>
    <div><small>ค่าใหม่</small>${escapeHtml(displayField(k,patch[k]))}</div>`).join("");
  roomError.textContent=invalid;
  saveRoom.disabled=!!invalid;
  roomConfirm.showModal();
}
roomDeleteList.addEventListener("keydown",e=>{
  if(!e.target.dataset.key||e.isComposing)return;
  if(e.key==="Escape"){restoreField(e.target);e.target.blur()}
  if(e.key==="Enter"){e.preventDefault();finishEdit(e.target)}
});
roomDeleteList.addEventListener("focusout",e=>finishEdit(e.target));
roomDeleteList.addEventListener("change",e=>{
  if(e.target.matches('select, input[type="date"], input[type="month"]'))finishEdit(e.target);
});
const discardRoom=document.querySelector("#discardRoom");
function discardEdit(){
  if(!pendingEdit||discardRoom.disabled)return;
  restoreField(pendingEdit.input);
  pendingEdit=null;
  roomConfirm.close();
}
discardRoom.onclick=discardEdit;
roomConfirm.oncancel=e=>{e.preventDefault();discardEdit()};
saveRoom.onclick=async()=>{
  if(!pendingEdit||saveRoom.disabled)return;
  const {room,patch}=pendingEdit;
  discardRoom.disabled=saveRoom.disabled=true;
  saveRoom.textContent="กำลังบันทึก…";
  try{
    let q=supabaseClient.from("rooms").update(patch).eq("id",room.id);
    const guard=new Set(Object.keys(patch));
    if(Object.keys(patch).some(k=>k.startsWith("contract_"))){
      guard.add("usage_type");guard.add("contract_start_date");guard.add("contract_end_date");
    }
    if(guard.has("rent_start_date"))guard.add("usage_type");
    for(const k of guard)q=room[k]==null?q.is(k,null):q.eq(k,room[k]);
    const {data,error}=await q.select("id,room_leases(*)").maybeSingle();
    if(error)throw error;
    if(!data)throw Error("ข้อมูลห้องอาจเปลี่ยนไปแล้ว กรุณาโหลดหน้าใหม่");
    Object.assign(room,patch);
    room.room_leases=data.room_leases.sort((a,b)=>a.starts.localeCompare(b.starts));
    // Embedded rows returned by UPDATE may predate the AFTER trigger.
    const latest=room.room_leases.at(-1);
    if(latest && isRentalRoom(room) && guard.has("contract_start_date")){
      latest.starts=room.contract_start_date;
      latest.ends=room.contract_end_date;
    }
    if("contract_start_date" in patch && isRentalRoom(room)){
      // Read after the update commits so the rescheduled fees are visible.
      const refreshed=await supabaseClient.from("rooms")
        .select("room_leases(*),lease_fees(*)").eq("id",room.id).single();
      if(refreshed.error){
        location.reload();
        return;
      }
      room.room_leases=refreshed.data.room_leases.sort((a,b)=>a.starts.localeCompare(b.starts));
      room.lease_fees=refreshed.data.lease_fees;
    }
    room.owner_name=state.owners.find(o=>o.id===room.owner_id)?.name??"-";
    roomConfirm.close();
    pendingEdit=null;
    document.dispatchEvent(new Event("room-saved"));
    renderAll();
    document.dispatchEvent(new Event("portfolio-loaded"));
  }catch(error){
    roomError.textContent="บันทึกไม่สำเร็จ "+error.message;
  }finally{
    discardRoom.disabled=saveRoom.disabled=false;
    saveRoom.textContent="ยืนยันบันทึก";
  }
};

