async function interactX(page, context, log, require, input, soFollower) {
  const {
    useLog,isShown,waitEl,waitGone,waitAny,scrollEl,hoverEl,clickEl,typeEl,getText,pause,whileHandle,clickNewTab,closeOtherTabs,dblClickEl,rightClickEl,checkEl,
  } = require('common/xlv1_actions');
  useLog(log);

  await page.goto('chrome-extension://jiofmdifioeejeilfkpegipdjiopiekl/popup/index.html/');
  await waitEl(page.locator('div.title'), 15000);
  while (true) {
    if (await isShown(page.locator('input[type="text"][value="ea2221cc9221bb0efb7c7f9ecb010be3f0a6a8e356526"]'))) {
      // trường hợp: đang hiện input
      break;
    } else {
      if (await waitEl(page.locator('input[type="text"]'), 5000)) {
        await typeEl(page.locator('input[type="text"]'), '');
      }
      
    }
    if (await isShown(page.locator('SELECTOR'))) { await clickEl(page.locator('SELECTOR')); continue; }
    if (await isShown(page.locator('SELECTOR_DONE'))) break;
    await pause(page, 400, 800);
  }
  
  
  await clickEl(page.locator('input[type="text"]').first());
  await typeEl(page.locator('input[type="text"]').first(), '1');
  await clickEl(page.getByRole('button', { name: 'SAVE', exact: true }));
  await clickEl(page.locator('input[type="text"]').first());
  if (await waitEl(page.locator('input[type="text"]').first(), 5000)) await clickEl(page.locator('input[type="text"]').first());
  
  await typeEl(page.locator('input[type="text"]').first(), 'ea2221cc9221bb0efb7c7f9ecb010be3f0a6a8e356526');
  await clickEl(page.getByRole('button', { name: 'SAVE', exact: true }));
  if (await waitEl(page.locator('input[type="checkbox"][checked=""]'), 5000)) await clickEl(page.locator('input[type="checkbox"][checked=""]'));
  if (await waitEl(page.getByRole('checkbox', { name: 'Text verification code', exact: true }), 5000))
    await clickEl(page.getByRole('checkbox', { name: 'Text verification code', exact: true }));
  if (await waitEl(page.locator('svg[data-testid="CheckBoxOutlineBlankIcon"][viewBox="0 0 24 24"]'), 5000))
    await clickEl(page.locator('svg[data-testid="CheckBoxOutlineBlankIcon"][viewBox="0 0 24 24"]'));
  await clickEl(page.getByText('reCaptcha(click)', { exact: true }).first());
  if (await waitEl(page.locator('svg[data-testid="CheckBoxIcon"][viewBox="0 0 24 24"]'), 5000))
    await clickEl(page.locator('svg[data-testid="CheckBoxIcon"][viewBox="0 0 24 24"]'));
}

module.exports = {
  testAir2,
  // your function here
};
