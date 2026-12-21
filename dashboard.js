const el = selector => document.querySelector(selector);
const tabs = [...document.querySelectorAll(".mast nav a")];
const period = el("#period");
const labels = ["ทั้งหมด","ปล่อยเช่า","ห้องว่าง","อยู่เอง","รอยืนยัน"];
const months = "ม.ค. ก.พ. มี.ค. เม.ย. พ.ค. มิ.ย. ก.ค. ส.ค. ก.ย. ต.ค. พ.ย. ธ.ค.".split(" ");
const icons = [
 "M2 44h60M7 44V21l15-6v29m0-29V7l19-6v43m0-30 15 7v23M13 25h3m-3 7h3m13-20h5m-5 8h5m-5 8h5m-5 16V36h5v8m13-19h3m-3 7h3",
 "M33 24a14 14 0 1 1 8 7l-6 6h-6v6h-6v6H10V37z M47 13a3 3 0 1 0 .1 0",
 "M14 45h37M19 45V7l25-5v48l-25-5M37 26h1",
 "M6 26 32 3l26 23M14 20v27h36V20M25 28h14v13H25zM32 28v13m-7-7h14M42 12V5h7v13",
 "M32 3a22 22 0 1 1-.1 0M26 20a6 6 0 1 1 9 5l-3 3v2m0 7h.1"
];
let rows = [], category = 0;

const money = value => value.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});

async function loadTransactions() {
  const data = [];
  for (;;) {
    const {data: batch, error} = await supabaseClient.from("transactions")
      .select("id, room_id, tx_date, flow_type, item_name, amount, details, created_at")
      .order("tx_date",{ascending:false}).order("id").range(data.length,data.length+499);
    if (error) throw error;
    data.push(...batch);
    if (batch.length < 500) return {data};
  }
}

function navigate() {
  const hash = tabs.some(a => a.hash === location.hash) ? location.hash : "#overview";
  tabs.forEach(a => a.classList.toggle("selected",a.hash === hash));
  const workspace = ["#manage","#transactions"].includes(hash);
  el("#transactions").classList.toggle("active",workspace);
  el("#heading").hidden = workspace || hash === "#payments";
  el("#payments").hidden = hash !== "#payments";
  el("#overview").hidden = hash !== "#overview";
  el("#rooms").hidden = hash !== "#rooms";
  el("h1").textContent = hash === "#rooms" ? "ผลตอบแทนรายห้อง" : "ภาพรวมการลงทุน";
  document.body.classList.toggle("returns",hash === "#rooms");
  if (workspace) setEntryTab(hash === "#manage" ? "room-management" : "capital");
  period.open = false;
  window.scrollTo(0,0);
}

