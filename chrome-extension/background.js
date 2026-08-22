const APP_ORIGINS=new Set(["http://127.0.0.1:4173","http://localhost:4173"]);
const pendingKey=tabId=>`autofill:${tabId}`;

chrome.runtime.onMessage.addListener((message,sender,sendResponse)=>{
  if(message?.type==="JAC_PING"){sendResponse({ok:true,version:chrome.runtime.getManifest().version});return}
  if(message?.type!=="JAC_START_AUTOFILL")return;
  const sourceOrigin=sender.tab?.url?new URL(sender.tab.url).origin:"";
  if(!APP_ORIGINS.has(sourceOrigin)){sendResponse({ok:false,error:"UNTRUSTED_SOURCE"});return}
  void startAutofill(message.payload,sender.tab?.id).then(sendResponse);
  return true;
});

async function startAutofill(payload,sourceTabId){
  try{
    const target=new URL(payload?.target_url);
    if(!["http:","https:"].includes(target.protocol))throw new Error("INVALID_TARGET_URL");
    const existing=(await chrome.tabs.query({url:`${target.origin}/*`})).find(tab=>tab.url===target.href);
    const tab=existing??await chrome.tabs.create({url:target.href,active:true});
    if(existing)await chrome.tabs.update(existing.id,{active:true,url:target.href});
    await chrome.storage.session.set({[pendingKey(tab.id)]:{payload,sourceTabId,createdAt:Date.now()}});
    if(tab.status==="complete")setTimeout(()=>void deliver(tab.id),350);
    return{ok:true,tabId:tab.id};
  }catch(error){return{ok:false,error:error instanceof Error?error.message:"START_FAILED"}}
}

chrome.tabs.onUpdated.addListener((tabId,changeInfo)=>{if(changeInfo.status==="complete")void deliver(tabId)});
chrome.tabs.onRemoved.addListener(tabId=>void chrome.storage.session.remove(pendingKey(tabId)));

async function deliver(tabId){
  const key=pendingKey(tabId),stored=await chrome.storage.session.get(key),task=stored[key];
  if(!task)return;
  try{
    const result=await chrome.tabs.sendMessage(tabId,{type:"JAC_APPLY_AUTOFILL",payload:task.payload});
    await chrome.storage.session.remove(key);
    if(task.sourceTabId)await chrome.tabs.sendMessage(task.sourceTabId,{type:"JAC_AUTOFILL_RESULT",result}).catch(()=>undefined);
  }catch(error){
    if(Date.now()-task.createdAt>30000)await chrome.storage.session.remove(key);
  }
}
