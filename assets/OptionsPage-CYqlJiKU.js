import{o as T,m as w,b as C,c as k,d as s,e as l,w as a,j as i,q as f,s as N,v as W,x as j,y as z,k as V,u as $,F as A,n as F,t as Q,f as m}from"./index-BrSedgjr.js";import{n as U}from"./demo-data-Cyw8VOey.js";import{E as R}from"./ExampleCodeDrawer-Blfe0Ezs.js";import{_ as B}from"./_plugin-vue_export-helper-DlAUqK2U.js";const K=`## Request an option form

Call \`requestOptions()\` on an \`i-chat\` element when an action needs the user
to pick from a list, pick several values, or type their own answer. The
returned promise resolves with the structured result after the user confirms or
cancels.

\`\`\`js
import "@bndynet/ichat";

const chat = document.querySelector("i-chat");

const result = await chat.requestOptions({
  title: "Which report do you want?",
  description: "Choose one, or type your own.",
  options: [
    { label: "Quarterly summary", description: "Aggregated Q3 metrics" },
    { label: "Weekly digest", description: "Last 7 days" },
  ],
  allowCustomInput: true,
  customInputPlaceholder: "Or name a custom report…",
});

if (result.confirmed) {
  console.log("Selection:", result.selected);
  console.log("Custom text:", result.custom);
}
\`\`\`

## Multi-select

Set \`multiSelect: true\` to let the user pick more than one option.

\`\`\`js
const result = await chat.requestOptions({
  title: "Which channels?",
  options: [
    { label: "Email", value: "email" },
    { label: "Slack", value: "slack" },
    { label: "SMS", value: "sms" },
  ],
  multiSelect: true,
});

console.log("Channels:", result.selected); // e.g. ["email", "slack"]
\`\`\`

## Free-input only

Omit \`options\` and set \`allowCustomInput: true\` for a plain free-text prompt.

\`\`\`js
const result = await chat.requestOptions({
  title: "Name the new workspace",
  allowCustomInput: true,
});

console.log("Workspace name:", result.custom);
\`\`\`

## Observe option form state

The component emits lifecycle events so surrounding UI can reflect the active
request and queue length.

\`\`\`js
chat.addEventListener("options-change", (event) => {
  const { active, queueLength } = event.detail;
  console.log("Active options:", active?.title ?? "none");
  console.log("Queued options:", queueLength);
});

chat.addEventListener("options-decision", (event) => {
  const { request, selected, custom } = event.detail;
  console.log(request.title, selected, custom);
});
\`\`\`
`,X={class:"options-demo-bar"},H={class:"options-demo-actions"},J={class:"options-demo-status"},G={key:0,slot:"input",class:"options-composer"},Y=["onKeydown"],Z={class:"options-composer__toolbar"},ee={__name:"OptionsPage",setup(te){const u=m(null),d=m(!1),r=m(""),h=m(""),g=m(0),b=m("No option form yet"),S={locale:"en-US"};function v(t,e){const o=u.value;o&&o.addMessage({id:U(),role:t,parts:[Q(e)],timestamp:Date.now()})}async function x(t=30){for(let e=0;e<t;e++){if(u.value)return u.value;await F()}return u.value}T(async()=>{await x(),v("assistant","Options demo. Use the buttons above the chat to trigger single-select, multi-select, or custom-input forms. Like a confirmation, the option form replaces the input area while active.")});function q(t){const e=t.detail.content;v("self",e),setTimeout(()=>{v("assistant",`Echo: ${e}`)},350)}function y(){const t=r.value.trim(),e=u.value;!t||!e||(e.dispatchEvent(new CustomEvent("send",{detail:{content:t},bubbles:!0,composed:!0})),r.value="")}function _(t){var e;h.value=((e=t.detail.active)==null?void 0:e.title)??"",g.value=t.detail.queueLength}function O(t){const e=t.detail,o=[`${e.request.title}: ${e.action}`];e.selected.length>0&&o.push(`selected=[${e.selected.join(", ")}]`),e.custom&&o.push(`custom="${e.custom}"`),b.value=o.join(" ")}async function c(t,e){const o=u.value;if(!o)return;const n=await o.requestOptions(e),p={action:n.action,confirmed:n.confirmed,selected:n.selected,...n.custom?{custom:n.custom}:{}};v("assistant",`**${t}** ${n.confirmed?"confirmed":"cancelled"}.

\`\`\`json
${JSON.stringify(p,null,2)}
\`\`\``)}function I(){c("Choose report",{title:"Which report do you want?",description:"Choose one option.",options:[{label:"Quarterly summary",description:"Aggregated Q3 metrics"},{label:"Weekly digest",description:"Last 7 days"},{label:"Daily report",description:"Today's data"}],confirmLabel:"Confirm"})}function L(){c("Choose channels",{title:"Which channels do you need?",description:"Select one or more.",multiSelect:!0,options:[{label:"Email",value:"email"},{label:"Slack",value:"slack"},{label:"SMS",value:"sms"},{label:"In-app",value:"inbox"}],confirmLabel:"Confirm"})}function M(){c("Name workspace",{title:"Name the new workspace",description:"No preset options — just type.",allowCustomInput:!0,customInputPlaceholder:"Type a workspace name…",confirmLabel:"Create"})}function D(){c("Choose or type",{title:"Choose an export format",description:"Pick one, or type a custom format.",options:[{label:"PDF",value:"pdf"},{label:"CSV",value:"csv"},{label:"XLSX",value:"xlsx"}],allowCustomInput:!0,customInputPlaceholder:"Or type another format…",confirmLabel:"Export"})}function E(){c("Multi + custom",{title:"Select tags (multi-select)",description:"Pick several, or type a custom tag.",multiSelect:!0,allowCustomInput:!0,options:[{label:"Work",value:"work"},{label:"Personal",value:"personal"},{label:"Urgent",value:"urgent"}],customInputPlaceholder:"Type a custom tag…",confirmLabel:"Confirm"})}function P(){c("First (single)",{title:"Step 1: choose an environment",options:[{label:"Development",value:"dev"},{label:"Staging",value:"staging"},{label:"Production",value:"prod"}]}),c("Second (multi + custom)",{title:"Step 2: choose deploy targets",multiSelect:!0,allowCustomInput:!0,options:[{label:"us-east-1",value:"us-east-1"},{label:"eu-west-1",value:"eu-west-1"}]})}return(t,e)=>{const o=w("el-switch"),n=w("el-button");return C(),k(A,null,[s("div",X,[s("div",H,[l(o,{modelValue:d.value,"onUpdate:modelValue":e[0]||(e[0]=p=>d.value=p),size:"small","active-text":"Custom","inactive-text":"Default"},null,8,["modelValue"]),l(n,{size:"small",type:"primary",onClick:I},{default:a(()=>[...e[3]||(e[3]=[i(" Single ",-1)])]),_:1}),l(n,{size:"small",onClick:L},{default:a(()=>[...e[4]||(e[4]=[i(" Multi ",-1)])]),_:1}),l(n,{size:"small",onClick:M},{default:a(()=>[...e[5]||(e[5]=[i(" Custom only ",-1)])]),_:1}),l(n,{size:"small",onClick:D},{default:a(()=>[...e[6]||(e[6]=[i(" Single + custom ",-1)])]),_:1}),l(n,{size:"small",onClick:E},{default:a(()=>[...e[7]||(e[7]=[i(" Multi + custom ",-1)])]),_:1}),l(n,{size:"small",text:"",onClick:P},{default:a(()=>[...e[8]||(e[8]=[i(" Mixed queue ",-1)])]),_:1})]),s("div",J,[s("span",null,"Active: "+f(h.value||"none"),1),s("span",null,"Queue: "+f(g.value),1),s("span",null,"Input: "+f(d.value?"custom slot":"default composer"),1),s("span",null,f(b.value),1)])]),s("i-chat",{ref_key:"chatRef",ref:u,config:S,onSend:q,onOptionsChange:_,onOptionsDecision:O},[d.value?(C(),k("div",G,[e[11]||(e[11]=s("div",{class:"options-composer__label"},"Custom composer",-1)),N(s("textarea",{"onUpdate:modelValue":e[1]||(e[1]=p=>r.value=p),class:"options-composer__textarea",rows:"1",placeholder:"This input is replaced while an option form is active.",onKeydown:j(z(y,["exact","prevent"]),["enter"])},null,40,Y),[[W,r.value]]),s("div",Z,[l(n,{size:"small",text:"",bg:"",onClick:e[2]||(e[2]=p=>r.value+=(r.value?" ":"")+"[file]")},{default:a(()=>[...e[9]||(e[9]=[i(" Attach ",-1)])]),_:1}),l(n,{size:"small",type:"primary",disabled:!r.value.trim(),onClick:y},{default:a(()=>[...e[10]||(e[10]=[i(" Send ",-1)])]),_:1},8,["disabled"])])])):V("v-if",!0)],544),l(R,{title:"Options code example",content:$(K)},null,8,["content"])],64)}}},ae=B(ee,[["__scopeId","data-v-1d13b6ed"]]);export{ae as default};
