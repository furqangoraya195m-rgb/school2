(function(){
  const $=s=>document.querySelector(s);
  window.SMS={
    $,
    esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));},
    dateToday(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");},
    toast(msg){const el=document.createElement("div");el.className="toast";el.textContent=msg;$("#toastRegion").append(el);setTimeout(()=>el.remove(),3000);},
    val(form,name){return form.elements[name]?.value?.trim()||"";},
    field(label,name,type="text",required=false,value="",extra=""){return `<div class="field"><label>${label}${required?" *":""}</label><input name="${name}" type="${type}" value="${this.esc(value)}" ${required?"required":""} ${extra}></div>`;},
    select(label,name,options,required=false,value=""){return `<div class="field"><label>${label}${required?" *":""}</label><select name="${name}" ${required?"required":""}><option value="">Select ${label}</option>${options.map(o=>`<option ${o===value?"selected":""}>${this.esc(o)}</option>`).join("")}</select></div>`;},
    table(headers,rows){return `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows||`<tr><td class="empty" colspan="${headers.length}">No records found</td></tr>`}</tbody></table></div>`;},
    actions(id){return `<div class="actions"><button class="mini btn-light" data-edit="${id}">Edit</button><button class="mini btn-danger" data-delete="${id}">Delete</button></div>`;},
    async listPage(store,headers,rowFn,searchText=""){let rows=await SchoolDB.all(store);if(searchText)rows=rows.filter(r=>JSON.stringify(r).toLowerCase().includes(searchText.toLowerCase()));return SMS.table(headers,rows.map(rowFn).join(""));},
    bindTableActions(store,render){document.querySelectorAll("[data-delete]").forEach(b=>b.onclick=async()=>{if(confirm("Delete this record?")){await SchoolDB.remove(store,b.dataset.delete);SMS.toast("Record deleted");render();}});document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>{const id=b.dataset.edit;document.querySelector(`[data-record-id="${id}"]`)?.scrollIntoView({behavior:"smooth"});SMS.toast("Select the record's Edit action in the form to update it.");});}
  };
})();