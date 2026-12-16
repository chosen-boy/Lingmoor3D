/* ============================================================
   灵眸文档站 · 页面工具条
   - 复制为 Markdown：把本页 Markdown 原文复制到剪贴板
   - 发给 AI：复制原文并打开所选 AI 工具
   依赖 hooks/embed_markdown.py 注入的 #lm-md-source
   修改 AI 列表：编辑下方 AI_TOOLS 数组即可
   ============================================================ */
(function () {
  "use strict";

  var AI_TOOLS = [
    { name: "DeepSeek", url: "https://chat.deepseek.com/" },
    { name: "Kimi", url: "https://kimi.moonshot.cn/" },
    { name: "豆包", url: "https://www.doubao.com/chat/" },
    { name: "腾讯元宝", url: "https://yuanbao.tencent.com/chat/" },
    { name: "通义千问", url: "https://tongyi.aliyun.com/qianwen/" },
    { name: "智谱清言", url: "https://chatglm.cn/" },
    { name: "ChatGPT", url: "https://chatgpt.com/" }
  ];

  var PROMPT_HEAD =
    "以下是我正在阅读的产品文档页面（Markdown 格式），请先阅读，再回答我的问题：\n\n";

  var ICON_COPY =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">' +
    '<path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z"/></svg>';

  var ICON_AI =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">' +
    '<path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2zm7 12l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9L19 14z"/></svg>';

  var ICON_CHEVRON =
    '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true">' +
    '<path d="M7 10l5 5 5-5z"/></svg>';

  function decode(b64) {
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:-1000px;left:0;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { fallbackCopy(text); return true; }
      );
    }
    fallbackCopy(text);
    return Promise.resolve(true);
  }

  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById("lm-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "lm-toast";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2400);
  }

  function init() {
    var src = document.getElementById("lm-md-source");
    var inner = document.querySelector(".md-content__inner");
    if (!src || !inner) return;
    if (inner.querySelector(".lm-toolbar")) return;   // 已注入

    var md = decode(src.getAttribute("data-md") || "");
    if (!md) return;

    var bar = document.createElement("div");
    bar.className = "lm-toolbar";
    bar.innerHTML =
      '<button type="button" class="lm-btn" data-lm="copy" title="复制本页 Markdown 原文">' +
        ICON_COPY + "<span>复制为 Markdown</span></button>" +
      '<div class="lm-ai">' +
        '<button type="button" class="lm-btn lm-btn--primary" data-lm="ai-toggle" ' +
          'aria-haspopup="true" aria-expanded="false" title="复制本页内容并打开 AI 工具">' +
          ICON_AI + "<span>发给 AI</span>" + ICON_CHEVRON + "</button>" +
        '<div class="lm-ai-menu" role="menu">' +
          AI_TOOLS.map(function (t) {
            return '<button type="button" role="menuitem" data-lm-url="' + t.url + '">' + t.name + "</button>";
          }).join("") +
          '<div class="lm-ai-hint">点击后自动复制全文，粘贴到对话框即可</div>' +
        "</div>" +
      "</div>";

    inner.insertBefore(bar, inner.firstChild);

    var aiBox = bar.querySelector(".lm-ai");
    var aiBtn = bar.querySelector('[data-lm="ai-toggle"]');

    bar.querySelector('[data-lm="copy"]').addEventListener("click", function () {
      copyText(md).then(function () {
        toast("已复制 Markdown（" + md.length + " 字），可直接粘贴使用");
      });
    });

    aiBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = aiBox.classList.toggle("open");
      aiBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });

    aiBox.addEventListener("click", function (e) {
      var item = e.target.closest("[data-lm-url]");
      if (!item) return;
      var url = item.getAttribute("data-lm-url");
      var name = item.textContent;
      copyText(PROMPT_HEAD + md).then(function () {
        toast("已复制全文，正在打开 " + name + "，粘贴到对话框即可");
        window.open(url, "_blank", "noopener");
      });
      aiBox.classList.remove("open");
      aiBtn.setAttribute("aria-expanded", "false");
    });

    if (!docBound) {
      docBound = true;
      document.addEventListener("click", function () {
        var box = document.querySelector(".lm-ai.open");
        if (box) {
          box.classList.remove("open");
          var btn = box.querySelector('[data-lm="ai-toggle"]');
          if (btn) btn.setAttribute("aria-expanded", "false");
        }
      });
    }
  }

  var docBound = false;

  /* Material 的 instant loading 会替换 DOM，用 document$ 订阅每次导航 */
  if (typeof document$ !== "undefined" && document$.subscribe) {
    document$.subscribe(init);
  } else if (document.readyState !== "loading") {
    init();
  } else {
    document.addEventListener("DOMContentLoaded", init);
  }
})();
