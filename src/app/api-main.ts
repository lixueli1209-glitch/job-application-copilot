import {randomUUID} from "node:crypto";
import type {UUID} from "../domain/types.js";
import {PgDatabase} from "../db/client.js";
import type {Clock,IdGenerator} from "../runtime/ports.js";
import {createApiHttpServer} from "../api/http-server.js";
import {ApiRouter} from "../api/router.js";
import {WorkspaceService} from "../api/workspace-service.js";
import {readApiConfig} from "./config.js";

const config=readApiConfig(process.env);
const ids:IdGenerator={uuid:()=>randomUUID() as UUID}; const clock:Clock={now:()=>new Date().toISOString()};
const database=new PgDatabase({connectionString:config.database_url,max:config.database_pool_max});
const service=new WorkspaceService(database,ids,clock);
const server=createApiHttpServer(new ApiRouter(service,config.auth_token,config.user_id as UUID));

await new Promise<void>((resolve,reject)=>{server.once("error",reject);server.listen(config.port,resolve);});
console.log(`API listening on port ${config.port}`);
const stop=async()=>{server.close();await database.close();};
process.once("SIGINT",()=>void stop()); process.once("SIGTERM",()=>void stop());
