import {createServer,type IncomingMessage,type ServerResponse} from "node:http";
import type {ApiRouter} from "./router.js";

async function bodyOf(request:IncomingMessage):Promise<Buffer>{const chunks:Buffer[]=[];for await(const chunk of request)chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));return Buffer.concat(chunks);}

export function createApiHttpServer(router:ApiRouter){
  return createServer(async(request:IncomingMessage,response:ServerResponse)=>{
    try{
      const headers=new Headers(); for(const [name,value] of Object.entries(request.headers)){if(Array.isArray(value))for(const item of value)headers.append(name,item);else if(value!==undefined)headers.set(name,value);}
      const method=request.method??"GET"; const body=method==="GET"||method==="HEAD"?undefined:await bodyOf(request);
      const init:RequestInit={method,headers}; if(body!==undefined&&body.length>0)init.body=body.toString("utf8");
      const result=await router.handle(new Request(`http://${request.headers.host??"localhost"}${request.url??"/"}`,init));
      response.statusCode=result.status; result.headers.forEach((value,name)=>response.setHeader(name,value)); response.end(Buffer.from(await result.arrayBuffer()));
    }catch{response.statusCode=500;response.setHeader("content-type","application/json");response.end(JSON.stringify({error:{code:"HTTP_ADAPTER_ERROR",message:"Request could not be processed",details:{},retryable:true}}));}
  });
}
