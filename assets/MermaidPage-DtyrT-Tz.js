import{C as p,D as d,o as g,n as f,t as M,a as y,b as m,c as o,d as e,s as b,E as k,F as l,z as D,q as S,M as x,j as t,e as w,u as T,f as c,G as v}from"./index-BrSedgjr.js";import{d as h,n as E}from"./demo-data-Cyw8VOey.js";import{E as _}from"./ExampleCodeDrawer-Blfe0Ezs.js";import{_ as I}from"./_plugin-vue_export-helper-DlAUqK2U.js";const P=`## Register the Mermaid renderer

Import the renderer package before rendering a Mermaid fence. It may be loaded from the application entry or lazily with the route.

\`\`\`js
import "@bndynet/ichat";
import "@bndynet/ichat-renderer-mermaid"; // Auto-registers the Mermaid renderer
import { textPart } from "@bndynet/ichat";

const chat = document.querySelector("i-chat-messages");
\`\`\`

## Switch themes

Use the picker above the diagrams, or call \`setDefaultMermaidTheme()\` from code. It changes the default for every diagram and re-renders the ones already on screen.

\`\`\`js
import { setDefaultMermaidTheme } from "@bndynet/ichat-renderer-mermaid";

setDefaultMermaidTheme("forest"); // "auto" | "base" | "default" | "dark" | ...
\`\`\`

## Send the page's diagrams

The demo page renders **16 diagram types**: Flowchart, Sequence, Graph, Class, State, ER, Gantt, Pie, Journey, Quadrant, Mindmap, Timeline, Git graph, XY chart, Sankey, and Kanban.

\`\`\`js
const diagram = \`## Class diagram

\\\`\\\`\\\`mermaid
classDiagram
  class ChatMessage {
    +String id
    +String role
  }
  class TextPart {
    +String text
  }
  ChatMessage "1" *-- "many" TextPart : contains
\\\`\\\`\\\`

## State diagram

\\\`\\\`\\\`mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Streaming : send
  Streaming --> Idle : done
\\\`\\\`\\\`

## Pie

\\\`\\\`\\\`mermaid
pie title Renderer usage
  "Mermaid" : 45
  "Chart" : 30
\\\`\\\`\\\`
\`;

chat.addMessage({
  id: crypto.randomUUID(),
  role: "assistant",
  timestamp: Date.now(),
  parts: [textPart(diagram)],
});
\`\`\`

## More diagram fences

\`\`\`mermaid
erDiagram
  CHAT ||--o{ MESSAGE : contains
  MESSAGE ||--|{ PART : has
\`\`\`

\`\`\`mermaid
gantt
  title Release plan
  dateFormat YYYY-MM-DD
  section Design
  Spec :a1, 2026-01-05, 7d
  section Build
  Implement :b1, after a1, 10d
\`\`\`

\`\`\`mermaid
mindmap
  root((iChat))
    Markdown
    Renderers
      Mermaid
      Chart
\`\`\`

\`\`\`mermaid
gitGraph
  commit id: "init"
  branch feature
  checkout feature
  commit id: "renderer"
  checkout main
  merge feature
\`\`\`

\`\`\`mermaid
sankey-beta
  Markdown,Renderers,30
  Renderers,Mermaid,20
\`\`\`

\`\`\`mermaid
kanban
  todo[Todo]
    design[Design API]
  done[Done]
    ship[Ship it]
\`\`\`
`,R={class:"mermaid-theme-picker"},C=["value"],A={__name:"MermaidPage",setup(G){const s=c(null),r=c(v()),u=["auto",...x];return p(r,i=>d(i)),g(async()=>{await f(),console.log(h.mermaid),s.value.addMessage({id:E(),role:"assistant",parts:[M(h.mermaid)],timestamp:Date.now()})}),y(()=>{d("auto")}),(i,a)=>(m(),o(l,null,[e("div",R,[a[1]||(a[1]=e("label",{for:"mermaid-theme"},"Mermaid theme",-1)),b(e("select",{id:"mermaid-theme","onUpdate:modelValue":a[0]||(a[0]=n=>r.value=n)},[(m(),o(l,null,D(u,n=>e("option",{key:n,value:n},S(n==="auto"?"auto (follow page light/dark)":n==="base"?"base (--chat-* tokens)":n),9,C)),64))],512),[[k,r.value]]),a[2]||(a[2]=e("span",{class:"mermaid-theme-picker__hint"}," Applies immediately to all diagrams below. ",-1))]),a[3]||(a[3]=e("p",{class:"mermaid-demo-hint"},[e("code",null,"auto"),t(" follows the site light/dark switch using the unified "),e("code",null,"redux"),t(" / "),e("code",null,"redux-dark"),t(" palettes. "),e("code",null,"redux-color"),t(" is still selectable, but its accent colors vary between diagram types. "),e("code",null,"base"),t(" derives colors from the chat "),e("code",null,"--chat-*"),t(" tokens (full mapping only for flowchart/sequence; other types may keep Mermaid's base palette). The remaining entries are Mermaid's official themes. ")],-1)),e("i-chat-messages",{ref_key:"chatRef",ref:s,style:{flex:"1","min-height":"0"}},null,512),w(_,{title:"Mermaid code example",content:T(P)},null,8,["content"])],64))}},B=I(A,[["__scopeId","data-v-0edfdcc5"]]);export{B as default};
