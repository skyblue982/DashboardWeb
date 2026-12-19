// Keep native calendar values in ISO format. The editable label is independent of browser locale.
function setupDateFields(container) {
  for (const picker of container.querySelectorAll('input[type="date"],input[type="month"]')) {
    if (picker.syncDisplay) continue;
    const monthly=picker.type==="month";
    const wrap=document.createElement("span");
    wrap.className="date-field";
    const text=document.createElement("input");
    text.type="text";
    text.placeholder=monthly?"ดด/ปปปป":"วว/ดด/ปปปป";
    text.autocomplete="off";
    const autoSlash=picker.matches('#leaseDialog input:is([name=start],[name=end])');
    if(autoSlash)text.inputMode="numeric";
    text.disabled=picker.disabled;
    text.required=picker.required;
    const label=picker.getAttribute("aria-label")||picker.closest("label")?.textContent.trim()||"วันที่";
    text.setAttribute("aria-label",label);
    picker.setAttribute("aria-label","เปิดปฏิทิน "+label);
    picker.before(wrap);
    wrap.append(text,picker);
    picker.syncDisplay=()=>{
      text.value=picker.value.split("-").reverse().join("/");
      text.setCustomValidity("");
    };
    picker.syncDisplay();
    picker.addEventListener("input",picker.syncDisplay);
    picker.addEventListener("change",picker.syncDisplay);
    picker.addEventListener("click",()=>{
      try {picker.showPicker?.()} catch { /* Native indicator remains available. */ }
    });
    function parse(){
      const raw=text.value.trim();
      if(!raw)return "";
      const match=raw.match(/^(\d{1,2})\/(\d{4})$/);
      if(monthly)return match && +match[1]>=1 && +match[1]<=12 && +match[2]>0
        ? match[2]+"-"+match[1].padStart(2,"0") : null;
      return /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(raw)?parseDateInput(raw):null;
    }
    function commit(){
      const value=parse();
      if(value===null){
        text.setCustomValidity("กรุณาระบุ"+(monthly?"เดือน/ปี":"วัน/เดือน/ปี")+" ให้ถูกต้อง");
        text.reportValidity();
        return;
      }
      const changed=value!==picker.value;
      picker.value=value;
      picker.syncDisplay();
      if(changed)picker.dispatchEvent(new Event("change",{bubbles:true}));
    }
    text.addEventListener("input",event=>{
      text.setCustomValidity("");
      if(autoSlash){
        if(event.isComposing||event.inputType?.startsWith("delete"))return;
        const raw=text.value;
        if(event.data==="/"&&raw.endsWith("//")){
          text.value=raw.slice(0,-1);
          return;
        }
        if(text.selectionStart!==raw.length||!/^\d{2}(?:\/?\d{1,2}(?:\/?\d{1,4})?)?$/.test(raw))return;
        const digits=raw.replaceAll("/","");
        text.value=digits.slice(0,2)+"/"+digits.slice(2,4)+(digits.length>=4?"/"+digits.slice(4):"");
        return;
      }
      if (/^\d+$/.test(text.value) && text.value.length===(monthly?6:8)) {
        const digits=text.value;
        text.value=digits.slice(0,2)+"/"+(monthly?"":digits.slice(2,4)+"/")+digits.slice(-4);
      }
    });
    text.addEventListener("blur",commit);
    text.addEventListener("keydown",event=>{
      if(event.key==="Escape"){picker.syncDisplay();text.blur()}
      if(event.key==="Enter"){event.preventDefault();commit()}
    });
  }
}
const newRoomForm=document.querySelector("#roomForm");
setupDateFields(newRoomForm);
newRoomForm.addEventListener("reset",()=>queueMicrotask(()=>{
  newRoomForm.querySelectorAll(".date-field input:not([type=text])").forEach(picker=>picker.syncDisplay());
}));