function drawDashboard() {
  el("#notice").hidden = true;
  if (!state.rooms.length) { el("#notice").textContent="ไม่พบข้อมูลห้องพัก"; el("#notice").hidden=false; }
  ownerFilter.options[0].textContent = "เจ้าของทั้งหมด";
  const full = state.viewMode === "fullYear";
  const range = full ? "Full Year" : months[+state.monthFrom-1]+" – "+months[+state.monthTo-1];
  el("#period summary").textContent = state.year === ALL_YEARS ? "ทุกปี" : range+" "+state.year;
  const summary = getSummary();
  el("#profit").textContent = "฿"+formatCurrency(summary.profit);
  el("#yieldRate").textContent = "ROI "+summary.roi.toFixed(2)+"%";
  el("#figures").innerHTML = [["ค่าเช่ารวม",summary.rent],["ค่าใช้จ่าย",summary.expense],["เงินลงทุน",summary.capital]]
    .map(([name,value])=>`<div>${name}<strong>฿${formatCurrency(value)}</strong></div>`).join("");
  el("#figures").lastElementChild.title = "เงินลงทุนเฉพาะห้องสำหรับเช่า";
  const end = state.year === ALL_YEARS ? getLatestSavedRentMonth() : state.year+"-"+(full?"12":state.monthTo);
  const paid = new Set(getRentTransactions().filter(t=>monthKeyFromDate(t.tx_date)===end && +t.amount>0).map(t=>t.room_id));
  const latest = new Map();
  for (const tx of getFilteredTransactions()) {
    if (tx.flow_type !== "income" || tx.item_name !== RENT_ITEM_NAME) continue;
    const month = monthKeyFromDate(tx.tx_date);
    const previous = latest.get(tx.room_id);
    if (!previous || previous.month < month) {
      latest.set(tx.room_id, {month, amount:Number(tx.amount)});
    } else if (previous.month === month) {
      previous.amount += Number(tx.amount);
    }
  }
  rows = getRoomMetrics().map(r=>{
    const room=state.rooms.find(t=>t.id===r.roomId);
    const historical=room.room_leases.filter(l=>l.starts.slice(0,7)<=end).at(-1);
    if(historical){
      r.contractStartDate=historical.starts;
      r.contractEndDate=historical.ends;
    }
    const status=end?leaseStatus(room,new Date(Date.UTC(+end.slice(0,4),+end.slice(5),0)).toISOString().slice(0,10)):"";
    const last=latest.get(r.roomId);
    return {...r,latestRent:last?.amount,latestMonth:last?.month,status:paid.has(r.roomId)||status==="active" ? 1 : status==="vacant"||r.tenantName==="ว่าง" ? 2 : 4};
  }).concat(getOwnerUseMetrics().map(r=>({...r,status:3})));
  const totals = labels.map((_,i)=>rows.filter(r=>!i||r.status===i).length);
  const visible = totals[4] ? labels : labels.slice(0,4);
  if (!visible[category]) category=0;
  el("#counts").innerHTML = visible.map((name,i)=>`<div><svg aria-hidden="true" viewBox="0 0 64 52"><path d="${icons[i]}"/></svg>${i?name:"ห้องทั้งหมด"}<strong>${totals[i]} ห้อง</strong></div>`).join("");
  el("#counts").title = "สถานะเดือน "+end+" ตามสัญญาหรือยอดค่าเช่า หากยืนยันไม่ได้จะแสดงรอยืนยัน";
  el("#statuses").innerHTML = visible.map((name,i)=>`<button data-index="${i}">${name}  ${totals[i]}</button>`).join("");
  drawTable();
  if (!el("#monthlyReport").hidden) drawMonthlyReport();
}

el("#overviewSwitch").onclick = event => {
  const button = event.target.closest("button");
  if (!button) return;
  const monthly = button.hasAttribute("aria-controls");
  for (const option of button.parentElement.children) {
    option.setAttribute("aria-pressed", String(option === button));
  }
  for (const panel of el("#overview").children) {
    panel.hidden = monthly !== (panel.id === "monthlyReport");
  }
  if (monthly) drawMonthlyReport();
};

