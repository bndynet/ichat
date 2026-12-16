import{o as d,n as h,t as o,h as f,b as u,c as x,d as y,e as g,u as b,F as w,f as v,i as P}from"./index-BrSedgjr.js";import{n as r}from"./demo-data-Cyw8VOey.js";import{E as F}from"./ExampleCodeDrawer-Blfe0Ezs.js";import"./_plugin-vue_export-helper-DlAUqK2U.js";const U=`## Choose or paste files

Enable attachments on the default composer. Select files with **Add files** or paste them into the textarea. The composer shows removable image previews and filenames above the textarea and applies the same options to both sources.

\`\`\`html
<i-chat enable-attachments></i-chat>
\`\`\`

\`\`\`js
import "@bndynet/ichat";
import { nextPartId, textPart } from "@bndynet/ichat";

const chat = document.querySelector("i-chat");
chat.attachmentOptions = {
  accept: "image/*,.pdf,.txt",
  maxFiles: 5,
  maxFileBytes: 5 * 1024 * 1024,
};

chat.addEventListener("send", async ({ detail: { content, files = [] } }) => {
  const parts = content ? [textPart(content)] : [];
  for (const file of files) {
    parts.push({
      id: nextPartId("file"),
      type: "file",
      mediaType: file.type || "application/octet-stream",
      name: file.name,
      size: file.size,
      url: await uploadFile(file), // Your application's upload function.
    });
  }
  chat.addMessage({
    id: crypto.randomUUID(),
    role: "self",
    parts,
    timestamp: Date.now(),
  });
});
\`\`\`

Omit any option to leave that limit unset. A file-only submission has an empty \`content\` string. Images render inline in the message, and other file parts display as links. The demo uses in-memory URLs for sent files.
`,R={__name:"AttachmentsPage",setup(_){const a=v(null),c={allowedLinkProtocols:["http","https","mailto","tel","blob"]},l={accept:"image/*,.pdf,.txt",maxFiles:5,maxFileBytes:5*1024*1024},s=new Set;function m(e){const t=e.type||"application/octet-stream",n=t.startsWith("image/")?e:new Blob([e],{type:"application/octet-stream"}),i=URL.createObjectURL(n);return s.add(i),{id:P("file"),type:"file",mediaType:t,name:e.name,size:e.size,url:i}}function p({detail:{content:e,files:t=[]}}){const n=e?[o(e)]:[];n.push(...t.map(m)),a.value.addMessage({id:r(),role:"self",parts:n,timestamp:Date.now()}),t.length!==0&&a.value.addMessage({id:r(),role:"assistant",parts:[o("Attachments received.")],timestamp:Date.now()})}return d(async()=>{var e;await h(),(e=a.value)==null||e.addMessage({id:"attachments-intro",role:"assistant",parts:[o("Choose or paste up to **5 images, PDFs, or text files** (5 MiB each). Previews appear above the message field.")],timestamp:Date.now()})}),f(()=>{for(const e of s)URL.revokeObjectURL(e);s.clear()}),(e,t)=>(u(),x(w,null,[y("i-chat",{ref_key:"chatRef",ref:a,"enable-attachments":"",".attachmentOptions":l,config:c,onSend:p},null,544),g(F,{title:"Attachments code example",content:b(U)},null,8,["content"])],64))}};export{R as default};
