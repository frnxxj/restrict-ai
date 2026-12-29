const get = id => document.getElementById(id);
const toggle = get("toggle"), tips = get("tips");
const gear = document.querySelector("button");
gear.onclick = () => {
  get("details").hidden = !get("details").hidden;
  gear.setAttribute("aria-expanded", String(!get("details").hidden));
};
let last;
async function render() {
  const [tab] = await browser.tabs.query({active:true,currentWindow:true});
  const result = await browser.tabs.sendMessage(tab.id,{type:"status"}).catch(() => null);
  const on = toggle.checked;
  get("state").textContent = on ? "Включён" : "Выключен";
  get("count").textContent = result?.count ?? "—";
  get("info").hidden = !tips.checked;
  get("info").textContent = !on ? "Включите фильтр, чтобы скрывать обзоры."
    : !result ? "Откройте результаты поиска Google или обновите вкладку после установки."
    : result.count ? "Выключите фильтр, чтобы снова увидеть «Обзор от ИИ»."
    : "На этой странице «Обзор от ИИ» пока не найден.";
}
async function init() {
  const s = await browser.storage.local.get(["enabled","tips"]);
  toggle.checked = s.enabled !== false;
  tips.checked = s.tips !== false;
  toggle.disabled = false;
  toggle.onchange = async () => {await browser.storage.local.set({enabled:toggle.checked}); await render();};
  tips.onchange = async () => {await browser.storage.local.set({tips:tips.checked}); await render();};
  await render();
  setInterval(render,1000);
}
init();
