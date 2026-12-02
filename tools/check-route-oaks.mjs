import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const [url = 'http://127.0.0.1:8784/', output] = process.argv.slice(2);
if (output) await mkdir(output,{recursive:true});
const browser = await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
try {
  for (const [device, options] of [
    ['desktop',{viewport:{width:1440,height:900}}],
    ['mobile',{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}]
  ]) {
    const page = await browser.newPage({...options,reducedMotion:'reduce'});
    const failures = [];
    page.on('pageerror',error=>failures.push(error.message));
    page.on('response',response=>{
      if (response.url().includes('/campus-trees/') && !response.ok()) failures.push(response.url());
    });
    await page.addInitScript(() => {
      window.__THREE_DEVTOOLS__ = new EventTarget();
      window.__THREE_DEVTOOLS__.addEventListener('observe',({detail}) => {
        if (detail.isScene) window.riceScene = detail;
      });
    });
    const click = id => device === 'mobile' ? page.locator('#'+id).tap() : page.locator('#'+id).click();
    const travel = async name => {
      await click('map-toggle');
      await page.locator('#destinations').selectOption({label:name});
    };
    const turn = async amount => {
      const {width,height} = options.viewport;
      const x = Math.round((width-amount)/2), y = Math.round(height*.48);
      if (device === 'desktop') {
        await page.mouse.move(x,y);
        await page.mouse.down();
        await page.mouse.move(x+amount,y,{steps:4});
        await page.mouse.up();
      } else {
        const touch = await page.context().newCDPSession(page);
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
        await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+amount,y}]});
        await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await touch.detach();
      }
    };
    const waitForTile = (tile, visible) => page.waitForFunction(({tile,visible}) =>
      window.riceScene?.getObjectByName('Lightweight trees '+tile)?.visible === visible,
    {tile,visible},{timeout:60000});
    const checkOak = async (id, [x,z], tile, turnPixels) => {
      await waitForTile(tile,false);
      await page.evaluate(([x,z]) => {
        const oaks = window.riceScene.getObjectByName('Lovett and Fondren live oaks');
        const oak = oaks.children.find(tree => Math.hypot(tree.position.x-x,tree.position.z-z)<.05);
        if (!oak || !oaks.visible || !oak.visible) throw new Error('Missing persistent oak');
        window.oakDraws = 0;
        oak.traverse(object => {
          if (object.isMesh) object.onBeforeRender = () => window.oakDraws++;
        });
      },[x,z]);
      await turn(turnPixels);
      await page.waitForFunction(()=>window.oakDraws>0);
      if (output) await page.screenshot({path:`${output}/${device}-${id}.png`});
    };
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.locator('.app[data-campus-map="released"]').waitFor({timeout:90000});
    await click('play');
    await checkOak('lovett',[-29,-34],'-1_-1',145);
    await travel('Fondren Library');
    await checkOak('fondren',[199,22],'1_0',-178);
    await travel('Hermann Park');
    await waitForTile('1_0',true);
    await travel('Fondren Library');
    await waitForTile('1_0',false);
    assert.deepEqual(failures,[]);
    console.log(`${device}: Lovett and Fondren oaks drawn after streaming. Fondren tile unloaded and reloaded.`);
    await page.close();
  }
} finally {
  await browser.close();
}
