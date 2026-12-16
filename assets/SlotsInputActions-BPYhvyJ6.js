import{o as M,n as D,t as R,h as O,b as l,c as d,d as r,e as m,w as f,j as N,q as y,k as A,u as c,H as V,K as q,I as K,F as x,z as H,L as I,N as W,O as X,T as Y,f as h,P as g,A as G,i as J}from"./index-BrSedgjr.js";import{r as S}from"./demo-data-Cyw8VOey.js";import{E as Q}from"./ExampleCodeDrawer-Blfe0Ezs.js";import{_ as Z}from"./_plugin-vue_export-helper-DlAUqK2U.js";const ee=`## Attach, preview, and remove files

\`slot="actions"\` is host-owned, so draft attachments stay in your state. Render a picker and removable chips beside the default composer controls, then turn each pending file into a \`file\` part when \`send\` fires.

\`\`\`js
import "@bndynet/ichat";
import { nextPartId, textPart } from "@bndynet/ichat";

const chat = document.querySelector("i-chat");
// \`blob:\` URLs are host-created. Allow them if non-image files should stay
// downloadable from the rendered \`file\` part before you upload them.
chat.config = {
  allowedLinkProtocols: ["http", "https", "mailto", "tel", "blob"],
};

const actions = document.createElement("div");
actions.slot = "actions";

const picker = document.createElement("input");
picker.type = "file";
picker.multiple = true;
picker.hidden = true;

const attach = document.createElement("button");
attach.type = "button";
attach.textContent = "Attach";

const list = document.createElement("ul");
const pending = new Map();

attach.addEventListener("click", () => picker.click());

picker.addEventListener("change", () => {
  for (const file of picker.files ?? []) {
    const id = crypto.randomUUID();
    const url = URL.createObjectURL(file);
    pending.set(id, { file, url });

    const item = document.createElement("li");
    if (file.type.startsWith("image/")) {
      const img = document.createElement("img");
      img.src = url;
      img.alt = "";
      img.width = 24;
      img.height = 24;
      item.append(img);
    }

    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", \`Remove \${file.name}\`);
    remove.addEventListener("click", () => {
      pending.delete(id);
      URL.revokeObjectURL(url);
      item.remove();
    });

    item.append(file.name, remove);
    list.append(item);
  }
  // Allow selecting the same file again later.
  picker.value = "";
});

actions.append(picker, attach, list);
chat.append(actions);

chat.addEventListener("send", (event) => {
  const files = [...pending.values()];
  pending.clear();
  list.replaceChildren();

  const parts = [textPart(event.detail.content)];
  for (const { file, url } of files) {
    parts.push({
      id: nextPartId("file"),
      type: "file",
      mediaType: file.type || "application/octet-stream",
      name: file.name,
      size: file.size,
      url, // Upload first and use the returned HTTPS URL in production.
    });
  }

  chat.addMessage({
    id: \`msg-\${Date.now()}\`,
    role: "self",
    parts,
    timestamp: Date.now(),
  });

  // Continue with your normal backend / streaming flow here.
});
\`\`\`

Images render inline in the message; other MIME types become download links. Deleting before send is pure host state — remove the entry and revoke the object URL. No library changes are needed.

## Keep the normal send flow

The default composer still emits \`send\`; the attachment list only adds \`file\` parts to the self message.

\`\`\`js
chat.addEventListener("send", (event) => {
  console.log("Send message:", event.detail.content);
});
\`\`\`
`,te={slot:"actions",class:"composer-actions"},ne={key:0,class:"composer-actions-count"},ae=["src"],ie={key:1,class:"attachment-thumb attachment-thumb--file","aria-hidden":"true"},oe={class:"attachment-meta"},se=["title"],le={class:"attachment-size"},re=["aria-label","title","onClick"],_=5,ce=5*1024*1024,de={__name:"SlotsInputActions",setup(me){const u=h(null),w=h(null),a=h([]),v=h(!1),j={allowedLinkProtocols:["http","https","mailto","tel","blob"]},b=G(()=>!v.value&&a.value.length<_);let C=0;const k=new Set;function P(e){return!Number.isFinite(e)||e<0?"":e<1024?`${e} B`:e<1024*1024?`${(e/1024).toFixed(1)} KB`:`${(e/(1024*1024)).toFixed(1)} MB`}function T(e){return new Promise((i,t)=>{const o=new FileReader;o.onload=()=>i(String(o.result??"")),o.onerror=()=>t(o.error??new Error(`Could not read ${e.name}`)),o.readAsDataURL(e)})}function $(){var e;b.value&&((e=w.value)==null||e.click())}async function z(e){const i=e.target,t=Array.from(i.files??[]);if(i.value="",t.length===0)return;const o=_-a.value.length;if(o<=0){g.warning(`You can attach up to ${_} files.`);return}t.length>o&&g.warning(`Only ${o} more file(s) can be attached.`),v.value=!0;try{for(const n of t.slice(0,o)){if(n.size>ce){g.warning(`${n.name} is larger than 5 MB and was skipped.`);continue}const L=n.type||"application/octet-stream",p=L.startsWith("image/");try{const s=p?await T(n):"",E=p?"":URL.createObjectURL(n);a.value.push({id:`attachment-${++C}`,name:n.name||"attachment",size:n.size,mediaType:L,isImage:p,previewUrl:s,partUrl:p?s:E,objectUrl:E})}catch(s){g.error(String((s==null?void 0:s.message)??s))}}}finally{v.value=!1}}function U(e){e.objectUrl&&URL.revokeObjectURL(e.objectUrl)}function B(e){const i=a.value.find(t=>t.id===e);i&&(U(i),a.value=a.value.filter(t=>t.id!==e))}function F(e){const i=e.detail.content,t=a.value;if(t.length===0){S(u,i);return}const o=[R(i)];for(const n of t)o.push({id:J("file"),type:"file",mediaType:n.mediaType,name:n.name,size:n.size,url:n.partUrl});S(u,i,{parts:o}),a.value=[];for(const n of t)n.objectUrl&&k.add(n.objectUrl)}return M(async()=>{var e;await D(),(e=u.value)==null||e.addMessage({id:"input-actions-intro",role:"assistant",parts:[R("Attach files with **Attach**; pending files appear in the composer toolbar as removable chips. Type a message and press **Send** to turn each file into a `file` part on your message — images render inline, other types render as download links.")],timestamp:Date.now()})}),O(()=>{for(const e of a.value)U(e);a.value=[];for(const e of k)URL.revokeObjectURL(e);k.clear()}),(e,i)=>(l(),d(x,null,[r("i-chat",{ref_key:"chatRef",ref:u,config:j,onSend:F},[r("div",te,[r("input",{ref_key:"fileInputRef",ref:w,class:"composer-file-input",type:"file",multiple:"",onChange:z},null,544),m(c(q),{size:"small",icon:c(V),text:"",bg:"",disabled:!b.value,title:b.value?"Attach files":"Attachment limit reached",onClick:$},{default:f(()=>[i[0]||(i[0]=N(" Attach ",-1)),a.value.length?(l(),d("span",ne,y(a.value.length),1)):A("v-if",!0)]),_:1},8,["icon","disabled","title"]),a.value.length?(l(),K(Y,{key:0,name:"attachment",tag:"ul",class:"attachment-list","aria-label":"Pending attachments"},{default:f(()=>[(l(!0),d(x,null,H(a.value,t=>(l(),d("li",{key:t.id,class:"attachment-chip"},[t.isImage?(l(),d("img",{key:0,class:"attachment-thumb",src:t.previewUrl,alt:""},null,8,ae)):(l(),d("span",ie,[m(c(I),null,{default:f(()=>[m(c(W))]),_:1})])),r("span",oe,[r("span",{class:"attachment-name",title:t.name},y(t.name),9,se),r("span",le,y(P(t.size)),1)]),r("button",{type:"button",class:"attachment-remove","aria-label":`Remove ${t.name}`,title:`Remove ${t.name}`,onClick:o=>B(t.id)},[m(c(I),null,{default:f(()=>[m(c(X))]),_:1})],8,re)]))),128))]),_:1})):A("v-if",!0)])],544),m(Q,{title:"Input actions code example",content:c(ee)},null,8,["content"])],64))}},ge=Z(de,[["__scopeId","data-v-aaae8ea4"]]);export{ge as default};