function drawMonthlyReport() {
  const allYears = state.year === ALL_YEARS;
  const full = allYears || state.viewMode === "fullYear";
  const first = full ? 1 : Number(state.monthFrom);
  const last = full ? 12 : Number(state.monthTo);
  const columns = [];
  let quarterStart = first;
  for (let m = first; m <= last; m++) {
    columns.push({label:months[m-1], start:m, end:m, kind:"month"});
    if (m % 3 === 0 || m === last) {
      columns.push({label:"Q"+Math.ceil(m/3), start:quarterStart, end:m, kind:"quarter"});
      quarterStart = m + 1;
    }
  }
  columns.push({label:"รวม", start:first, end:last, kind:"sum"});

  // Accumulate in satang so each subtotal reconciles with its displayed cells.
  const rooms = rows.filter(r => r.status !== 3).sort((a,b) =>
    (a.owner || "").localeCompare(b.owner || "", "th") ||
    a.roomCode.localeCompare(b.roomCode, "th", {numeric:true}));
  const amounts = new Map(rooms.map(r => [r.roomId, Array(12).fill(0)]));
  for (const tx of getFilteredTransactions()) {
    const values = amounts.get(tx.room_id);
    if (!values || !["income","expense"].includes(tx.flow_type)) continue;
    const month = Number(monthKeyFromDate(tx.tx_date).slice(5,7));
    values[month-1] += Math.round(Number(tx.amount)*100) * (tx.flow_type === "income" ? 1 : -1);
  }
  const owners = new Map();
  for (const room of rooms) {
    const owner = room.owner || "ไม่ระบุเจ้าของ";
    if (!owners.has(owner)) owners.set(owner, []);
    owners.get(owner).push(room);
  }
  const decimals = new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
  const format = n => n % 100 ? decimals.format(n/100) : (n/100).toLocaleString("en-US");
  // Use the same eligible months and capital basis as the overview.
  const {startMonth, endMonth} = getVisibleMonthRange();
  const sources = new Map(state.rooms.map(room => [room.id,room]));
  const bases = new Map(rooms.map(room => {
    const start = getEffectiveRentStartMonth(sources.get(room.roomId));
    const eligible = Array(12).fill(0);
    if (start) {
      const from = start > startMonth ? start : startMonth;
      const count = countMonthsInclusive(from,endMonth);
      for (let i=0; i<count; i++) eligible[(Number(from.slice(5,7))-1+i)%12]++;
    }
    return [room.roomId, columns.map(({start,end}) => {
      const count = eligible.slice(start-1,end).reduce((sum,n)=>sum+n,0);
      return calculateAverageCapitalRoi(0,room.capital,count).averageCapital;
    })];
  }));
  function line(label, values, type, group) {
    const cells = columns.map(({start,end,kind},index) => {
      const total = values.slice(start-1,end).reduce((sum,n)=>sum+n,0);
      const capital = group.reduce((sum,r)=>sum+bases.get(r.roomId)[index],0);
      const roi = capital > 0 ? ((total/100)/capital*100).toFixed(2)+"%" : "—";
      return `<td class="${kind}${total<0?" loss":""}">${format(total)}<small>${roi}</small></td>`;
    }).join("");
    return `<tr class="${type}"><th scope="row">${escapeHtml(label)}</th>${cells}</tr>`;
  }
  const grand = Array(12).fill(0);
  let body = "";
  for (const [owner, group] of owners) {
    const subtotal = Array(12).fill(0);
    for (const room of group) {
      const values = amounts.get(room.roomId);
      values.forEach((n,i) => { subtotal[i] += n; grand[i] += n; });
      body += line(room.roomCode,values,"unit",[room]);
    }
    body += line("รวม "+owner,subtotal,"subtotal",group);
  }
  el(".monthly-caption strong").textContent = state.viewMode === "fullYear"
    ? "กำไรสุทธิ (บาท) · ROI จากทุนรวม" : "กำไรสุทธิ (บาท) · ROI เทียบต่อปีจากทุนเฉลี่ย";
  el(".monthly-caption span").textContent = rooms.length+" ห้อง · "+(allYears
    ? "รวมเดือนเดียวกันทุกปี" : "รวมเฉพาะเดือนที่เลือก");
  const header = columns.map(c=>`<th scope="col" class="${c.kind}">${c.label}</th>`).join("");
  el("#monthlyReport table").innerHTML =
    `<thead><tr><th scope="col">ห้อง</th>${header}</tr></thead>
     <tbody>${body || `<tr><td colspan="${columns.length+1}">ไม่พบห้องสำหรับเช่า</td></tr>`}</tbody>
     <tfoot>${rooms.length ? line("รวมทั้งหมด",grand,"grand",rooms) : ""}</tfoot>`;
}

