import { defineConfig } from "@bndynet/vue-site";

export default defineConfig({
  title: "<i-chat />",
  nav: [
    { label: "Home", icon: "home", page: () => import("../../README.md?raw") },
    {
      label: "Chat",
      icon: "message-circle",
      page: () => import("./src/pages/ChatPage.vue"),
    },
    // Ships inside @bndynet/ichat — nothing extra to install.
    // Ordered as: message parts, then list behaviours, then extensibility.
    {
      label: "Built-in",
      icon: "box",
      children: [
        {
          label: "Tool calls",
          icon: "wrench",
          page: () => import("./src/pages/builtin/ToolCallsPage.vue"),
        },
        {
          label: "To-dos",
          icon: "list-checks",
          page: () => import("./src/pages/builtin/TodoPage.vue"),
        },
        {
          label: "File & source",
          icon: "paperclip",
          page: () => import("./src/pages/builtin/FileSourcePage.vue"),
        },
        {
          label: "Attachments",
          icon: "paperclip",
          page: () => import("./src/pages/builtin/AttachmentsPage.vue"),
        },
        {
          label: "Progress",
          icon: "git-branch",
          page: () => import("./src/pages/builtin/ProgressPage.vue"),
        },
        {
          label: "Confirmation",
          icon: "badge-check",
          page: () => import("./src/pages/builtin/ConfirmationPage.vue"),
        },
        {
          label: "Options",
          icon: "list-checks",
          page: () => import("./src/pages/builtin/OptionsPage.vue"),
        },
        {
          label: "Composer interaction",
          icon: "panel-top",
          page: () => import("./src/pages/builtin/ComposerInteractionPage.vue"),
        },
        {
          label: "Details",
          icon: "panel-bottom",
          page: () => import("./src/pages/builtin/DetailsPage.vue"),
        },
        {
          label: "Scroll To",
          icon: "arrow-down",
          page: () => import("./src/pages/builtin/ScrollToPage.vue"),
        },
        {
          label: "Virtual scrolling",
          icon: "list",
          page: () => import("./src/pages/builtin/VirtualScrollingPage.vue"),
        },
        {
          label: "Bookmarks",
          icon: "bookmark",
          page: () => import("./src/pages/builtin/BookmarkPage.vue"),
        },
        {
          label: "Custom part (x-*)",
          icon: "puzzle",
          page: () => import("./src/pages/builtin/CustomPartPage.vue"),
        },
      ],
    },
    // Each needs its own npm install. Ordered by owning package.
    {
      label: "Extensions",
      icon: "plug",
      children: [
        {
          label: "KPI cards",
          icon: "layout-grid",
          page: () => import("./src/pages/extensions/KpiCardsPage.vue"),
        },
        {
          label: "KPI group",
          icon: "layers",
          page: () => import("./src/pages/extensions/KpiGroupPage.vue"),
        },
        {
          label: "Form",
          icon: "file-text",
          page: () => import("./src/pages/extensions/FormPage.vue"),
        },
        {
          label: "Charts",
          icon: "bar-chart-3",
          page: () => import("./src/pages/extensions/ChartsPage.vue"),
        },
        {
          label: "Mermaid",
          icon: "git-fork",
          page: () => import("./src/pages/extensions/MermaidPage.vue"),
        },
        {
          label: "LaTeX Math",
          icon: "sigma",
          page: () => import("./src/pages/extensions/LatexPage.vue"),
        },
      ],
    },
    {
      label: "Slots",
      icon: "layout-template",
      children: [
        {
          label: "Placeholder",
          icon: "clapperboard",
          page: () => import("./src/pages/slots/Placeholder.vue"),
        },
        {
          label: "Avatar",
          icon: "circle-user",
          page: () => import("./src/pages/slots/Avatar.vue"),
        },
        {
          label: "Message Actions",
          icon: "rectangle-ellipsis",
          page: () => import("./src/pages/slots/Actions.vue"),
        },
        {
          label: "Input",
          icon: "panel-top",
          page: () => import("./src/pages/slots/SlotsInput.vue"),
        },
        {
          label: "Input actions",
          icon: "banknote",
          page: () => import("./src/pages/slots/SlotsInputActions.vue"),
        },
      ],
    },
  ],
  bootstrap: "bootstrap.ts",
  env: {
    port: 5173,
    customElements: ["i-renderers", "i-chat-input", "i-chat", "chat-renderers"],
    vite: {
      server: {
        // The Cloudflare Tunnel routes vs.bndy.net -> localhost:5173.
        // Bind to the loopback the tunnel dials and allow its Host header.
        host: "127.0.0.1",
        allowedHosts: ["vs.bndy.net"],
      },
    },
    watchPackages: [
      {
        name: "@bndynet/ichat-input",
        entryPath: "../../packages/chat-input/src/index.ts",
      },
      {
        name: "@bndynet/ichat-bookmarks",
        entryPath: "../../packages/chat-bookmarks/src/index.ts",
      },
      {
        name: "@bndynet/ichat-renderers",
        entryPath: "../../packages/chat-renderers/src/index.ts",
      },
      {
        name: "@bndynet/ichat-renderer-chart",
        entryPath: "../../packages/chat-renderer-chart/src/index.ts",
      },
      {
        name: "@bndynet/ichat-renderer-katex",
        entryPath: "../../packages/chat-renderer-katex/src/index.ts",
      },
      {
        name: "@bndynet/ichat-renderer-mermaid",
        entryPath: "../../packages/chat-renderer-mermaid/src/index.ts",
      },
      {
        name: "@bndynet/ichat",
        entryPath: "../../packages/chat/src/index.ts",
      },
    ],
  },
});
