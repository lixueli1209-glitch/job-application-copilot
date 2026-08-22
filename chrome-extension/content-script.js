const APP_ORIGINS=new Set(["http://127.0.0.1:4173","http://localhost:4173"]);
const aliases={
  full_name:["姓名","名字","name","full name","legal name","candidate name"],
  phone:["手机","电话","手机号","phone","mobile","telephone"],
  email:["邮箱","电子邮件","email","e-mail"],
  gender:["性别","gender","sex"],
  date_of_birth:["出生日期","生日","date of birth","birth date","birthday","dob"],
  location:["所在地","居住地","当前城市","location","city","address"],
  highest_degree:["最高学历","学历","degree","education level","highest education"],
  current_company:["最近公司","当前公司","雇主","company","employer","organization"],
  current_salary:["当前薪资","目前薪资","current salary","present salary"],
  expected_salary:["期望薪资","薪资期望","expected salary","salary expectation","desired salary"],
  expected_locations:["期望城市","意向城市","preferred location","desired location"],
  self_description:["自我描述","个人总结","自我评价","summary","about you","profile","introduction"],
  work_company:["公司名称","公司","company name","employer"],
  work_title:["职位名称","职位","岗位","job title","position","role"],
  work_start_date:["开始时间","入职时间","start date","from"],
  work_end_date:["结束时间","离职时间","end date","to"],
  work_responsibilities:["工作职责","职责描述","工作描述","responsibilities","job description","duties"],
  project_name:["项目名称","项目名","project name","project title"],
  project_role:["项目职责","项目角色","project role","role in project"],
  project_description:["项目描述","项目中职责","project description","project responsibilities"],
  education_school:["学校名称","学校","院校","school","university","institution"],
  education_degree:["专业名称","学历","专业","degree","major","field of study"]
};

if(APP_ORIGINS.has(location.origin)){
  chrome.runtime.sendMessage({type:"JAC_PING"},response=>{if(response?.ok)window.postMessage({type:"JAC_EXTENSION_READY",version:response.version},location.origin)});
  window.addEventListener("message",event=>{
    if(event.source!==window||event.origin!==location.origin||event.data?.type!=="JAC_AUTOFILL_REQUEST")return;
    chrome.runtime.sendMessage({type:"JAC_START_AUTOFILL",payload:event.data.payload},response=>window.postMessage({type:"JAC_AUTOFILL_ACK",...response},location.origin));
  });
  chrome.runtime.onMessage.addListener(message=>{if(message?.type==="JAC_AUTOFILL_RESULT")window.postMessage({type:"JAC_AUTOFILL_RESULT",result:message.result},location.origin)});
}

chrome.runtime.onMessage.addListener((message,_sender,sendResponse)=>{
  if(message?.type!=="JAC_APPLY_AUTOFILL")return;
  sendResponse(fillPage(message.payload));
});

function normalize(value){return String(value??"").toLowerCase().replace(/[\s_\-:：*（）()]/g,"")}
function describe(element){
  const labels=[];
  if(element.labels)for(const label of element.labels)labels.push(label.innerText);
  const parentLabel=element.closest("label");if(parentLabel)labels.push(parentLabel.innerText);
  for(const attribute of ["aria-label","placeholder","name","id","autocomplete","data-testid"])labels.push(element.getAttribute(attribute));
  const id=element.id;if(id){const label=document.querySelector(`label[for="${CSS.escape(id)}"]`);if(label)labels.push(label.innerText)}
  const nearby=element.parentElement?.previousElementSibling;if(nearby)labels.push(nearby.textContent);
  return normalize(labels.filter(Boolean).join(" "));
}
function score(element,semantic){
  const description=describe(element),terms=aliases[semantic]??[semantic];let result=0;
  for(const term of terms){const candidate=normalize(term);if(description===candidate)result=Math.max(result,100);else if(description.includes(candidate))result=Math.max(result,70+Math.min(candidate.length,20))}
  const autocomplete=element.getAttribute("autocomplete")??"";
  if(semantic==="full_name"&&autocomplete==="name")result+=30;if(semantic==="email"&&autocomplete==="email")result+=30;if(semantic==="phone"&&autocomplete==="tel")result+=30;
  return result;
}
function setValue(element,value){
  if(element instanceof HTMLSelectElement){const desired=normalize(value);const option=[...element.options].find(item=>normalize(item.value)===desired||normalize(item.text).includes(desired)||desired.includes(normalize(item.text)));if(!option)return false;element.value=option.value}
  else if(element instanceof HTMLInputElement||element instanceof HTMLTextAreaElement){const prototype=element instanceof HTMLInputElement?HTMLInputElement.prototype:HTMLTextAreaElement.prototype;Object.getOwnPropertyDescriptor(prototype,"value")?.set?.call(element,String(value))}
  else if(element.isContentEditable)element.textContent=String(value);else return false;
  element.dispatchEvent(new Event("input",{bubbles:true}));element.dispatchEvent(new Event("change",{bubbles:true}));element.dispatchEvent(new Event("blur",{bubbles:true}));element.dataset.jacFilled="true";element.style.outline="2px solid #8ea17f";element.style.outlineOffset="2px";return true;
}
function fillPage(payload){
  const candidates=[...document.querySelectorAll("input:not([type=hidden]):not([type=password]):not([type=file]):not([type=submit]),textarea,select,[contenteditable=true]")].filter(element=>!element.disabled&&!element.readOnly&&element.getClientRects().length);
  const used=new Set(),filled=[],unmatched=[],needsReview=[];
  for(const field of payload.fields??[]){
    const ranked=candidates.filter(element=>!used.has(element)).map(element=>({element,score:score(element,field.semantic_type)})).sort((a,b)=>b.score-a.score);
    const best=ranked[0];if(!best||best.score<65){unmatched.push(field.label);continue}
    if(setValue(best.element,field.value)){used.add(best.element);filled.push(field.label);if(field.sensitive)needsReview.push(field.label)}else unmatched.push(field.label);
  }
  showReport({filled,unmatched,needsReview});
  return{ok:true,url:location.href,filled,unmatched,needs_review:needsReview};
}
function showReport(result){
  document.getElementById("jac-autofill-report")?.remove();const panel=document.createElement("aside");panel.id="jac-autofill-report";panel.innerHTML=`<button aria-label="关闭">×</button><strong>职申助手填写完成</strong><p>已填写 ${result.filled.length} 项 · 未匹配 ${result.unmatched.length} 项</p>${result.needsReview.length?`<div>请确认敏感字段：${result.needsReview.join("、")}</div>`:""}${result.unmatched.length?`<small>未匹配：${result.unmatched.join("、")}</small>`:""}<em>请检查内容后，由你本人提交申请。</em>`;
  Object.assign(panel.style,{position:"fixed",right:"20px",bottom:"20px",zIndex:"2147483647",width:"310px",padding:"18px",border:"1px solid #c9c5b9",borderRadius:"14px",background:"#fbfaf6",color:"#292d28",boxShadow:"0 12px 40px #0003",font:"13px/1.5 system-ui,sans-serif"});
  const close=panel.querySelector("button");Object.assign(close.style,{position:"absolute",right:"10px",top:"7px",border:"0",background:"transparent",fontSize:"20px"});close.onclick=()=>panel.remove();panel.querySelectorAll("p,div,small,em").forEach(node=>Object.assign(node.style,{display:"block",marginTop:"8px"}));document.documentElement.append(panel);
}
