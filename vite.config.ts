import {defineConfig} from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({root:"web",plugins:[react()],build:{outDir:"../web-dist",emptyOutDir:true},server:{port:4173,proxy:{"/api":"http://localhost:3000"}},test:{root:".",include:["src/**/*.test.ts"],fileParallelism:false,testTimeout:15000}});
