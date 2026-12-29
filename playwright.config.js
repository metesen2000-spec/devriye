import {defineConfig} from "@playwright/test";
export default defineConfig({
  testDir:"./tests/e2e",
  fullyParallel:false,
  forbidOnly:!!process.env.CI,
  retries:process.env.CI?1:0,
  workers:process.env.CI?1:undefined,
  reporter:[["list"],["html",{outputFolder:"playwright-report",open:"never"}]],
  outputDir:"test-results",
  use:{
    baseURL:"http://127.0.0.1:4173",
    viewport:{width:390,height:844},
    deviceScaleFactor:1,
    screenshot:"only-on-failure",
    trace:"retain-on-failure"
  },
  projects:[{name:"chromium",use:{browserName:"chromium"}}],
  webServer:{
    command:"python3 -m http.server 4173 --bind 127.0.0.1",
    url:"http://127.0.0.1:4173",
    reuseExistingServer:!process.env.CI,
    timeout:30000
  }
});
