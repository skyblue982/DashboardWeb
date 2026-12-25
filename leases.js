const leaseDate=d=>d.split("-").reverse().join("/");
const leaseToday=()=>new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Bangkok"});
function shiftLeaseDate(date,days){
  const d=new Date(date);
  d.setUTCDate(d.getUTCDate()+days);
  return d.toISOString().slice(0,10);
}
function leaseStatus(room,date){
  const list=room.room_leases;
  const active=list.find(l=>l.starts<=date&&date<=l.ends);
  if(active)return "active";
  if(!list.length)return "";
  return list.at(-1).ends<date&&!list.at(-1).vacant_after?"pending":"vacant";
}
function leaseForMonth(room,month){
  return room.room_leases.find(l=>{
    const last=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate();
    const due=month+"-"+String(Math.min(+l.starts.slice(8),last)).padStart(2,"0");
    return due>=l.starts&&due<=l.ends;
  });
}
function leaseButton(room){
  const status=leaseStatus(room,leaseToday());
  const label=status==="pending"?"รอยืนยัน":status==="vacant"?"ห้องว่าง":"สัญญา";
  return `<button type="button" class="lease-link ${status}" data-lease="${room.id}" title="จัดการสัญญา">${label} ›</button>`;
}
const leaseDialog=document.createElement("dialog");
leaseDialog.id="leaseDialog";
leaseDialog.setAttribute("aria-labelledby","leaseTitle");
document.body.append(leaseDialog);
roomDeleteList.addEventListener("click",e=>{
  const btn=e.target.closest("[data-lease]");
  if(btn)manageLease(state.rooms.find(r=>r.id===btn.dataset.lease));
});
function manageLease(room){
  const leases=room.room_leases,prev=leases.at(-1);
  const next=prev?shiftLeaseDate(prev.ends,1):room.contract_start_date||leaseToday();
  const rent=prev?.rent||getRentTransactions(false).filter(t=>t.room_id===room.id&&Number(t.amount)>0).sort((a,b)=>b.tx_date.localeCompare(a.tx_date))[0]?.amount||"";
  const esc=escapeHtml;
  leaseDialog.innerHTML=`<form>
    <h2 id="leaseTitle">สัญญาเช่า · ${esc(room.room_code)}</h2>
    <div class="lease-history">${leases.slice().reverse().map(l=>`
      <article><b>${leaseDate(l.starts)} – ${leaseDate(l.ends)}</b>
      <span>${esc(l.tenant||"ไม่ระบุผู้เช่า")}${l.rent?" · "+money(+l.rent)+" บาท/เดือน":""}</span>
      <small>${l.source==="legacy"?"สัญญาเดิม":l.fee_mode==="none"?"ไม่มีค่าคอมฯ":l.fee_mode==="annual"?"ค่าคอมฯ ทุกปี":"ค่าคอมฯ ครั้งเดียว"}${l.vacant_after?" · แจ้งว่างหลังหมดสัญญา":""}</small></article>`).join("")||"ยังไม่มีสัญญา"}</div>
    <label>จัดการสัญญา<select name="operation">
      ${prev&&!prev.vacant_after?'<option value="renew">ต่อสัญญาผู้เช่าเดิม</option>':""}
      <option value="new">ผู้เช่าใหม่</option>
      ${prev&&!prev.vacant_after?'<option value="vacant">ห้องว่างหลังหมดสัญญา</option>':""}
    </select></label>
    <fieldset class="lease-fields">
      <label class="wide">ชื่อผู้เช่า<input name="tenant" placeholder="ระบุภายหลังได้"></label>
      <label>เริ่มสัญญา<input type="date" name="start" required value="${next}"></label>
      <label>สิ้นสุดสัญญา<input type="date" name="end" required></label>
      <label>ค่าเช่า/เดือน (บาท)<input type="number" step=".01" min=".01" name="rent" required value="${rent}"></label>
      <label>ค่ามัดจำ (บาท)<input type="number" step=".01" min="0" name="deposit"></label>
      <label class="wide">ค่าคอมฯ<select name="mode"><option value="once">จ่ายครั้งเดียว</option><option value="annual">จ่ายทุกปีในช่วงสัญญา</option><option value="none">ไม่มีค่าคอมฯ</option></select></label>
      <fieldset class="lease-fee wide">
        <label>กำหนดจ่ายครั้งแรก<input type="date" name="due" required value="${next}"></label>
        <label>ค่าคอมฯ (บาท)<input type="number" step=".01" min=".01" name="fee" required value="${rent}"></label>
      </fieldset>
    </fieldset>
    <p class="lease-hint"></p><div role="alert"></div>
    <footer><button type="button">ยกเลิก</button><button type="submit">บันทึก</button></footer>
  </form>`;
  const form=leaseDialog.querySelector("form"),f=form.elements;
  setupDateFields(form);
  const fields=form.querySelector(".lease-fields"),fees=form.querySelector(".lease-fee");
  function update(){
    const empty=f.operation.value==="vacant";
    fields.hidden=fields.disabled=empty;
    fees.hidden=fees.disabled=f.mode.value==="none";
    form.querySelector(".lease-hint").textContent=empty?"หลังสิ้นสัญญาจะไม่มีงวดใหม่จนกว่าจะเพิ่มผู้เช่า":"เก็บสัญญาเดิมไว้ · ค่าคอมฯ จะเป็นค่าใช้จ่ายเมื่อติ๊กจ่ายในหน้ารับชำระเงิน";
  }
  f.operation.onchange=()=>{
    const renew=f.operation.value==="renew";
    f.tenant.value=renew?prev.tenant||"":prev?"":room.tenant_name||"";
    f.deposit.value=renew?prev.deposit??"":prev?"":room.deposit_amount??"";
    update();
  };
  f.operation.onchange();
  f.mode.onchange=update;
  f.rent.oninput=()=>{if(!f.fee.dataset.edited)f.fee.value=f.rent.value};
  f.fee.oninput=()=>f.fee.dataset.edited="1";
  f.due.onchange=()=>f.due.dataset.edited="1";
  f.start.onchange=()=>{if(!f.due.dataset.edited){f.due.value=f.start.value;f.due.syncDisplay()}};
  form.querySelector("button").onclick=()=>leaseDialog.close();
  leaseDialog.oncancel=e=>{if(form.inert)e.preventDefault()};
  form.onsubmit=async e=>{
    e.preventDefault();
    if(form.inert)return;
    const empty=f.operation.value==="vacant",hasFee=!empty&&!fees.disabled;
    const alert=form.querySelector("[role=alert]");
    if(!empty&&((prev&&f.start.value<=prev.ends)||f.end.value<f.start.value)){
      alert.textContent="วันเริ่มต้องอยู่หลังสัญญาเดิม และวันสิ้นสุดต้องไม่ก่อนวันเริ่ม";return;
    }
    form.inert=true;
    try{
      const {error}=await supabaseClient.rpc("add_room_lease",{
        p_room:room.id,p_previous:prev?.id??null,p_action:f.operation.value,
        p_start:empty?null:f.start.value,p_end:empty?null:f.end.value,p_tenant:f.tenant.value.trim()||null,
        p_rent:Number(f.rent.value),p_deposit:f.deposit.value?Number(f.deposit.value):null,
        p_mode:f.mode.value,p_due:hasFee?f.due.value:null,p_amount:hasFee?Number(f.fee.value):null
      });
      if(error)throw error;
      leaseDialog.close();
      try{await loadDashboardData();document.dispatchEvent(new Event("room-saved"))}
      catch{window.alert("บันทึกแล้ว กรุณาโหลดหน้าใหม่เพื่อดูข้อมูล")}
    }catch(error){alert.textContent=error.message}
    finally{form.inert=false}
  };
  leaseDialog.showModal();
}
