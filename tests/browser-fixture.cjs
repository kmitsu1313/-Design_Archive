// Serve the actual site from disk in a fresh browser context, without a running server.
const fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const ROOT=path.resolve(__dirname,'..'),BASE='http://127.0.0.1:8080';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
async function setup(options={},origin=BASE){
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce',...options}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(origin+'/**',async route=>{
  const pathname=decodeURIComponent(new URL(route.request().url()).pathname),file=path.resolve(ROOT,'.'+pathname+(pathname.endsWith('/')?'index.html':''));
  try{if(!file.startsWith(ROOT+path.sep))throw Error('outside');await route.fulfill({status:200,contentType:MIME[path.extname(file)]||'application/octet-stream',body:await fs.readFile(file)});}
  catch{await route.fulfill({status:404,body:'Unavailable fixture'});}
 });
 return {browser,page,errors};
}
module.exports={setup,ROOT,BASE,MIME};
