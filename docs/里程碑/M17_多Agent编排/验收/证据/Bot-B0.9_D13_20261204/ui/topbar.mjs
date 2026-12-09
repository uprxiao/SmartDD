import assert from 'node:assert/strict';import {chromium} from '/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright/index.mjs';
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
for(const [w,h,theme] of [[1440,900,'dark'],[980,720,'light']]){
 const p=await browser.newPage({viewport:{width:w,height:h}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:5179/?preview=m18&theme='+theme);const top=p.locator('.pt-top'),bar=top.locator('.pt-titlebar-workspace'), btn=n=>bar.getByRole('button',{name:n,exact:true});
 await btn('打开右侧面板').waitFor(); const unique=async n=>assert.equal(await p.getByRole('button',{name:n,exact:true}).count(),1);
 for(const n of ['最大化面板','底部终端抽屉','打开右侧面板']){await unique(n);assert(await btn(n).isVisible())}
 await p.screenshot({path:`/tmp/d13-ui/${theme}-01-closed.png`});
 await btn('最大化面板').click();await p.locator('.pt-native-workspace.pt-native-max').waitFor(); await btn('还原面板').waitFor();assert.equal(await p.locator('.pt-main').isVisible(),false);await unique('还原面板');await p.screenshot({path:`/tmp/d13-ui/${theme}-02-max.png`});
 await btn('底部终端抽屉').click();await p.getByLabel('手动终端',{exact:true}).waitFor();assert(await p.locator('.pt-main').isVisible());assert.equal(await btn('底部终端抽屉').getAttribute('aria-pressed'),'true');assert.match(await p.locator('.pt-group-drawer').innerText(),/WILL|合成预览/);
 await btn('收起右侧面板').click();await btn('打开右侧面板').waitFor();assert(await p.locator('.pt-group-drawer').isVisible());await p.screenshot({path:`/tmp/d13-ui/${theme}-03-drawer.png`});
 await p.keyboard.press('Control+Backquote');await p.locator('.pt-group-drawer').waitFor({state:'detached'});await btn('打开右侧面板').click();await btn('收起右侧面板').waitFor();await unique('最大化面板');await unique('收起右侧面板');await unique('底部终端抽屉');
 assert.equal(await p.locator('.pt-native-workspace .m14-rp-bar').count(),0); assert.equal(await bar.locator('.m14-rp-bar').count(),1);
 await p.screenshot({path:`/tmp/d13-ui/${theme}-04-open.png`});
 const boxes=await Promise.all(['最大化面板','底部终端抽屉','收起右侧面板'].map(n=>btn(n).boundingBox()));assert(boxes.every(b=>b&&b.x>=0&&b.x+b.width<=w&&b.y>=0&&b.y+b.height<52));assert.deepEqual(errors,[]);
 await p.close(); console.log(theme,w,h,'PASS, no pageerror; native controls portal, maximize, drawer, collapse, reopen, keyboard');
}
await browser.close();