let reportRows = [];
function drawTable() {
  reportRows = [];
  const {key,direction} = state.roomTableSort;
  const columns = {roomCode:"ห้อง",owner:"เจ้าของ",contractStartDate:"เริ่ม – สิ้นสุดสัญญา",capital:"เงินลงทุน",rent:"ค่าเช่ารวม",latestRent:"ค่าเช่าล่าสุด",expense:"ค่าใช้จ่าย",profit:"กำไรสุทธิ",roi:"ROI"};
  el(".sheet thead").innerHTML = "<tr>"+Object.entries(columns).map(([id,name])=>
    `<th aria-sort="${key===id?(direction==="asc"?"ascending":"descending"):"none"}"><button data-room-sort="${id}">${name} <span>⇅</span></button></th>`).join("")+"</tr>";
  [...el("#statuses").children].forEach((b,i)=>b.setAttribute("aria-pressed",category===i));
  const q = el("#lookup").value.trim().toLowerCase();
  const list = rows.filter(r=>(!category||r.status===category)&&r.roomCode.toLowerCase().includes(q));
  list.sort((a,b)=>{
    if(a[key]==null || b[key]==null) return Number(a[key]==null)-Number(b[key]==null);
    return (direction==="asc"?1:-1)*(typeof a[key]==="string"?a[key].localeCompare(b[key],"th",{numeric:true}):a[key]-b[key]);
  });
  const amountFields = ["capital","rent","latestRent","expense","profit"];
  const cells = (r,average=false) => [...amountFields,"roi"].map(id=>{
    if (average && id==="roi") return "<td></td>";
    const amount = r[id]==null ? "—" : id==="roi" ? r[id].toFixed(2)+"%" : money(r[id]);
    const month = id==="latestRent" && r.latestMonth
      ? `<small>${months[+r.latestMonth.slice(5)-1]} ${r.latestMonth.slice(0,4)}</small>` : "";
    return `<td class="${r[id]<0?"loss":""}">${amount}${month}</td>`;
  }).join("");
  const roomRow = r => {
    reportRows.push(r);
    const contract = r.contractStartDate || r.contractEndDate
      ? [r.contractStartDate,r.contractEndDate].map(d=>d ? d.split("-").reverse().join("/") : "—").join(" – ")
      : "—";
    return `<tr class="room-line"><td>${escapeHtml(r.roomCode)}</td><td>${escapeHtml(r.owner)}</td><td>${escapeHtml(contract)}</td>${cells(r)}</tr>`;
  };
  function summaryRow(group, title, average=false) {
    const result = {};
    for (const field of [...amountFields,"averageCapital"]) {
      const values = group.map(r=>r[field]).filter(Number.isFinite);
      result[field] = values.length ? values.reduce((a,b)=>a+b,0)/(average ? values.length : 1) : null;
    }
    if (!average) result.roi = result.averageCapital ? result.profit/result.averageCapital*100 : null;
    reportRows.push({...result,roomCode:title+" · "+group.length+" ห้อง",kind:average?"average":title==="รวมทั้งหมด"?"total":"subtotal"});
    return `<tr class="${average?"average":"subtotal"}"><td colspan="3">${title} · ${group.length} ห้อง</td>${cells(result,average)}</tr>`;
  }
  let body = "";
  for (const status of [1,2,4,3]) {
    const group = list.filter(r=>r.status===status);
    if (!group.length) continue;
    body += group.map(roomRow).join("");
    body += summaryRow(group,"รวม"+labels[status]);
    if (status===1) body += summaryRow(group,"เฉลี่ยต่อห้องปล่อยเช่า",true);
  }
  el(".sheet tbody").innerHTML = body || '<tr><td colspan="9">ไม่พบห้องที่ตรงกับเงื่อนไข</td></tr>';
  el(".sheet tfoot").innerHTML = list.length ? summaryRow(list,"รวมทั้งหมด") : "";
  el("#download").disabled = !list.length;
  el(".sheet tfoot").title="รวมทุกห้องที่กรองไว้ ส่วน ROI คำนวณเฉพาะห้องสำหรับเช่า";
  const own = list.filter(r=>r.status===3);
  const note = el("#capitalNote");
  note.hidden = !own.length;
  note.textContent = "ยอดเงินลงทุนในตารางรวมห้องอยู่เอง "+money(own.reduce((sum,r)=>sum+r.capital,0))+" บาท • ภาพรวมการลงทุนและ ROI คิดเฉพาะห้องสำหรับเช่า";
}

el("#lookup").oninput=drawTable;
el("#statuses").onclick=e=>{
  if(!e.target.matches("button")) return;
  category=+e.target.dataset.index;
  drawTable();
};
document.addEventListener("click",e=>{
  if(!period.contains(e.target)||e.target.matches(".done")) period.open=false;
});
document.addEventListener("keydown",e=>{if(e.key==="Escape") period.open=false});
window.addEventListener("hashchange",navigate);
el("#entryTabs").addEventListener("click",e=>{
  const tab=e.target.closest("[data-entry-tab]");
  if (!tab) return;
  const hash=tab.dataset.entryTab==="room-management"?"#manage":"#transactions";
  history.replaceState(null,"",hash);
  tabs.forEach(a=>a.classList.toggle("selected",a.hash===hash));
});
init();
navigate();

